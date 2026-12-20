import React, { useState } from "react";
import CameraCapture from "./Capture/CameraCapture";
import {
  auditSessionItem,
  getAuditSession,
  getAuditSessionPdf,
  resolveAssetUrl,
  startAuditSession,
} from "../api/client";

const STATUS_STYLES = {
  compliant: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  violation: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  "manual-check": "border-amber-500/30 bg-amber-500/10 text-amber-300",
};

const STATUS_LABELS = {
  compliant: "Compliant",
  violation: "Violation",
  "manual-check": "Manual Check",
};

export default function BatchAuditPanel({ onAuditCompleted, language = "en" }) {
  const [storeName, setStoreName] = useState("");
  const [district, setDistrict] = useState("");
  const [barcode, setBarcode] = useState("");
  const [session, setSession] = useState(null);
  const [summary, setSummary] = useState(null);
  const [cameraKey, setCameraKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const startSession = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const newSession = await startAuditSession({ storeName, district });
      setSession(newSession);
      setSummary(null);
      setBarcode("");
      setCameraKey((current) => current + 1);
      setSummary(await getAuditSession(newSession.session_id));
    } catch (requestError) {
      setError(requestError.message || "The store audit session could not be started.");
    }
  };

  const auditPack = async (frontImage, backImage) => {
    if (!session) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await auditSessionItem(
        session.session_id,
        frontImage,
        backImage,
        barcode,
      );
      setCameraKey((current) => current + 1);
      setBarcode("");
      if (result.audit) onAuditCompleted?.(result.audit);
      if (result.duplicate_merged) {
        setNotice("This pack matched an earlier scan and was marked Duplicate-Merged.");
      }
      try {
        setSummary(await getAuditSession(session.session_id));
      } catch (summaryError) {
        setError(`Pack saved, but the session summary could not refresh: ${summaryError.message}`);
      }
    } catch (requestError) {
      setError(requestError.message || "The pack could not be audited.");
    } finally {
      setBusy(false);
    }
  };

  const downloadSessionPdf = async () => {
    if (!session) return;
    setPdfBusy(true);
    setError("");
    try {
      const result = await getAuditSessionPdf(session.session_id);
      const response = await fetch(resolveAssetUrl(result.pdf_url));
      if (!response.ok) throw new Error("The generated session PDF could not be downloaded.");
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${session.store_name}-audit-session.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError) {
      setError(requestError.message || "The session PDF could not be downloaded.");
    } finally {
      setPdfBusy(false);
    }
  };

  const packsAudited = summary
    ? summary.total_unique_packs + summary.duplicates_merged
    : 0;

  return (
    <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <div>
        <h2 className="text-lg font-extrabold">Store Audit (Batch)</h2>
        <p className="mt-1 text-xs text-slate-400">
          Start a store session, then scan packs one by one. Duplicate scans are retained but not double-counted.
        </p>
      </div>

      <form onSubmit={startSession} className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="batch-store-name" className="mb-1.5 block text-xs font-bold text-slate-300">
            Store Name
          </label>
          <input
            id="batch-store-name"
            value={storeName}
            onChange={(event) => setStoreName(event.target.value)}
            required
            placeholder="e.g. Main Street Market"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="batch-district" className="mb-1.5 block text-xs font-bold text-slate-300">
            District
          </label>
          <input
            id="batch-district"
            value={district}
            onChange={(event) => setDistrict(event.target.value)}
            required
            placeholder="e.g. Hyderabad"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !storeName.trim() || !district.trim()}
          className="min-h-[44px] rounded-xl bg-emerald-500 px-4 text-sm font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
        >
          {session ? "Start New Session" : "Start Session"}
        </button>
      </form>

      {session && (
        <div className="space-y-4 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-extrabold text-slate-100">{session.store_name}</p>
              <p className="text-xs text-slate-400">{session.district}</p>
            </div>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-extrabold text-emerald-300">
              Packs audited: {packsAudited}
            </span>
          </div>

          <div>
            <label htmlFor="batch-barcode" className="mb-1.5 block text-xs font-bold text-slate-300">
              Barcode (optional, for duplicate matching)
            </label>
            <input
              id="batch-barcode"
              type="text"
              inputMode="numeric"
              value={barcode}
              onChange={(event) => setBarcode(event.target.value)}
              placeholder="Scan or enter barcode"
              disabled={busy}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:p-4">
            <p className="mb-2 text-sm font-extrabold text-slate-100">Audit next pack</p>
            <CameraCapture
              key={cameraKey}
              onAudit={auditPack}
              busy={busy}
              language={language}
            />
          </div>
        </div>
      )}

      {summary && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ["Unique packs", summary.total_unique_packs, "text-slate-100"],
              ["Duplicates merged", summary.duplicates_merged, "text-amber-300"],
              ["Compliant", summary.compliant_count, "text-emerald-300"],
              ["Violation", summary.violation_count, "text-rose-300"],
              ["Manual check", summary.manual_check_count, "text-amber-300"],
            ].map(([label, count, tone]) => (
              <div key={label} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-[10px] font-bold text-slate-400">{label}</p>
                <p className={`mt-1 text-xl font-black ${tone}`}>{count}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-extrabold">Session Summary</h3>
            <button
              type="button"
              onClick={downloadSessionPdf}
              disabled={pdfBusy}
              className="min-h-[40px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-xs font-extrabold text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-wait disabled:opacity-60"
            >
              {pdfBusy ? "Preparing PDF..." : "Download Session PDF"}
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full min-w-[700px] divide-y divide-slate-800 text-left">
              <thead className="bg-slate-950/70">
                <tr className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5">Duplicate-Merged</th>
                  <th className="px-3 py-2.5">Broken Rules</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-slate-900/50">
                {summary.items.length ? summary.items.map((item) => (
                  <tr key={item.id} className="align-top text-xs text-slate-200">
                    <td className="max-w-48 px-3 py-3">
                      <p className="font-bold">{item.product_name || "Not readable"}</p>
                      {item.barcode && <p className="mt-1 font-mono text-[10px] text-slate-500">{item.barcode}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`whitespace-nowrap rounded-full border px-2 py-1 text-[10px] font-extrabold ${STATUS_STYLES[item.status]}`}>
                        {STATUS_LABELS[item.status] || "Manual Check"}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-extrabold">{item.compliance_score ?? "—"}</td>
                    <td className="px-3 py-3">
                      {item.is_duplicate ? (
                        <span className="whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-extrabold text-amber-300">
                          Duplicate-Merged
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="max-w-64 px-3 py-3">
                      {item.broken_rules?.length ? (
                        <ul className="space-y-1.5">
                          {item.broken_rules.map((rule, index) => (
                            <li key={`${rule.code}-${index}`}>
                              <span className="font-bold text-rose-300">{rule.code}</span>
                              {rule.citation && <span className="block text-[10px] text-slate-400">{rule.citation}</span>}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-slate-500">None</span>
                      )}
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="5" className="px-3 py-6 text-center text-xs text-slate-500">
                      Audit the first pack to populate this session.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {notice && <p role="status" className="text-xs text-amber-300">{notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-700/50 bg-rose-950/40 p-3 text-xs text-rose-200">{error}</p>}
    </section>
  );
}
