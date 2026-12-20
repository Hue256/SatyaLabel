import React, { useEffect, useState } from "react";
import { getAdminAuditLogs } from "../api/auth";
import { translate } from "../i18n";

export default function AuditLogPanel({ user, language = "en" }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [roleFilter, setRoleFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const t = (message) => translate(language, message);

  useEffect(() => {
    if (!open || user?.role !== "admin") return undefined;
    let active = true;
    setLoading(true);
    setError("");
    getAdminAuditLogs({ role: roleFilter, action: actionFilter })
      .then((result) => {
        if (active) setRows(result.audit_logs || []);
      })
      .catch((requestError) => {
        if (active) setError(t(requestError.message || "Could not load audit activity."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, user?.role, roleFilter, actionFilter, refreshKey, language]);

  if (user?.role !== "admin") return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/20"
      >
        {t("Admin audit log")}
      </button>
      {open && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/80 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-log-title"
            className="max-h-[85vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
              <div className="min-w-0">
                <h2 id="audit-log-title" className="font-extrabold text-slate-100">{t("Admin audit log")}</h2>
                <p className="text-xs text-slate-400">{t("Latest 100 security and export actions")}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setRefreshKey((current) => current + 1)}
                  className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-emerald-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  {t(loading ? "Refreshing…" : "Refresh")}
                </button>
                <button
                  type="button"
                  aria-label={t("Close audit log")}
                  onClick={() => setOpen(false)}
                  className="min-h-11 min-w-11 rounded-full px-2 py-1 text-slate-400 hover:bg-slate-800"
                >
                  ×
                </button>
              </div>
            </header>
            <div className="flex flex-wrap gap-2 border-b border-slate-800 p-3">
              <label className="text-[10px] font-bold uppercase text-slate-500">
                {t("Role")}
                <select
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value)}
                  className="ml-2 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs normal-case text-slate-200"
                >
                  <option value="">{t("All roles")}</option>
                  <option value="consumer">{t("Consumer")}</option>
                  <option value="inspector">{t("Inspector")}</option>
                  <option value="admin">{t("Admin")}</option>
                </select>
              </label>
              <label className="text-[10px] font-bold uppercase text-slate-500">
                {t("Action")}
                <select
                  value={actionFilter}
                  onChange={(event) => setActionFilter(event.target.value)}
                  className="ml-2 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs normal-case text-slate-200"
                >
                  <option value="">{t("All actions")}</option>
                  {["login", "audit_created", "session_started", "pdf_exported", "csv_exported"].map((action) => (
                    <option key={action} value={action}>{action}</option>
                  ))}
                </select>
              </label>
            </div>
            {loading ? (
              <p className="p-5 text-sm text-slate-300" role="status">{t("Loading audit activity...")}</p>
            ) : error ? (
              <p role="alert" className="p-5 text-sm text-rose-300">{t(error)}</p>
            ) : (
              <div
                role="region"
                aria-label={t("Admin audit log")}
                tabIndex={0}
                className="max-h-[65vh] overflow-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
              >
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 text-slate-300">
                    <tr>
                      {["Time (UTC)", "User", "Role", "Action", "Details"].map((heading) => (
                        <th key={heading} className="border-b border-slate-800 px-3 py-2.5 font-bold">{t(heading)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id} className="border-b border-slate-800/70 text-slate-300">
                        <td className="whitespace-nowrap px-3 py-2">{row.created_at}</td>
                        <td className="px-3 py-2">{row.username}</td>
                        <td className="px-3 py-2 uppercase">{row.role}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold">{row.action}</td>
                        <td className="max-w-sm break-all px-3 py-2 font-mono text-[10px]">{row.details}</td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr><td colSpan="5" className="px-3 py-6 text-center text-slate-500">{t("No recorded activity yet.")}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
