import React, { lazy, Suspense, useEffect, useState } from "react";
import BarcodeScanner from "./components/Capture/BarcodeScanner";
import CameraCapture from "./components/Capture/CameraCapture";
import Scorecard from "./components/Dashboard/Scorecard";
import ExtractedFieldsTable from "./components/Dashboard/ExtractedFieldsTable";
import ViolationCard from "./components/Dashboard/ViolationCard";
import ChatWidget from "./components/ChatWidget";
import BatchAuditPanel from "./components/BatchAuditPanel";
import LoginModal from "./components/LoginModal";
import { auditByBarcode, auditLabel, downloadDashboardExport, logCsvExport } from "./api/client";
import { clearAuthToken, getAuthToken, getCurrentUser } from "./api/auth";
import { translate } from "./i18n";

const HeatMapDashboard = lazy(() => import("./components/HeatMapDashboard"));
const AuditLogPanel = lazy(() => import("./components/AuditLogPanel"));

const OFFICIAL_RULES = [
  {
    id: "lmpc",
    href: "https://consumeraffairs.gov.in/pages/legal-metrology-act",
    label: "Legal Metrology (Packaged Commodities) Rules",
    tooltip: "Official Legal Metrology Rules — Dept. of Consumer Affairs",
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v18" />
        <path d="M5 7h14" />
        <path d="M7 7l-3 7h6l-3-7z" />
        <path d="M17 7l-3 7h6l-3-7z" />
        <path d="M8 21h8" />
      </svg>
    ),
  },
  {
    id: "fssai",
    href: "https://www.fssai.gov.in/docs/food-law/regulations/Comp_Labelling_Display_Version_IX_04_12_2026.pdf",
    label: "FSSAI Labelling & Display Regulations",
    tooltip: "Official FSSAI (Labelling & Display) Regulations, 2020 — Version IX (Dec 2026)",
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
  },
];

function OfficialRuleIcons({ language }) {
  const t = (message) => translate(language, message);
  return (
    <div className="flex items-center gap-2">
      {OFFICIAL_RULES.map((rule) => (
        <a
          key={rule.id}
          href={rule.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t(rule.label)}
          className="group relative flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 border border-slate-700/80 text-slate-300 hover:text-emerald-400 hover:border-emerald-500/60 transition"
        >
          {rule.icon}
          <span className="pointer-events-none absolute right-0 top-11 z-20 w-56 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-[11px] font-medium leading-snug text-slate-100 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
            {t(rule.tooltip)}
          </span>
        </a>
      ))}
    </div>
  );
}

function InspectorAccessPrompt({ feature, onLogin }) {
  return (
    <section className="rounded-2xl border border-amber-500/30 bg-slate-900 p-6 text-center">
      <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
        Inspector access required
      </p>
      <h2 className="mt-2 text-xl font-extrabold text-slate-100">{feature} is locked</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        Sign in with an inspector or admin account to access store audits and compliance data.
      </p>
      <button
        type="button"
        onClick={onLogin}
        className="mt-4 min-h-[42px] rounded-xl bg-emerald-500 px-4 text-sm font-extrabold text-slate-950 transition hover:bg-emerald-400"
      >
        Sign in or switch account
      </button>
    </section>
  );
}

const DEMO_BARCODES = [
  { code: "8901063371250", label: "Britannia Marie Gold", badge: "GREEN" },
  { code: "2000000000017", label: "Expired Biscuit Pack", badge: "RED" },
  { code: "2000000000024", label: "Missing MRP Snack", badge: "RED" },
  { code: "2000000000031", label: "Invalid FSSAI Juice", badge: "RED" },
  { code: "2000000000048", label: "Unit Price Mismatch", badge: "AMBER" },
  { code: "2000000000055", label: "Missing Customer Care", badge: "AMBER" },
];

