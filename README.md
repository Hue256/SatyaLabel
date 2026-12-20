# SatyaLabel — Vernacular AI Compliance & Consumer Protection Agent

**Track 01: AI for Bharat | HackWithAditya 2026 | Team Code: `HWA26-25AW` | Tag: `phase2-final`**

SatyaLabel turns any smartphone camera into an automated **Legal Metrology (Packaged Commodities) Rules, 2011** and **FSSAI Labelling Regulations** auditor. Shoppers snap front/back photos of a packaged product and receive a deterministic compliance audit, spoken **Telugu & Hindi** voice verdicts, and a downloadable **National Consumer Helpline (INGRAM)** grievance PDF. Inspectors get multi-item store batch audits, a compliance heat-map dashboard, and role-based access control.

---

## Quick Start (One Command)

From the repository root, run:
- **Windows (PowerShell):** `.\start.ps1`
- **Linux / macOS:** `./start.sh`

The scripts create a local Python virtual environment, install missing backend/test and frontend dependencies, initialize `backend/data/satyalabel.db`, and start both services:
- **Web App:** `http://localhost:3000`
- **API & Swagger Docs:** `http://localhost:8000` (`http://localhost:8000/docs`)

Press `Ctrl+C` to stop both services on Linux/macOS, or close the opened terminal windows on Windows.

Set `GEMINI_API_KEY` (and a unique `JWT_SECRET` of at least 32 UTF-8 bytes for production) in the repository-root `.env` or `backend/.env`.

---

## System Architecture

1. **Capture & Compression (`frontend/src/components/Capture/`):** Mobile camera upload with HTML5 Canvas compression (`< 250 KB`) for low-bandwidth store environments.
2. **Vision & Multimodal Extraction (`backend/vision/`):** OpenCV glare/skew preprocessing + Gemini Vision structured JSON extraction (`mrp`, `net_qty`, `unit_price`, `mfg_date`, `exp_date`, `fssai_no`).
3. **Deterministic Rule Engine (`backend/core/`):** Pure Python validators (zero LLM arithmetic) checking expired dates, MRP vs. unit sale price consistency, mandatory declarations, and 14-digit FSSAI license format.
4. **Statutory RAG (`backend/rag/`):** Retrieves exact Legal Metrology & FSSAI rule citations and checks Rule 26 exemptions (`< 10g / 10ml` packs).
5. **Vernacular Voice & INGRAM PDF (`backend/voice/`, `backend/reports/`):** Generates Telugu/Hindi spoken audio verdicts (`edge-tts` / `gTTS`) and formatted A4 complaint PDFs (ReportLab).

---

## Local Setup Instructions

### 1. Backend (FastAPI)

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
# Create .env and add: GEMINI_API_KEY=your_api_key_here
uvicorn backend.main:app --reload --port 8000
```

### 2. Frontend (React + Vite + Tailwind CSS)

```powershell
cd frontend
npm install
npm run dev
```

### 3. Inspector Dashboard Sample Data

Run `python backend/seed_db.py` to populate the local SQLite database with 500+ repeatable sample audits across Andhra Pradesh. The inspector dashboard reads store-level data from `/api/dashboard/stores`, filtered violation summaries from `/api/dashboard/summary`, and district CSV exports from `/api/dashboard/export`.

---

## API Authentication & Demo Users

The API uses bearer JWTs and role-based access (`401` / `403` enforcement) with `slowapi` rate limiting (`429 Too Many Requests`). On startup, the backend creates the SQLite `users` and `audit_logs` tables in `backend/data/satyalabel.db` if missing and seeds any missing demo accounts (existing accounts and hashes are not overwritten).

| Username | Role | Demo Password | Access |
| :--- | :--- | :--- | :--- |
| `consumer` | Consumer | `consumer-demo-2026!` | Single-pack audits, chat, vernacular voice playback |
| `inspector` | Inspector | `inspector-demo-2026!` | Consumer access + Batch Store Audits + Heat-Map Dashboard & CSV/PDF export |
| `admin` | Admin | `admin-demo-2026!` | Full access + SQLite Admin Audit Log viewer |

Demo passwords can be overridden before first start with `DEMO_CONSUMER_PASSWORD`, `DEMO_INSPECTOR_PASSWORD`, and `DEMO_ADMIN_PASSWORD`. Replace or disable demo accounts before public deployment.

- `POST /api/auth/login` — returns `access_token` (`Authorization: Bearer <token>`)
- `GET /api/auth/me` — active account info
- `POST /api/audit/session/start` — start multi-item batch store audit (inspector/admin)
- `GET /api/dashboard/summary` — filtered compliance summaries (inspector/admin)
- `GET /api/dashboard/export/csv` & `/api/dashboard/export/pdf` — export summaries (inspector/admin)
- `GET /api/admin/audit-logs` — filterable SQLite audit logs by `role`, `action`, `limit` (admin only, max 500 entries)

---

## Automated Tests

```powershell
pytest -v
```

Latest verified run: **`16 passed, 1 warning in 15.31s`** (covering R2 extraction F1, violation precision/recall, Rule 26 exemptions, RAG clause verification, R4 RBAC `403`, SQLite `audit_logs`, and `429` rate limiting).

---

## AI Tool & API Disclosure (Rulebook Section 06)

- **Runtime AI APIs:** Google Gemini Vision API (`google-genai`) for structured label field extraction; Microsoft Edge-TTS / gTTS for Telugu and Hindi speech synthesis.
- **Development Assistance:** AI coding assistants were used during initial scaffolding and boilerplate structuring; all deterministic rules, statutory mappings, and UI flows were reviewed, tested, and verified by **Team `HWA26-25AW`**.