import React, { useState } from "react";
import CameraCapture from "./components/Capture/CameraCapture";
import Scorecard from "./components/Dashboard/Scorecard";
import ExtractedFieldsTable from "./components/Dashboard/ExtractedFieldsTable";
import ViolationCard from "./components/Dashboard/ViolationCard";
import { auditLabel } from "./api/client";

export default function App() {
  const [audit, setAudit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleAudit = async (front, back) => {
    setBusy(true);
    setError("");
    try {
      setAudit(await auditLabel(front, back));
    } catch (requestError) {
      setError(requestError.message || "Something went wrong while auditing the label.");
    } finally {
      setBusy(false);
    }
  };

  if (busy) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-8 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mb-5">
          <div className="w-8 h-8 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin" />
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight">Reading your label</h2>
        <p className="text-slate-400 text-sm mt-2 max-w-sm">
          Compressing, preprocessing glare, and verifying Legal Metrology &amp; FSSAI rules...
        </p>
      </div>
    );
  }

  if (audit) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold tracking-widest text-emerald-400 uppercase">
                SATYALABEL / RESULT
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Audit report</h1>
            </div>
            <button
              type="button"
              onClick={() => setAudit(null)}
              className="px-4 py-2.5 rounded-full border border-slate-700 text-emerald-400 text-xs font-extrabold hover:bg-slate-900 transition"
            >
              New audit
            </button>
          </div>

          <Scorecard audit={audit} />
          <ExtractedFieldsTable fields={audit.extracted_fields} />

          <div className="pt-2">
            <h2 className="text-xl font-extrabold">Compliance findings</h2>
            <p className="text-sm text-slate-400 mt-1">
              Every flag is tied to a deterministic check and statutory reference.
            </p>
          </div>

          {audit.violations?.length ? (
            <div className="space-y-3">
              {audit.violations.map((item) => (
                <ViolationCard key={item.code} violation={item} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-emerald-950/50 border border-emerald-700/40 p-5">
              <p className="font-extrabold text-emerald-300 text-base">No violations detected</p>
              <p className="text-sm text-emerald-200/80 mt-1">
                The supplied label passed all deterministic Legal Metrology and FSSAI checks.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          <span className="text-xs font-extrabold tracking-widest text-emerald-400 uppercase">
            SATYALABEL
          </span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
          Know what&apos;s on your label.
        </h1>
        <p className="text-slate-400 text-base max-w-lg">
          A fast, evidence-led compliance check for packaged commodities sold in India.
        </p>

        {error && (
          <div className="rounded-2xl bg-rose-950/70 border border-rose-700/60 p-4 text-rose-200">
            <p className="font-extrabold text-sm">Audit couldn&apos;t run</p>
            <p className="text-xs mt-1">{error}</p>
          </div>
        )}

        <CameraCapture onAudit={handleAudit} busy={busy} />

        <p className="text-xs text-slate-500 text-center px-3 pt-2">
          AI reads the visible label. Always confirm the result against the original package before filing a grievance.
        </p>
      </div>
    </div>
  );
}