const HISTORY_KEY = "satyalabel_history";
const STATUS_STYLES = {
  GREEN: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  AMBER: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  RED: "border-rose-500/30 bg-rose-500/10 text-rose-300",
};

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((entry) => entry?.audit && typeof entry.audit === "object").slice(0, 25)
      : [];
  } catch {
    return [];
  }
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function downloadAuditCsv(audit) {
  const sourceNames = {
    barcode_dataset: "Barcode Dataset",
    open_food_facts: "Open Food Facts (Live)",
  };
  const status = audit.risk_level ?? "";
  const source = sourceNames[audit.extraction_mode] ?? "Computer Vision Fallback";
  const columns = [
    "Record Type", "Field", "Value", "Score", "Status", "Extraction Source",
    "Violation Code", "Severity", "Title", "Statutory Reference", "Explanation", "Remediation",
  ];
  const rows = [columns];

  Object.entries(audit.extracted_fields ?? {}).forEach(([field, value]) => {
    rows.push(["Extracted Field", field, value, audit.compliance_score, status, source]);
  });
  (audit.violations ?? []).forEach((violation) => {
    rows.push([
      "Violation", "", "", audit.compliance_score, status, source,
      violation.code, violation.severity, violation.title, violation.citation,
      violation.explanation, violation.remediation,
    ]);
  });

  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  const filename = (audit.extracted_fields?.product_name ?? "audit-report")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
    .trim() || "audit-report";
  link.href = url;
  link.download = `${filename}-report.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [audit, setAudit] = useState(null);
  const [chatAuditContext, setChatAuditContext] = useState(null);
  const [user, setUser] = useState(null);
  const [apiNotice, setApiNotice] = useState("");
  const [language, setLanguage] = useState("en");

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const handleApiNotice = (event) => {
      if (event.detail?.status === 401) {
        clearAuthToken();
        setUser(null);
        setApiNotice("Your session expired. Please sign in again.");
      } else if (event.detail?.status === 403) {
        setApiNotice("That action is restricted for your current role.");
      } else if (event.detail?.status === 429) {
        setApiNotice("You’re making requests too quickly. Please wait a moment and try again.");
      }
    };
    window.addEventListener("satyalabel:api-notice", handleApiNotice);
    if (getAuthToken()) {
      getCurrentUser()
        .then(setUser)
        .catch(() => {
          clearAuthToken();
          setUser(null);
        });
    }
    return () => window.removeEventListener("satyalabel:api-notice", handleApiNotice);
  }, []);

  const handleAuthenticated = (nextUser) => {
    setUser(nextUser);
    setApiNotice("");
  };

  return (
    <>
      <AppScreen
        audit={audit}
        setAudit={setAudit}
        onAuditContextChange={setChatAuditContext}
        user={user}
        setUser={setUser}
        apiNotice={apiNotice}
        setApiNotice={setApiNotice}
        onAuthenticated={handleAuthenticated}
        language={language}
        setLanguage={setLanguage}
      />
      <ChatWidget auditContext={chatAuditContext ?? audit} language={language} />
    </>
  );
}

function AppScreen({
  audit,
  setAudit,
  onAuditContextChange,
  user,
  setUser,
  apiNotice,
  setApiNotice,
  onAuthenticated,
  language,
  setLanguage,
}) {
  const [mode, setMode] = useState("audit");
  const [barcode, setBarcode] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [history, setHistory] = useState(readHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyText, setBusyText] = useState("Checking product compliance");
  const [error, setError] = useState("");
  const [fallbackNotice, setFallbackNotice] = useState("");
  const [dashboardExportError, setDashboardExportError] = useState("");
  const [loginRequest, setLoginRequest] = useState(0);
  const canInspect = ["inspector", "admin"].includes(user?.role);
  const t = (message) => translate(language, message);

  const recordCsvAndDownload = async () => {
    try {
      if (!audit?.audit_id) throw new Error("This saved report cannot be exported. Run a new audit first.");
      await logCsvExport(audit.audit_id);
      downloadAuditCsv(audit);
    } catch (exportError) {
      setError(exportError.message || "Could not export this report.");
    }
  };
  const loginControl = (
    <LoginModal
      user={user}
      openRequest={loginRequest}
      onAuthenticated={onAuthenticated}
      language={language}
      onLogout={() => {
        setUser(null);
        setApiNotice("");
      }}
    />
  );
  const auditLogControl = user?.role === "admin" ? (
    <Suspense fallback={null}>
      <AuditLogPanel user={user} language={language} />
    </Suspense>
  ) : null;
  const languageSelector = (
    <div role="group" aria-label={t("Select language")} className="flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 p-0.5">
      {[
        { code: "en", label: "EN" },
        { code: "te", label: "తెలుగు" },
        { code: "hi", label: "हिन्दी" },
      ].map((item) => (
        <button
          key={item.code}
          type="button"
          lang={item.code === "te" ? "te" : item.code === "hi" ? "hi" : "en"}
          aria-pressed={language === item.code}
          onClick={() => setLanguage(item.code)}
          className={`min-h-11 rounded-full px-2 text-[11px] font-extrabold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 ${
            language === item.code
              ? "bg-emerald-500 text-slate-950"
              : "text-slate-300 hover:bg-slate-800"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
  const exportDashboard = async (format) => {
    setDashboardExportError("");
    try {
      await downloadDashboardExport(format);
    } catch (exportError) {
      setDashboardExportError(exportError.message || "Could not download the dashboard export.");
    }
  };

  const completeAudit = (result, scannedBarcode = "") => {
    setAudit(result);
    onAuditContextChange(result);
    const entry = {
      timestamp: new Date().toISOString(),
      product_name: result.extracted_fields?.product_name ?? "Unknown product",
      barcode: scannedBarcode || undefined,
      score: result.compliance_score,
      status: result.risk_level,
      extraction_mode: result.extraction_mode,
      violation_codes: (result.violations ?? []).map((violation) => violation.code),
      audit: result,
    };
    const updatedHistory = [entry, ...history].slice(0, 25);
    setHistory(updatedHistory);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updatedHistory));
    } catch {
      setError("Audit completed, but scan history could not be saved in this browser.");
    }
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
      setError("");
    } catch {
      setError("History was cleared for this session, but could not be removed from browser storage.");
    }
  };

  const runBarcodeAudit = async (codeToAudit) => {
    const code = (codeToAudit ?? barcode).trim();
    if (!code) {
      setError("Please enter or scan a barcode number.");
      return;
    }
    setBusy(true);
    setBusyText("Looking up barcode & checking rules...");
    setError("");
    setFallbackNotice("");
    try {
      completeAudit(await auditByBarcode(code), code);
    } catch (requestError) {
      const msg = requestError.message || "";
      if (msg.toLowerCase().includes("not found")) {
        setFallbackNotice(
          `Barcode "${code}" wasn't found in either registry. Upload label photos for a Computer Vision audit.`
        );
        setScannerOpen(false);
      } else {
        setError(msg || "Something went wrong while auditing the barcode.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoAudit = async (front, back) => {
    setBusy(true);
    setBusyText("Running Computer Vision on label photos...");
    setError("");
    setFallbackNotice("");
    try {
      completeAudit(await auditLabel(front, back), barcode.trim());
    } catch (requestError) {
      setError(requestError.message || "Something went wrong while auditing the label.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runBarcodeAudit(barcode);
  };

  const toggleScanner = () => {
    setScannerOpen((open) => !open);
  };

  const filteredHistory = history.filter((entry) => {
    const query = historySearch.trim().toLowerCase();
    return !query || `${entry.product_name ?? ""} ${entry.barcode ?? ""}`.toLowerCase().includes(query);
  });
  const flaggedRules = history
    .flatMap((entry) => entry.violation_codes ?? [])
    .reduce((counts, code) => {
      counts[code] = (counts[code] ?? 0) + 1;
      return counts;
    }, {});
  const topFlaggedRules = Object.entries(flaggedRules)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5);

  if (busy) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-8 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mb-5">
          <div className="w-8 h-8 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin" />
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight">{t(busyText)}</h2>
        <p className="text-slate-400 text-sm mt-2 max-w-sm">
          Verifying Legal Metrology &amp; FSSAI rules and generating voice verdict...
        </p>
      </div>
    );
  }

  if (audit) {
    const isRegistryLookup = ["barcode_dataset", "open_food_facts"].includes(audit.extraction_mode);
    const sourceType = isRegistryLookup ? "Registry Lookup" : "Label Extraction";
    const sourceName = {
      barcode_dataset: "Barcode Dataset",
      open_food_facts: "Open Food Facts (Live)",
    }[audit.extraction_mode] ?? "Computer Vision Fallback";
    const fields = audit.extracted_fields ?? {};
    const isUnreadable = (value) =>
      value == null || String(value).trim() === "" || /^not readable$/i.test(String(value).trim());
    const keyFields = [
      fields.mrp,
      fields.net_quantity ?? fields.net_qty_value,
      fields.expiry_date ?? fields.exp_date ?? fields.best_before_days,
      fields.consumer_care ?? fields.customer_care,
    ];
    const needsPhotoReview =
      /needs review/i.test(String(fields.product_name ?? "")) ||
      keyFields.every(isUnreadable);
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-extrabold tracking-widest text-emerald-400 uppercase">
                  SATYALABEL / RESULT
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 border border-slate-700 px-2.5 py-1 text-[10px] font-bold text-slate-300">
                  <span className="text-slate-500">{sourceType}</span>
                  <span aria-hidden="true">·</span>
                  {sourceName}
                </span>
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">{t("Audit report")}</h1>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <OfficialRuleIcons language={language} />
              {auditLogControl}
              {loginControl}
              {languageSelector}
              <button
                type="button"
                onClick={() => {
                  setAudit(null);
                  setBarcode("");
                  setFallbackNotice("");
                  setError("");
                  setScannerOpen(false);
                }}
                className="min-h-11 px-4 py-2.5 rounded-full border border-slate-700 text-emerald-400 text-xs font-extrabold hover:bg-slate-900 transition"
              >
                {t("New audit")}
              </button>
            </div>
          </div>

          {apiNotice && (
            <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              <div className="flex items-center justify-between gap-3">
                <span>{t(apiNotice)}</span>
                <button type="button" onClick={() => setApiNotice("")} aria-label={t("Dismiss message")} className="min-h-11 min-w-11 text-amber-100">×</button>
              </div>
            </div>
          )}

          {needsPhotoReview ? (
            <div className="rounded-2xl bg-amber-950/60 border border-amber-600/50 p-5 text-amber-100">
              <p className="font-extrabold text-base">
                Photo unclear — please upload a sharper, well-lit photo of the label.
              </p>
              <button
                type="button"
                onClick={() => {
                  setAudit(null);
                  setMode("audit");
                  setBarcode("");
                  setFallbackNotice("");
                  setError("");
                  setScannerOpen(false);
                }}
                className="mt-4 min-h-[44px] rounded-xl bg-amber-300 px-4 text-sm font-extrabold text-amber-950 hover:bg-amber-200 transition"
              >
                {t("Retake Label Photo")}
              </button>
            </div>
          ) : (
            <>
              <Scorecard
                audit={audit}
                language={language}
              />
              <button
                type="button"
                onClick={recordCsvAndDownload}
                className="w-full min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-sm font-extrabold text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                {t("Download CSV Report")}
              </button>
              <ExtractedFieldsTable
                fields={audit.extracted_fields}
                language={language}
              />

              <div className="pt-2">
                <h2 className="text-xl font-extrabold">{t("Compliance findings")}</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Every flag is tied to a deterministic check and statutory reference.
                </p>
              </div>

              {audit.violations?.length ? (
                <div className="space-y-3">
                  {audit.violations.map((item) => (
                    <ViolationCard
                      key={item.code}
                      violation={item}
                      language={language}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-emerald-950/50 border border-emerald-700/40 p-5">
                  <p className="font-extrabold text-emerald-300 text-base">{t("No violations detected")}</p>
                  <p className="text-sm text-emerald-200/80 mt-1">
                    The supplied product passed all deterministic Legal Metrology and FSSAI checks.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <span className="text-xs font-extrabold tracking-widest text-emerald-400 uppercase">
              SATYALABEL
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <OfficialRuleIcons language={language} />
            {auditLogControl}
            {loginControl}
            {languageSelector}
          </div>
        </div>

        {apiNotice && (
          <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <div className="flex items-center justify-between gap-3">
              <span>{t(apiNotice)}</span>
              <button type="button" onClick={() => setApiNotice("")} aria-label={t("Dismiss message")} className="min-h-11 min-w-11 text-amber-100">×</button>
            </div>
          </div>
        )}

        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            {t("Scan a barcode. Know the truth.")}
          </h1>
          <p className="text-slate-400 text-base max-w-lg mt-2">
            {t("Instant Legal Metrology & FSSAI compliance auditing for packaged commodities sold in India.")}
          </p>
        </div>

        <div role="tablist" aria-label={t("SatyaLabel modes")} className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900 p-1.5 sm:grid-cols-4">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "audit"}
            onClick={() => setMode("audit")}
            className={`rounded-xl px-3 py-2.5 text-left transition ${
              mode === "audit"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <span className="block text-sm font-extrabold">{t("Label Audit")}</span>
            <span className={`block text-[10px] font-bold ${mode === "audit" ? "text-slate-800" : "text-slate-500"}`}>
              {t("Mode 1 · Active")}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "batch"}
            onClick={() => setMode("batch")}
            className={`rounded-xl px-2 py-2.5 text-left transition sm:px-3 ${
              mode === "batch"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <span className="block text-xs font-extrabold sm:text-sm">{t("Store Audit (Batch)")}</span>
            <span className={`block text-[10px] font-bold ${mode === "batch" ? "text-slate-800" : "text-slate-500"}`}>
<<<<<<< HEAD
              {t("Multi-item")}
=======
              {canInspect ? "Multi-item" : "Inspector sign-in required"}
>>>>>>> 59fc0af (chore: finalize Phase-2 SatyaLabel submission (R1-R5, NFR))
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "verify"}
            onClick={() => setMode("verify")}
            className={`rounded-xl px-3 py-2.5 text-left transition ${
              mode === "verify"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <span className="block text-sm font-extrabold">{t("2D Verify (GS1)")}</span>
            <span className={`block text-[10px] font-bold ${mode === "verify" ? "text-slate-800" : "text-slate-500"}`}>
              {t("Mode 2 · Coming soon")}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "dashboard"}
            onClick={() => setMode("dashboard")}
            className={`rounded-xl px-3 py-2.5 text-left transition ${
              mode === "dashboard"
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <span className="block text-xs font-extrabold sm:text-sm">{t("Heat-Map Dashboard")}</span>
            <span className={`block text-[10px] font-bold ${mode === "dashboard" ? "text-slate-800" : "text-slate-500"}`}>
<<<<<<< HEAD
              {t("Inspector view")}
=======
              {canInspect ? "Inspector view" : "Inspector sign-in required"}
>>>>>>> 59fc0af (chore: finalize Phase-2 SatyaLabel submission (R1-R5, NFR))
            </span>
          </button>
        </div>

        {mode === "audit" ? (
          <>
            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-lg font-extrabold">{t("Audit the product label")}</h2>
                <p className="text-xs text-slate-400 mt-1">
                  {t("Upload clear front and back photos. The front photo is required; the back is optional.")}
                </p>
              </div>
              <CameraCapture onAudit={handlePhotoAudit} busy={busy} language={language} />
            </section>

            <details className="rounded-2xl bg-slate-900/70 border border-slate-800 px-4 sm:px-5">
              <summary className="cursor-pointer py-4 text-sm font-extrabold text-slate-200">
                {t("Optional: Cross-check with barcode")}
              </summary>
              <div className="space-y-3 pb-4">
                <form onSubmit={handleSubmit} className="flex items-center gap-2">
                  <label htmlFor="barcode-input" className="sr-only">Barcode number</label>
                  <input
                    id="barcode-input"
                    type="text"
                    inputMode="numeric"
                    placeholder={t("Enter barcode number")}
                    value={barcode}
                    onChange={(event) => setBarcode(event.target.value)}
                    className="min-w-0 flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-base text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-5 py-3 text-sm transition"
                  >
                    {t("Audit")}
                  </button>
                </form>

                <button
                  type="button"
                  aria-expanded={scannerOpen}
                  onClick={toggleScanner}
                  className={`min-h-[44px] w-full rounded-xl border px-3 text-sm font-extrabold transition ${
                    scannerOpen
                      ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-300"
                      : "border-slate-700 bg-slate-950 text-slate-200 hover:border-emerald-500/50"
                  }`}
                >
                  {t(scannerOpen ? "Close live barcode scanner" : "Scan barcode with camera")}
                </button>

                {scannerOpen && (
                  <BarcodeScanner
                    showBarcodeUpload={false}
                    showPhotoFallback={false}
                    onScan={(code) => {
                      setBarcode(code);
                      setScannerOpen(false);
                      runBarcodeAudit(code);
                    }}
                    onFallbackManual={() => document.getElementById("barcode-input")?.focus()}
                    onFallbackPhoto={() => setScannerOpen(false)}
                  />
                )}

                <details className="rounded-xl border border-slate-800 bg-slate-950/50 px-3">
                  <summary className="cursor-pointer py-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    {t("Try sample products")}
                  </summary>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-3">
                    {DEMO_BARCODES.map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => {
                          setBarcode(item.code);
                          runBarcodeAudit(item.code);
                        }}
                        className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 px-4 py-3 text-left transition"
                      >
                        <div>
                          <p className="text-sm font-bold text-slate-100">{item.label}</p>
                          <p className="text-xs text-slate-500 font-mono">{item.code}</p>
                        </div>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            item.badge === "GREEN"
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : item.badge === "AMBER"
                              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                              : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                          }`}
                        >
                          {item.badge}
                        </span>
                      </button>
                    ))}
                  </div>
                </details>
              </div>
            </details>
          </>
        ) : mode === "batch" && canInspect ? (
<<<<<<< HEAD
          <BatchAuditPanel
            onAuditCompleted={onAuditContextChange}
            language={language}
=======
          <BatchAuditPanel onAuditCompleted={onAuditContextChange} />
        ) : mode === "batch" ? (
          <InspectorAccessPrompt
            feature="Store Audit (Batch)"
            onLogin={() => setLoginRequest((current) => current + 1)}
>>>>>>> 59fc0af (chore: finalize Phase-2 SatyaLabel submission (R1-R5, NFR))
          />
        ) : mode === "dashboard" && canInspect ? (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm font-bold text-slate-300">
                {t("Loading compliance heat map...")}
              </div>
            }
          >
            <HeatMapDashboard language={language} />
          </Suspense>
        ) : mode === "dashboard" ? (
          <InspectorAccessPrompt
            feature="Heat-Map Dashboard"
            onLogin={() => setLoginRequest((current) => current + 1)}
          />
        ) : mode === "verify" ? (
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8 text-center">
            <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-400">
              Mode 2 · GS1 Digital Link
            </p>
            <h2 className="mt-3 text-xl sm:text-2xl font-extrabold">
              GS1 Digital Link / Sunrise 2027 verifier
            </h2>
            <p className="mt-3 text-sm text-slate-400">
              It will verify GTIN, batch, expiry, and serial details against a factory registry.
            </p>
          </section>
        ) : null}

        {["inspector", "admin"].includes(user?.role) && (
        <section className="rounded-2xl bg-slate-900/70 border border-slate-800 overflow-hidden">
          <button
            type="button"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((open) => !open)}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-800/60 transition"
          >
            <span className="text-sm font-extrabold text-slate-100">{t("History & Dashboard")}</span>
            <span className="text-xs text-slate-400">{history.length} saved scans {historyOpen ? "−" : "+"}</span>
          </button>
          {historyOpen && (
            <div className="border-t border-slate-800 p-4 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: "Total Scanned", count: history.length, tone: "text-slate-100" },
                  { label: "GREEN · Compliant", count: history.filter((entry) => entry.status === "GREEN").length, tone: "text-emerald-300" },
                  { label: "AMBER · Minor", count: history.filter((entry) => entry.status === "AMBER").length, tone: "text-amber-300" },
                  { label: "RED · Non-Compliant", count: history.filter((entry) => entry.status === "RED").length, tone: "text-rose-300" },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                    <p className="text-[10px] leading-tight font-bold text-slate-400">{t(stat.label)}</p>
                    <p className={`mt-1 text-2xl font-black ${stat.tone}`}>{stat.count}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-extrabold">{t("Top Flagged Rules")}</h2>
                <button
                  type="button"
                  disabled={!history.length}
                  onClick={clearHistory}
                  className="text-xs font-bold text-rose-300 hover:text-rose-200 disabled:text-slate-600 disabled:cursor-not-allowed"
                >
                  {t("Clear History")}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => exportDashboard("csv")}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-slate-800"
                >
                  Export audit CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportDashboard("pdf")}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-slate-800"
                >
                  Export audit PDF
                </button>
              </div>
              {dashboardExportError && (
                <p role="alert" className="text-xs text-rose-300">{dashboardExportError}</p>
              )}
              {topFlaggedRules.length ? (
                <ul className="space-y-1.5">
                  {topFlaggedRules.map(([code, count]) => (
                    <li key={code} className="flex justify-between gap-3 text-xs">
                      <span className="font-mono text-slate-300">{code}</span>
                      <span className="text-slate-400">{count} scan{count === 1 ? "" : "s"}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">{t("No flagged rules in saved scans.")}</p>
              )}

              <div className="space-y-2">
                <label htmlFor="history-search" className="sr-only">{t("Search scan history")}</label>
                <input
                  id="history-search"
                  type="search"
                  value={historySearch}
                  onChange={(event) => setHistorySearch(event.target.value)}
                  placeholder={t("Search product name or barcode")}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
                {filteredHistory.length ? (
                  <ul className="max-h-64 overflow-y-auto space-y-1.5">
                    {filteredHistory.map((entry, index) => (
                      <li key={`${entry.timestamp}-${entry.barcode ?? "photo"}-${index}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setAudit(entry.audit);
                            onAuditContextChange(entry.audit);
                          }}
                          className="w-full flex items-center justify-between gap-3 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800 px-3 py-2.5 text-left transition"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-bold text-slate-100">{entry.product_name}</span>
                            <span className="block truncate text-[10px] text-slate-500">
                              {entry.barcode || entry.extraction_mode || "Photo audit"} · {new Date(entry.timestamp).toLocaleString()}
                            </span>
                          </span>
                          <span className="shrink-0 flex items-center gap-2">
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${STATUS_STYLES[entry.status] ?? "border-slate-700 text-slate-300"}`}>
                              {entry.status}
                            </span>
                            <span className="text-xs font-bold text-slate-300">{entry.score}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">
                    {t(history.length ? "No scans match your search." : "Completed audits will appear here.")}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
        )}

        {fallbackNotice && (
          <div className="rounded-2xl bg-amber-950/60 border border-amber-700/60 p-4 text-amber-200">
            <p className="font-extrabold text-sm">Agentic fallback triggered</p>
            <p className="text-xs mt-1">{t(fallbackNotice)}</p>
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-rose-950/70 border border-rose-700/60 p-4 text-rose-200">
            <p className="font-extrabold text-sm">Audit couldn&apos;t run</p>
            <p className="text-xs mt-1">{t(error)}</p>
          </div>
        )}

        <p className="text-xs text-slate-500 text-center px-3 pt-2">
          Always confirm the audit result against the physical package before filing a grievance.
        </p>
      </div>
    </div>
  );
}