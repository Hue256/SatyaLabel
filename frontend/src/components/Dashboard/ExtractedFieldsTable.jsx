import React from "react";

export default function ExtractedFieldsTable({ fields }) {
  const expDisplay = fields.exp_date
    ? fields.exp_date
    : fields.best_before_days
    ? `Best Before ${fields.best_before_days} days from Mfg`
    : "—";

  const rows = [
    ["Product", fields.product_name],
    ["MRP", fields.mrp == null ? null : `₹${Number(fields.mrp).toFixed(2)}`],
    ["Net quantity", fields.net_qty_value == null ? null : `${fields.net_qty_value} ${fields.net_qty_unit ?? ""}`],
    ["Unit price", fields.printed_unit_price == null ? null : `₹${Number(fields.printed_unit_price).toFixed(2)}`],
    ["Mfg / Exp", `${fields.mfg_date ?? "—"} / ${expDisplay}`],
    ["Batch No.", fields.batch_no],
    ["FSSAI licence", fields.fssai_no],
    ["Customer care", fields.customer_care],
  ];

  const pct = Math.round((fields.confidence ?? 0) * 100);

  return (
    <div className="space-y-2.5">
      <div>
        <h2 className="text-xl font-extrabold">What we read</h2>
        <p className="text-sm text-slate-400 mt-0.5">Extracted values from the supplied label images.</p>
      </div>
      {pct > 0 && pct < 60 && (
        <div className="rounded-xl bg-amber-950/60 border border-amber-600/50 px-3.5 py-2.5 text-xs text-amber-200">
          Low visual clarity ({pct}%). Glare or curved packaging detected—consider retaking in even lighting.
        </div>
      )}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden divide-y divide-slate-800">
        {rows.map(([label, value]) => (
          <div key={label} className="min-h-[48px] flex items-center justify-between gap-4 px-4 py-2.5">
            <span className="text-xs text-slate-400 shrink-0">{label}</span>
            <span className={`text-sm font-extrabold text-right ${value ? "text-slate-100" : "text-slate-500"}`}>
              {value ?? "Not readable"}
            </span>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400 text-right">Model confidence: {pct}%</p>
    </div>
  );
}