const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8000";

export function resolveAssetUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${BACKEND_URL}${path}`;
}

export async function auditByBarcode(barcode) {
  const code = (barcode || "").trim();
  if (!code) throw new Error("Please enter a valid EAN-13 barcode.");
  const response = await fetch(`${BACKEND_URL}/api/audit/barcode`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ barcode: code }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The barcode audit could not be completed.");
  }
  return payload;
}

export async function auditLabel(frontImage, backImage) {
  if (!frontImage) throw new Error("A front label image is required.");
  const form = new FormData();
  form.append("front_image", frontImage.file, frontImage.name);
  if (backImage) {
    form.append("back_image", backImage.file, backImage.name);
  }
  const response = await fetch(`${BACKEND_URL}/api/audit`, {
    method: "POST",
    body: form,
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The audit could not be completed.");
  }
  return payload;
}

export async function sendChatMessage({ question, language, auditContext }) {
  const response = await fetch(`${BACKEND_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      language,
      audit_context: auditContext,
    }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The compliance assistant could not answer.");
  }
  return payload;
}

export async function startAuditSession({ storeName, district }) {
  const response = await fetch(`${BACKEND_URL}/api/audit/session/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ store_name: storeName, district }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The store audit session could not be started.");
  }
  return payload;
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
  const response = await fetch(
    `${BACKEND_URL}/api/audit/session/${encodeURIComponent(sessionId)}/item`,
    { method: "POST", body: form },
  );
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The pack could not be audited.");
  }
  return payload;
}

export async function getAuditSession(sessionId) {
  const response = await fetch(
    `${BACKEND_URL}/api/audit/session/${encodeURIComponent(sessionId)}`,
  );
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The session summary could not be loaded.");
  }
  return payload;
}

export async function getAuditSessionPdf(sessionId) {
  const response = await fetch(
    `${BACKEND_URL}/api/audit/session/${encodeURIComponent(sessionId)}/pdf`,
  );
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.detail || "The session PDF could not be generated.");
  }
  return payload;
}