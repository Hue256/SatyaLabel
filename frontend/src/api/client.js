const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8000";

export function backendFetch(path, options = {}) {
  let token = null;
  try {
    token = localStorage.getItem("satyalabel_access_token");
  } catch {
    token = null;
  }
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${BACKEND_URL}${path}`, { ...options, headers }).then((response) => {
    if (response.status === 401) {
      try {
        localStorage.removeItem("satyalabel_access_token");
      } catch {
        // Storage can be unavailable in private browsing; the API error is still surfaced.
      }
    }
    if ([401, 403, 429].includes(response.status) && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("satyalabel:api-notice", { detail: { status: response.status } }));
    }
    return response;
  });
}

async function errorMessage(response, fallback) {
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  if (response.status === 403) return "This action requires a higher access role.";
  if (response.status === 429) return "You’re making requests too quickly. Please wait a moment and try again.";
  if (response.status === 401) return "Please sign in to use this feature.";
  return payload.detail || fallback;
}

export function resolveAssetUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${BACKEND_URL}${path}`;
}

export async function auditByBarcode(barcode) {
  const code = (barcode || "").trim();
  if (!code) throw new Error("Please enter a valid EAN-13 barcode.");
  const response = await backendFetch("/api/audit/barcode", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ barcode: code }),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, "The barcode audit could not be completed."));
  }
  return response.json();
}

export async function auditLabel(frontImage, backImage) {
  if (!frontImage) throw new Error("A front label image is required.");
  const form = new FormData();
  form.append("front_image", frontImage.file, frontImage.name);
  if (backImage) {
    form.append("back_image", backImage.file, backImage.name);
  }
  const response = await backendFetch("/api/audit", {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, "The audit could not be completed."));
  }
  return response.json();
}

export async function sendChatMessage({ question, language, auditContext }) {
  const response = await backendFetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      language,
      audit_context: auditContext,
    }),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, "The compliance assistant could not answer."));
  }
  return response.json();
}

export async function startAuditSession({ storeName, district }) {
  const response = await backendFetch("/api/audit/session/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ store_name: storeName, district }),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, "The store audit session could not be started."));
  }
  return response.json();
}

export async function auditSessionItem(sessionId, frontImage, backImage, barcode) {
  if (!frontImage) throw new Error("A front label image is required.");
  const form = new FormData();
  form.append("front_image", frontImage.file, frontImage.name);
  if (backImage) {
    form.append("back_image", backImage.file, backImage.name);
  }
  if (barcode?.trim()) {
    form.append("barcode", barcode.trim());
  }
  const response = await backendFetch(
    `/api/audit/session/${encodeURIComponent(sessionId)}/item`,
    { method: "POST", body: form },
  );
  if (!response.ok) {
    throw new Error(await errorMessage(response, "The pack could not be audited."));
  }
  return response.json();
}

export async function getAuditSession(sessionId) {
  const response = await backendFetch(
    `/api/audit/session/${encodeURIComponent(sessionId)}`,
  );
  if (!response.ok) {
    throw new Error(await errorMessage(response, "The session summary could not be loaded."));
  }
  return response.json();
}

export async function getAuditSessionPdf(sessionId) {
  const response = await backendFetch(
    `/api/audit/session/${encodeURIComponent(sessionId)}/pdf`,
  );
  if (!response.ok) {
    throw new Error(await errorMessage(response, "The session PDF could not be generated."));
  }
  return response.json();
}

export async function logCsvExport(auditId) {
  const response = await backendFetch("/api/audit/export/csv", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audit_id: auditId }),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, "Could not log the CSV export."));
  }
  return response.json();
}

export async function downloadDashboardExport(format) {
  if (!["csv", "pdf"].includes(format)) {
    throw new Error("Unsupported dashboard export format.");
  }
  const response = await backendFetch(`/api/dashboard/export/${format}`);
  if (!response.ok) {
    throw new Error(await errorMessage(response, "Could not download the dashboard export."));
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `satyalabel-audit-summary.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}