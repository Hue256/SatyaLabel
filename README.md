# SatyaLabel — Vernacular AI Compliance & Consumer Protection Agent

**Track 01: AI for Bharat | HackWithAditya 2026 | Team Pheonix (Aditya Degree College, Kakinada)**

SatyaLabel turns any smartphone camera into an automated **Legal Metrology (Packaged Commodities) Rules, 2011** and **FSSAI Labelling Regulations** auditor. Shoppers snap front/back photos of a packaged product and receive a deterministic compliance audit, spoken **Telugu & Hindi** voice verdicts, and a downloadable **National Consumer Helpline (INGRAM)** grievance PDF.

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
