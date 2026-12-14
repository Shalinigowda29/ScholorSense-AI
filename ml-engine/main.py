from pathlib import Path
from typing import Optional
import io, json, joblib, numpy as np, pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException
from pydantic import BaseModel, Field
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor, RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, precision_score, recall_score, f1_score, confusion_matrix
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score

BASE=Path(__file__).resolve().parent
MODEL_DIR=BASE/'models'; MODEL_DIR.mkdir(exist_ok=True)
FEATURES=['attendance_pct','ia_average_pct','assignment_average_pct','previous_semester_pct']
app=FastAPI(title='ScholarSense AI ML Engine',version='2.0.0')

class PredictionInput(BaseModel):
    attendance_pct: float=Field(ge=0,le=100)
    ia_average_pct: float=Field(ge=0,le=100)
    assignment_average_pct: float=Field(ge=0,le=100)
    previous_semester_pct: float=Field(ge=0,le=100)

@app.get('/health')
def health():
    return {'status':'ok','service':'scholarsense-ml','database':'managed-by-backend','models_available':(MODEL_DIR/'score_model.joblib').exists()}

@app.post('/train')
async def train(file: UploadFile=File(...)):
    if not file.filename.lower().endswith('.csv'):
        raise HTTPException(400,'Upload a CSV file.')
    try: df=pd.read_csv(io.BytesIO(await file.read()))
    except Exception as exc: raise HTTPException(400,f'Could not read CSV: {exc}')
    required=FEATURES+['final_score']
    missing=[c for c in required if c not in df.columns]
    if missing: raise HTTPException(400,{'message':'CSV is missing required columns.','missing_columns':missing})
    df=df[required].apply(pd.to_numeric,errors='coerce').dropna(subset=['final_score'])
    if len(df)<30: raise HTTPException(400,'At least 30 usable rows are required for a development training run; more representative authorized records are strongly recommended.')
    for c in FEATURES+['final_score']:
        df.loc[~df[c].between(0,100),c]=np.nan
    df=df.dropna(subset=['final_score'])
    if len(df)<30: raise HTTPException(400,'Not enough valid rows after range validation.')
    X=df[FEATURES]; y=df['final_score']
    X_train,X_test,y_train,y_test=train_test_split(X,y,test_size=.2,random_state=42)
    prep=ColumnTransformer([('numeric',Pipeline([('imputer',SimpleImputer(strategy='median')),('scale',StandardScaler())]),FEATURES)])
    models={'random_forest':RandomForestRegressor(n_estimators=250,min_samples_leaf=2,random_state=42),'gradient_boosting':GradientBoostingRegressor(random_state=42)}
    scores={}; best_name=None; best_pipe=None; best_mae=float('inf')
    for name,est in models.items():
        pipe=Pipeline([('preprocess',prep),('model',est)])
        pipe.fit(X_train,y_train); pred=pipe.predict(X_test)
        mae=float(mean_absolute_error(y_test,pred)); rmse=float(np.sqrt(mean_squared_error(y_test,pred))); r2=float(r2_score(y_test,pred))
        scores[name]={'mae':round(mae,3),'rmse':round(rmse,3),'r2':round(r2,3)}
        if mae<best_mae: best_mae=mae; best_name=name; best_pipe=pipe
    joblib.dump(best_pipe,MODEL_DIR/'score_model.joblib')
    X_train.sample(min(100, len(X_train)), random_state=42).to_csv(MODEL_DIR/'background.csv', index=False)
    joblib.dump({'features':FEATURES,'selected_model':best_name,'metrics':scores,'training_rows':int(len(df))},MODEL_DIR/'metadata.joblib')
    # Optional risk classifier: a proxy label based on observed final-score threshold, not an institutional failure label.
    y_risk=(y<50).astype(int)
    risk_metrics={'status':'not_trained','reason':'Need at least two classes with sufficient examples.'}
    if y_risk.nunique()==2 and y_risk.value_counts().min()>=5:
        Xtr,Xte,ytr,yte=train_test_split(X,y_risk,test_size=.2,random_state=42,stratify=y_risk)
        clf=Pipeline([('preprocess',ColumnTransformer([('numeric',SimpleImputer(strategy='median'),FEATURES)])),('model',RandomForestClassifier(n_estimators=250,class_weight='balanced',random_state=42))])
        clf.fit(Xtr,ytr); yp=clf.predict(Xte)
        joblib.dump(clf,MODEL_DIR/'risk_model.joblib')
        risk_metrics={'label_definition':'Development proxy: final_score < 50; replace with institution-approved outcome labels before real deployment.','precision':round(float(precision_score(yte,yp,zero_division=0)),3),'recall':round(float(recall_score(yte,yp,zero_division=0)),3),'f1':round(float(f1_score(yte,yp,zero_division=0)),3),'confusion_matrix':confusion_matrix(yte,yp).tolist()}
    # Unsupervised performance pattern discovery; not a student ranking.
    cluster=Pipeline([('imputer',SimpleImputer(strategy='median')),('scale',StandardScaler()),('kmeans',KMeans(n_clusters=3,random_state=42,n_init=10))])
    labels=cluster.fit_predict(X)
    sil=float(silhouette_score(cluster[:-1].transform(X),labels)) if len(set(labels))>1 and len(X)>3 else None
    joblib.dump(cluster,MODEL_DIR/'cluster_model.joblib')
    return {'status':'trained','training_rows':int(len(df)),'selected_regressor':best_name,'regression_metrics':scores,'risk_classifier':risk_metrics,'clustering':{'clusters':3,'silhouette_score':round(sil,3) if sil is not None else None},'warning':'Metrics are from this uploaded dataset and split only. They are not proof of generalization. Use authorized representative records and temporal validation before institutional use.'}

