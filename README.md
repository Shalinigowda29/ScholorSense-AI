# ScholarSense AI

AI-powered student performance analytics platform built with React, Express, SQLite/Prisma and a Python ML service.

## Architecture
- `frontend/`: React + Vite dashboard and authenticated academic assistant.
- `backend/`: Express REST API, JWT authentication, Prisma ORM and SQLite.
- `ml-engine/`: FastAPI model training and prediction service.

## Prerequisites
- Node.js 18 or newer
- Python 3.10–3.12 recommended for the pinned ML dependencies
- npm

**Database:** SQLite. No PostgreSQL server or PostgreSQL connection string is used.

## 1. Backend
Open a terminal:

```powershell
cd backend
Copy-Item .env.example .env
```

Edit `backend/.env` and set a long random `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (at least 12 characters). Keep `DATABASE_URL="file:./dev.db"`.

```powershell
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run seed:admin
npm run dev
```

Backend health: `http://localhost:5000/api/health`.

The seed command creates or resets the configured admin account. Do not run it with a shared or production password.

## 2. ML engine
Open a second terminal:

```powershell
cd ml-engine
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

ML health: `http://localhost:8000/health`.

Train a model by uploading an authorized CSV to `POST http://localhost:8000/train` using the FastAPI docs at `http://localhost:8000/docs`. Required columns:

`attendance_pct,ia_average_pct,assignment_average_pct,previous_semester_pct,final_score`

All values must be numeric percentages from 0 to 100. At least 30 usable rows are required by the development training endpoint. Prefer a larger, representative, consented dataset and chronological validation before institutional use. The training endpoint's random split metrics are not proof of generalization.

## 3. Frontend (plain HTML, CSS and JavaScript)
Open a third terminal:

```powershell
cd frontend
npm start
```

Open `http://localhost:5500` and sign in using the admin credentials configured in `backend/.env`. The frontend has no React, JSX, Vite or frontend npm dependencies. The API base defaults to `http://localhost:5000/api`; set `window.SCHOLARSENSE_API_URL` before `app.js` in `index.html` if your backend uses a different address.

## Student accounts
Student login requires a `User` with role `STUDENT` and a linked `Student` profile. Provision student and faculty accounts through a controlled institutional onboarding process. Do not expose public faculty registration.

## Key endpoints
- `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/academic/overview`
- `GET /api/academic/me` (student's own profile)
- `GET/POST /api/academic/students`, `/departments`, `/subjects`
- `POST /api/academic/attendance`, `/assessments`, `/results`
- `POST /api/ml/predict/me` (student; requires a trained model and sufficient stored records)
- `POST /api/assistant/chat`, `GET /api/assistant/recommendations`

## Important limitations and safe use
- The assistant currently produces deterministic, record-grounded summaries. It is not an LLM and does not invent missing marks.
- The ML risk band is a development support indicator, not a validated institutional decision. Do not use it for grading, discipline, admissions, scholarships or denial of opportunities.
- SHAP explanations are associations, not causal explanations. SHAP may be unavailable for some model/runtime combinations; the API reports that state.
- Faculty access to individual student assistant conversations is intentionally not enabled until assignment-level authorization is enforced.
- The current UI connects login, role-aware overview, student profile, record-based assistant and student prediction. Full admin/faculty CRUD screens and CSV-to-database import still require further implementation.
- Use authorized, minimized or pseudonymized student records. Never commit `.env`, real student data, trained models containing sensitive information, or database files.

## Production checklist
1. Use HTTPS and a managed secret store.
2. Configure exact CORS origins and reverse-proxy rate limits.
3. Back up the SQLite database and use persistent storage. For multi-instance/high-write deployments, migrate to a managed database only through a planned migration (current project configuration remains SQLite).
4. Add faculty assignment checks to every student-level route.
5. Add audit review, retention controls, consent/authorization and access procedures.
6. Evaluate ML with representative, time-separated validation and monitor drift before enabling student-facing predictions.


## Stage 4 — Institutional Data Management

See [docs/STAGE4.md](docs/STAGE4.md). Admins can now create departments, semesters, student/faculty accounts, subjects, faculty assignments and student enrollments, then enter attendance, internal assessments and semester results from the HTML dashboard. New admin endpoints are protected by ADMIN role authorization.

## Final completion stage (Stage 5)

### Faculty workspace
Faculty accounts created by an administrator can sign in and load `/api/faculty/me`. The workspace lists only subjects assigned to that faculty member and students enrolled in those subjects. Faculty can record attendance, assessments and semester results from the workspace. Server-side checks enforce subject assignment and enrollment for all faculty writes and student-profile access.

### Academic CSV import (Admin)
The Admin Data Management area includes a CSV importer. Import one record type per file. The importer matches `USN` and `subjectCode` to existing student and subject records, then submits validated rows to `POST /api/admin/import` (maximum 500 rows per request). Required headers:

- Attendance: `USN,subjectCode,classesHeld,classesAttended`
- Assessment: `USN,subjectCode,title,score,maxScore`
- Semester result: `USN,subjectCode,semesterNo,score,maxScore`

Create departments, student/faculty accounts, semesters, subjects, faculty assignments and student enrollments before importing academic records. CSV import uses existing records only; it does not create synthetic students or subjects.

### Student AI and ML
Students can view their own stored academic profile, ask the record-grounded assistant questions and request an ML estimate. Prediction requires attendance, assessment and previous semester result records, plus a trained model in `ml-engine/models`. The support band is developmental guidance only and must not be used as an official academic decision. Train with representative, authorized historical data; the ML service's training endpoint requires a CSV with the four feature columns and `final_score` and at least 30 usable rows.

### Final-stage validation
Run `npm install` in `backend`, `npx prisma generate`, then `npm run dev`. Run the ML engine separately and the static frontend using `npm start`. JavaScript syntax and Python compilation checks are part of this delivery; end-to-end testing still requires your local `.env`, SQLite data, dependencies and a trained model. Do not run `prisma migrate reset` against your working database.
