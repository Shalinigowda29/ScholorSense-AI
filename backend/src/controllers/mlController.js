import { prisma } from '../config/prisma.js';

export async function predictMyPerformance(req, res, next) {
  try {
    const student = await prisma.student.findUnique({
      where: { userId: req.user.sub },
      include: { attendance: true, assessments: true, results: true },
    });
    if (!student) return res.status(404).json({ message: 'No student profile is linked to this account.' });
    if (!student.attendance.length || !student.assessments.length || !student.results.length) {
      return res.status(409).json({ message: 'A prediction requires recorded attendance, assessment scores and at least one previous semester result. No estimate was generated.' });
    }
    const pct = (score, max) => max > 0 ? (score / max) * 100 : null;
    const attendancePct = student.attendance.reduce((s,a)=>s+(a.classesAttended/a.classesHeld*100),0)/student.attendance.length;
    const assessmentPcts = student.assessments.map(a=>pct(a.score,a.maxScore)).filter(Number.isFinite);
    const assignmentRows = student.assessments.filter(a=>/assignment|project|lab/i.test(a.title));
    const assignmentPcts = (assignmentRows.length ? assignmentRows : student.assessments).map(a=>pct(a.score,a.maxScore)).filter(Number.isFinite);
    const latestSemester = Math.max(...student.results.map(r=>r.semesterNo));
    const previousRows = student.results.filter(r=>r.semesterNo===latestSemester);
    const previousPct = previousRows.reduce((s,r)=>s+pct(r.score,r.maxScore),0)/previousRows.length;
    const payload = {
      attendance_pct: Number(attendancePct.toFixed(3)),
      ia_average_pct: Number((assessmentPcts.reduce((a,b)=>a+b,0)/assessmentPcts.length).toFixed(3)),
      assignment_average_pct: Number((assignmentPcts.reduce((a,b)=>a+b,0)/assignmentPcts.length).toFixed(3)),
      previous_semester_pct: Number(previousPct.toFixed(3)),
    };
    const base = process.env.ML_ENGINE_URL || 'http://127.0.0.1:8000';
    const response = await fetch(`${base}/predict`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(payload), signal:AbortSignal.timeout(12000) });
    const result = await response.json().catch(()=>({}));
    if (!response.ok) return res.status(response.status).json({ message: result.detail || 'ML engine could not generate a prediction. Train a model first.' });
    const saved = await prisma.prediction.create({ data: {
      studentId: student.id,
      modelVersion: result.model_version || 'unknown',
      predictedScore: result.predicted_score,
      riskLevel: result.development_support_band || null,
      explanation: JSON.stringify({ status: result.explanation_status, contributions: result.shap_contributions || [], inputs: payload, disclaimer: result.disclaimer }),
    }});
    res.json({ prediction: { id:saved.id, predictedScore:result.predicted_score, supportBand:result.development_support_band, riskProbability:result.risk_probability, explanationStatus:result.explanation_status, shapContributions:result.shap_contributions || [], createdAt:saved.createdAt }, inputs:payload, disclaimer:result.disclaimer });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.cause?.code === 'ECONNREFUSED') return res.status(503).json({ message: 'ML engine is unavailable. Start the FastAPI service and train a model before requesting predictions.' });
    next(error);
  }
}