@app.post('/predict')
def predict(payload:PredictionInput):
    path=MODEL_DIR/'score_model.joblib'
    if not path.exists(): raise HTTPException(409,'No trained score model found. Train using an appropriately prepared CSV first.')
    model=joblib.load(path); row=pd.DataFrame([payload.model_dump()])[FEATURES]
    score=float(np.clip(model.predict(row)[0],0,100))
    # Transparent deterministic support band, explicitly not a validated classifier.
    if score<50: risk='HIGH'
    elif score<65: risk='MODERATE'
    else: risk='LOW'
    explanation=[]
    try:
        import shap
        metadata=joblib.load(MODEL_DIR/'metadata.joblib')
        background=pd.read_csv(MODEL_DIR/'background.csv')[FEATURES]
        prep=model.named_steps['preprocess']; estimator=model.named_steps['model']
        background_t=prep.transform(background); row_t=prep.transform(row)
        explainer=shap.TreeExplainer(estimator, data=background_t, feature_perturbation='interventional')
        values=np.asarray(explainer.shap_values(row_t)).reshape(-1)
        explanation=[{'feature':name,'contribution':round(float(value),4)} for name,value in zip(FEATURES,values)]
        explanation.sort(key=lambda x:abs(x['contribution']),reverse=True)
    except Exception as exc:
        explanation_status=f'SHAP unavailable for this model/runtime: {type(exc).__name__}'
    else:
        explanation_status='SHAP contributions relative to the stored training background; association is not causation.'
    if (MODEL_DIR/'risk_model.joblib').exists():
        clf=joblib.load(MODEL_DIR/'risk_model.joblib'); probability=float(clf.predict_proba(row)[0][1])
        risk_probability=round(probability,4)
    else: risk_probability=None
    return {'predicted_score':round(score,2),'development_support_band':risk,'risk_probability':risk_probability,'model_version':'score-model-v1','explanation_status':explanation_status,'shap_contributions':explanation,'input_features':payload.model_dump(),'disclaimer':'This is an estimate for academic support, not a guaranteed result or a decision about a student.'}

@app.post('/cluster')
def cluster(payload:PredictionInput):
    path=MODEL_DIR/'cluster_model.joblib'
    if not path.exists(): raise HTTPException(409,'No clustering model found. Train first.')
    model=joblib.load(path); label=int(model.predict(pd.DataFrame([payload.model_dump()])[FEATURES])[0])
    return {'cluster':label,'meaning':'Unlabelled statistical group; inspect cluster profiles before assigning an interpretation.'}
