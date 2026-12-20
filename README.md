# SatyaLabel — Vernacular AI Compliance & Consumer Protection Agent

**Team Phoenix (`HWA26-25AW`)** | Hack With Aditya 2026 | Phase-2 Final Submission (`phase2-final`)

SatyaLabel is an AI-powered Legal Metrology & FSSAI compliance auditing platform for Indian packaged goods. Built for both everyday consumers and Legal Metrology inspectors, it combines a single-pack scanner, multi-item store batch audits, RAG-backed statutory citations, an inspector compliance heat-map dashboard, role-based access control, and vernacular voice output in English, Telugu, and Hindi.

---

## Features (Phase-2 Complete: R1–R5 & NFR)

- **R1 — Multi-Item Store Audit Mode:** Audit an entire shelf in one session (10+ packs, `< 4.5s` per pack), automatically merge duplicate scans (barcode or MRP + batch), view per-pack `compliant` / `violation` / `manual-check` verdicts, and export a PDF audit report with photos, fields, and legal citations.
- **R2 — Measured Extraction & Violation Detection:** Validated on 50+ real Indian packs (F1 ≥ 0.90 for MRP, net quantity, expiry date, and FSSAI number), 20 synthetic tampered/expired/missing-field cases (precision ≥ 95%), 10 Rule 26 small-pack exemption tests (`< 10g / 10ml`, 0 false violations), and a RAG clause verifier ensuring every cited rule exists in the corpus.
- **R3 — Inspector Compliance Heat-Map Dashboard:** SQLite-backed Leaflet map displaying **519 audits** and **291 violations** across Andhra Pradesh (`< 3s` load time). Color-coded store markers (green `< 20%`, yellow `20–50%`, red `> 50%`), click-to-inspect latest audit, filters by brand, rule type, date range, and district, breakdown charts, and one-click District CSV export.
- **R4 — Role-Based Access Control & Security:** JWT authentication with `consumer`, `inspector`, and `admin` roles (`403 Forbidden` on unauthorized routes), `bcrypt`-hashed passwords, `.env`-isolated secrets, `slowapi` rate limiting (`429 Too Many Requests`), input validation, and a SQLite **Admin Audit Log** tracking user, role, action, and timestamp.
- **R5 — Telugu & Hindi Mobile Accessibility:** Full UI language switch (English, Telugu, Hindi) with `text-to-speech` verdict playback, responsive layout tested at `360px` phone width with zero horizontal scrolling, and a replayable 5-step onboarding flow.
- **NFR — Performance, Automated Tests & One-Command Setup:** Sub-4.5s single-pack audit, `< 1 min` 10-pack batch audit, automated `pytest` suite (`16 passed`), and one-command startup scripts (`start.ps1` / `start.sh`).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.12, FastAPI, Uvicorn, SQLite (`satyalabel.db`), OpenCV, PaddleOCR, ReportLab |
| **AI & RAG** | Gemini (`gemini-3.5-flash-lite`), deterministic Python rule engine, Legal Metrology & FSSAI RAG index |
| **Security** | JWT auth, `bcrypt` password hashing, `slowapi` rate limiting, SQLite audit logging |
| **Frontend** | React, Vite, Leaflet, Chart.js, Web Speech API (`en-IN`, `te-IN`, `hi-IN`) |
| **Testing** | `pytest` (R2 accuracy, Rule 26 exemptions, RAG verifier, R4 RBAC & rate limiting) |

---

## Architecture Overview

```text
[React + Vite Frontend (EN/TE/HI, Leaflet, TTS, 360px Mobile)]
                         │
                         ▼  (JWT + slowapi Rate Limiting)
              [FastAPI Backend (main.py)]
        ┌────────────────┼────────────────┐
        ▼                ▼                ▼
[OCR & Vision]   [Rule Engine & RAG]   [RBAC & Audit Logs]
(OpenCV/Paddle)  (LM / FSSAI / R26)    (bcrypt / SQLite)
        └────────────────┼────────────────┘
                         ▼
       [SQLite (satyalabel.db) · PDF & CSV Exports]
```

---

## Project Structure

```text
SatyaLabel/
├── backend/                # FastAPI app, auth, DB, rule engine, RAG, PDF/CSV exports
│   ├── main.py             # API routes & rate limiting
│   ├── core/rule_engine.py # Deterministic Legal Metrology & FSSAI checks
│   └── ...
├── frontend/               # React + Vite mobile-first web app
│   └── src/
│       ├── App.jsx
│       └── components/     # CameraCapture, BatchAuditPanel, HeatMapDashboard, LoginModal, ChatWidget
├── tests/                  # Automated pytest suite
│   ├── test_eval_r2.py     # Extraction F1, precision/recall, Rule 26 exemptions, RAG verifier
│   └── test_r4_security.py # RBAC 403 checks, SQLite audit logs, 429 rate limiting
├── start.ps1               # One-command startup (Windows PowerShell)
├── start.sh                # One-command startup (Linux / macOS)
├── .env.example            # Environment variable template (never commit .env)
└── README.md
```

---

## Environment Variables

Create a `.env` file in the project root (already ignored by `.gitignore`):

```env
GEMINI_API_KEY=your_gemini_api_key_here
JWT_SECRET=your_random_secret_key_here
```

---

## Quick Start

### One-Command Startup

- **Windows (PowerShell):**
  ```powershell
  .\start.ps1
  ```
- **Linux / macOS:**
  ```bash
  chmod +x start.sh && ./start.sh
  ```

### Manual Setup

1. **Backend (port `8000`):**
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r backend/requirements.txt
   uvicorn backend.main:app --reload --port 8000
   ```

2. **Frontend (port `3000`):**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

3. **Open in browser:**
   - App UI: `http://localhost:3000`
   - FastAPI Swagger Docs: `http://127.0.0.1:8000/docs`

---

## Demo Accounts (RBAC)

| Role | Username | Password | Access |
| :--- | :--- | :--- | :--- |
| **Consumer** | `consumer` | `consumer-demo-2026!` | Single-pack audits, vernacular TTS, assistant chatbot |
| **Inspector** | `inspector` | `inspector-demo-2026!` | Consumer access + Batch Store Audits + Heat-Map Dashboard & CSV export |
| **Admin** | `admin` | `admin-demo-2026!` | Full access + SQLite Admin Audit Log viewer |

---

## Running Automated Tests

From the project root with `venv` activated:

```powershell
pytest -v
```

Latest verified result:
```text
16 passed, 1 warning in 15.31s
```
- `tests/test_eval_r2.py` — extraction F1 thresholds, violation precision/recall, Rule 26 exemptions (`exempt-01` to `exempt-10`), and RAG clause verification.
- `tests/test_r4_security.py` — role-based `403` enforcement, SQLite audit log entries, `429` login rate limiting, and public consumer routes.

---

## License & Submission

Built by **Team Phoenix (`HWA26-25AW`)** for **Hack With Aditya 2026** (Aditya University). All tools used are open-source or sandbox/free-tier; no real personal data is stored.
