import { backendFetch } from "./client";

const TOKEN_KEY = "satyalabel_access_token";

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveAuthToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    throw new Error("Sign-in succeeded, but this browser cannot store the session.");
  }
}

export function clearAuthToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    return;
  }
}

export async function login(username, password) {
  const response = await fetch(`${import.meta.env.VITE_BACKEND_URL || "http://localhost:8000"}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const payload = await response.json();
  if (!response.ok) {
    if (response.status === 429) {
      throw new Error("Too many sign-in attempts. Please wait and try again.");
    }
    throw new Error(payload.detail || "Sign-in failed.");
  }
  saveAuthToken(payload.access_token);
  return payload;
}

export async function getCurrentUser() {
  const response = await backendFetch("/api/auth/me");
  if (!response.ok) {
    throw new Error(await responseError(response));
  }
  return response.json();
}

export async function getAdminAuditLogs(filters = {}) {
  const query = new URLSearchParams();
  if (filters.role) query.set("role", filters.role);
  if (filters.action) query.set("action", filters.action);
  query.set("limit", "100");
  const response = await backendFetch(`/api/admin/audit-logs?${query.toString()}`);
  if (!response.ok) {
    throw new Error(await responseError(response));
  }
  return response.json();
}

export async function responseError(response) {
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  if (response.status === 403) {
    return "This action requires a higher access role.";
  }
  if (response.status === 429) {
    return "You’re making requests too quickly. Please wait a moment and try again.";
  }
  if (response.status === 401) {
    try {
      clearAuthToken();
    } catch {
      // The next authenticated request will still be rejected by the server.
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("satyalabel:api-notice", { detail: { status: 401 } }));
    }
    return "Your session expired. Please sign in again.";
  }
  return payload.detail || "The request could not be completed.";
}
