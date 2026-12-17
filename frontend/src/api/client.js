const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8000";

export function resolveAssetUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${BACKEND_URL}${path}`;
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