import React, { useEffect, useState } from "react";
import { clearAuthToken, login } from "../api/auth";
import { translate } from "../i18n";

<<<<<<< HEAD
export default function LoginModal({ user, onAuthenticated, onLogout, language = "en" }) {
=======
export default function LoginModal({ user, openRequest = 0, onAuthenticated, onLogout }) {
>>>>>>> 59fc0af (chore: finalize Phase-2 SatyaLabel submission (R1-R5, NFR))
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const t = (message) => translate(language, message);
  const roleBadgeStyles = {
    consumer: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    inspector: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    admin: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  };

  useEffect(() => {
    if (openRequest > 0) setOpen(true);
  }, [openRequest]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await login(username.trim(), password);
      setPassword("");
      setOpen(false);
      onAuthenticated({ username: session.username, role: session.role });
    } catch (loginError) {
      setError(t(loginError.message || "Sign-in failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    clearAuthToken();
    setPassword("");
    setUsername("");
    setOpen(false);
    onLogout();
  };

  return (
    <>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setError("");
            setOpen(true);
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 text-xs font-bold text-slate-200 hover:border-emerald-500/60"
        >
          {user ? (
            <>
              <span>{user.username}</span>
              <span className={`rounded-full border px-2 py-0.5 text-[9px] uppercase ${roleBadgeStyles[user.role] || roleBadgeStyles.consumer}`}>
                {user.role}
              </span>
              <span className="text-slate-400">{t("Switch role")}</span>
            </>
          ) : t("Login")}
        </button>
        {user && (
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-11 rounded-full border border-slate-700 px-3 text-xs font-bold text-slate-300 hover:border-rose-500/50 hover:text-rose-300"
          >
            {t("Logout")}
          </button>
        )}
      </div>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-title"
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="login-title" className="text-lg font-extrabold text-slate-100">
                  {t(user ? "Switch role" : "Sign in")}
                </h2>
                {user && (
                  <p className="mt-1 text-xs text-slate-400">
                    Signed in as {user.username} ({user.role})
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={t("Close sign-in dialog")}
                onClick={() => setOpen(false)}
                className="min-h-11 min-w-11 rounded-full px-2 py-1 text-slate-400 hover:bg-slate-800"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <label className="block text-xs font-bold text-slate-300">
                {t("Username")}
                <input
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={32}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block text-xs font-bold text-slate-300">
                {t("Password")}
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={8}
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-500"
                />
              </label>
              {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {t(busy ? "Signing in..." : "Sign in / switch role")}
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
