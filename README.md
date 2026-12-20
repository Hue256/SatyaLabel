# SatyaLabel — Vernacular AI Compliance & Consumer Protection Agent

**Track 01: AI for Bharat | HackWithAditya 2026 | Team Pheonix (Aditya Degree College, Kakinada)**

SatyaLabel turns any smartphone camera into an automated **Legal Metrology (Packaged Commodities) Rules, 2011** and **FSSAI Labelling Regulations** auditor. Shoppers snap front/back photos of a packaged product and receive a deterministic compliance audit, spoken **Telugu & Hindi** voice verdicts, and a downloadable **National Consumer Helpline (INGRAM)** grievance PDF.

## Quick start (one command)

From the repository root, run `.\start.ps1` in PowerShell on Windows or
`./start.sh` in a Linux/macOS terminal. The scripts create a local Python
virtual environment, install missing backend/test and frontend dependencies,
initialize `backend/data/satyalabel.db`, and start the API and web app.
Open [http://localhost:3000](http://localhost:3000); the API is at
[http://localhost:8000](http://localhost:8000). Press `Ctrl+C` to stop both
services in Linux/macOS. On Windows, close the backend and frontend terminal
windows opened by the script.

Set `GEMINI_API_KEY` in the repository-root `.env` (or `backend/.env`) to
enable Gemini-powered chat and vision features.

---

## System Architecture
1. **Capture & Compression (rontend/src/components/Capture/):** Mobile camera upload with HTML5 Canvas compression (< 250 KB) for low-bandwidth store environments.
2. **Vision & Multimodal Extraction (ackend/vision/):** OpenCV glare/skew preprocessing + Gemini Vision structured JSON extraction (mrp, 
et_qty, unit_price, mfg_date, exp_date, ssai_no).
3. **Deterministic Rule Engine (ackend/core/):** Pure Python validators (zero LLM arithmetic) checking expired dates, MRP vs. unit sale price consistency, mandatory declarations, and 14-digit FSSAI license format.
4. **Statutory RAG (ackend/rag/):** Retrieves exact Legal Metrology & FSSAI rule citations and checks Rule 26 exemptions (< 10g / 10ml packs).
5. **Vernacular Voice & INGRAM PDF (ackend/voice/, ackend/reports/):** Generates Telugu/Hindi spoken audio verdicts (edge-tts / gTTS) and formatted A4 complaint PDFs (ReportLab).

---

## Local Setup Instructions

### 1. Backend (FastAPI)
\\\powershell
python -m venv venv
.\venv\Scripts\activate
pip install -r backend/requirements.txt
# Create backend/.env and add: GEMINI_API_KEY=your_api_key_here
uvicorn backend.main:app --reload
\\\

### API authentication and demo users
The API uses bearer JWTs and role-based access. On startup, the backend creates
the SQLite `users` and `audit_logs` tables in `backend/data/satyalabel.db` if
they are missing, then seeds any missing demo users. Existing user accounts
and password hashes are not overwritten.

| Username | Role | Demo password |
|---|---|---|
| `consumer` | Consumer | `consumer-demo-2026!` |
| `inspector` | Inspector | `inspector-demo-2026!` |
| `admin` | Admin | `admin-demo-2026!` |

Set a unique `JWT_SECRET` of at least 32 UTF-8 bytes in the root or `backend/.env` before deployment.
The development-only fallback is not suitable for production. Demo passwords
can be overridden before the first start with `DEMO_CONSUMER_PASSWORD`,
`DEMO_INSPECTOR_PASSWORD`, and `DEMO_ADMIN_PASSWORD`; already-seeded passwords
are intentionally not changed on later starts. Replace or disable demo accounts
before exposing a deployment to users.

The login endpoint is `POST /api/auth/login` with JSON `username` and `password`;
send the returned `access_token` as `Authorization: Bearer <token>`. Use
`GET /api/auth/me` to check the active account. Consumer routes include single
label/barcode audits, chat, and speech; the admin audit-log view is available
at `GET /api/admin/audit-logs`. Inspector and admin roles may start a batch
audit session with `POST /api/audit/session/start` and read
`GET /api/dashboard/summary`. Inspector roles can download audit-log summaries
from `GET /api/dashboard/export/csv` and `/api/dashboard/export/pdf`. Admins
can filter the audit log with `role`, `action`, and `limit` query parameters
(maximum 500 entries). These endpoints provide minimal R4 session/dashboard
support; full R1 batch-session workflows and R3 dashboard analytics are not
implemented in this repository yet.

### 2. Frontend (React + Vite + Tailwind CSS)
\\\powershell
cd frontend
yarn install
yarn start
\\\

### Inspector dashboard data

Run `python backend\seed_db.py` to populate the local SQLite database with 500 repeatable sample audits across Andhra Pradesh. The inspector dashboard reads store-level data from `/api/dashboard/stores`, filtered violation summaries from `/api/dashboard/summary`, and district CSV exports from `/api/dashboard/export`.

---

## AI Tool & API Disclosure (HackWithAditya Rulebook Section 06)
- **Runtime AI APIs:** Google Gemini Vision API (google-genai) for structured label field extraction; Microsoft Edge-TTS / gTTS for Telugu and Hindi speech synthesis.
- **Development Assistance:** AI coding assistants were used during initial scaffolding and boilerplate structuring; all deterministic rules, statutory mappings, and UI flows were reviewed, tested, and verified by Team Pheonix.
