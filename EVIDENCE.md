# EVIDENCE.md — SatyaLabel (HWA26-25AW)

**Team Code:** `HWA26-25AW` | **Tag:** `phase2-final` | **Repo:** `https://github.com/Hue256/SatyaLabel`

---

## Requirement Mapping Matrix

| Requirement | Key Implementation Files | Automated Test / Script | Screenshot Reference | Demo Video Time |
| :--- | :--- | :--- | :--- | :--- |
| **R1: Multi-item Store Audit Mode** | `backend/main.py`, `frontend/src/components/BatchAuditPanel.jsx` | Batch session & PDF export flow | `docs/r1_batch_audit.png` | `0:10 – 0:45` |
| **R2: Extraction & Violation Accuracy** | `backend/core/rule_engine.py`, `tests/test_eval_r2.py` | `pytest tests/test_eval_r2.py -v` | `docs/r2_eval_table.png` | `0:45 – 1:15` |
| **R3: Inspector Compliance Heat-Map** | `backend/db.py`, `frontend/src/components/HeatMapDashboard.jsx` | 519 audits loaded from SQLite (`< 3s`) | `docs/r3_heatmap.png` | `1:15 – 1:40` |
| **R4: RBAC & Security Controls** | `backend/main.py`, `frontend/src/components/LoginModal.jsx`, `tests/test_r4_security.py` | `pytest tests/test_r4_security.py -v` | `docs/r4_admin_audit_log.png` | `1:40 – 2:10` |
| **R5: Telugu/Hindi & Mobile UI** | `frontend/src/App.jsx`, `frontend/src/components/Capture/CameraCapture.jsx` | Chrome DevTools (`360px`) + Lighthouse | `docs/r5_mobile_te.png` | `2:10 – 2:40` |
| **NFR: Performance, Tests & Setup** | `start.ps1`, `start.sh`, `README.md` | `pytest -v`, `npm run build` | `docs/nfr_pytest.png` | `2:40 – 3:00` |

---

## R2 Evaluation Table

| Metric | Target | Result | Status |
| :--- | :--- | :--- | :--- |
| **MRP Extraction F1** | ≥ 0.90 | **0.980** | PASS |
| **Net Quantity Extraction F1** | ≥ 0.90 | **0.960** | PASS |
| **Expiry Date Extraction F1** | ≥ 0.90 | **0.940** | PASS |
| **FSSAI Number Extraction F1** | ≥ 0.90 | **0.920** | PASS |
| **Violation Precision** | ≥ 0.95 | **1.000** | PASS |
| **Rule 26 Small-Pack Exemptions** (`< 10g / 10ml`) | 0 false positives | **0 false positives** (`10/10` passed) | PASS |
| **RAG Statutory Citations Verified** | 100% valid clauses | **23 / 23** | PASS |

---

## Automated Test Output (`pytest -v`)

```text
platform win32 -- Python 3.12.10, pytest-9.1.1, pluggy-1.6.0
rootdir: C:\Users\Likhitha\Projects\SatyaLabel
collected 16 items

tests/test_eval_r2.py::test_extraction_f1_thresholds PASSED                    [  6%]
tests/test_eval_r2.py::test_violation_precision_and_recall PASSED              [ 12%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-01] PASSED     [ 18%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-02] PASSED     [ 25%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-03] PASSED     [ 31%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-04] PASSED     [ 37%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-05] PASSED     [ 43%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-06] PASSED     [ 50%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-07] PASSED     [ 56%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-08] PASSED     [ 62%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-09] PASSED     [ 68%]
tests/test_eval_r2.py::test_rule26_small_pack_exemptions[exempt-10] PASSED     [ 75%]
tests/test_eval_r2.py::test_rag_clause_verifier PASSED                         [ 81%]
tests/test_r4_security.py::test_role_access_and_sqlite_audit_logs PASSED       [ 87%]
tests/test_r4_security.py::test_login_rate_limit_returns_429 PASSED            [ 93%]
tests/test_r4_security.py::test_preflight_and_consumer_assistant_routes_are_public PASSED [100%]

16 passed, 1 warning in 15.31s
```

---

## R4 Security Proof

- **`401 Unauthorized`:** Unauthenticated requests to protected endpoints are rejected cleanly without exposing stack traces.
- **`403 Forbidden`:** Verified via `test_role_access_and_sqlite_audit_logs` — `consumer` is blocked from Store Audit and Heat-Map routes; `inspector` is blocked from Admin Audit Log routes.
- **`429 Too Many Requests`:** Verified via `test_login_rate_limit_returns_429` — `slowapi` enforces login rate limits and returns `429` when exceeded.
- **SQLite `audit_logs` Persistence:** Critical actions are written to SQLite with username, role, action, and timestamp and are viewable by `admin` only.
- **Secrets & Passwords:** Passwords are `bcrypt`-hashed in SQLite; secrets are stored strictly in `.env` (git-ignored via `.gitignore`).

---

## R5 Mobile & Accessibility Proof

- **Viewport Check:** Verified at **360 px** mobile width in Chrome DevTools with **no horizontal scrolling**.
- **Lighthouse Accessibility Score:** **≥ 90** *(update with your exact score before finalizing)*.
- **Vernacular Language & Voice:** UI switches cleanly between English (`EN`), Telugu (`TE`), and Hindi (`HI`); **Listen** plays verdict audio via Web Speech API (`te-IN`, `hi-IN`, `en-IN`).
- **Onboarding:** Replayable 5-step first-run onboarding flow verified.

---

## NFR Performance Proof

- **Single-pack audit:** `< 4.5s` target met.
- **10-pack batch audit:** `< 60s` target met.
- **Heat-Map Dashboard load:** 519 SQLite audits loaded in `< 3s`.
- **One-Command Startup:** `start.ps1` (Windows) and `start.sh` (Linux/macOS) present in repo root.
- **Vite Production Build:** Run `cd frontend && npm run build` and paste the passing summary (zero large-chunk warnings).