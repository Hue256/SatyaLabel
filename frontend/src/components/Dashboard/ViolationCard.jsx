import React, { useState } from "react";
import { translate } from "../../i18n";

export default function ViolationCard({ violation, language = "en" }) {
  const [open, setOpen] = useState(false);
  const t = (message) => translate(language, message);
  const badgeClass =
    violation.severity === "RED" ? "bg-rose-500 text-white" : "bg-amber-400 text-slate-950";

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[72px] flex items-center gap-3 p-3.5 text-left hover:bg-slate-800/40 transition"
      >
        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${badgeClass}`}>
          {violation.severity}
        </span>
        <div className="flex-1">
          <p className="text-sm font-extrabold text-slate-100">{violation.title}</p>
          <p className="text-[11px] text-slate-400 tracking-wide mt-0.5">{violation.code}</p>
        </div>
        <span className="text-2xl text-emerald-400 w-7 text-center">{open ? "−" : "+"}</span>
      </button>

      {open && (
        <div className="border-t border-slate-800 p-4 space-y-2.5">
          <p className="text-[10px] font-black tracking-widest text-emerald-400 uppercase">
            {t("STATUTORY REFERENCE")}
          </p>
          <p className="text-xs font-extrabold text-slate-200">{violation.citation}</p>
          <p className="text-sm text-slate-400 leading-relaxed">{violation.explanation}</p>
          <div className="rounded-xl bg-slate-800/80 p-3 mt-1">
            <p className="text-[10px] font-black tracking-widest text-slate-300 uppercase">
              {t("NEXT STEP")}
            </p>
            <p className="text-xs text-slate-200 mt-1">{violation.remediation}</p>
          </div>
        </div>
      )}
    </div>
  );
}