// ============================================================
// src/services/api.js
// ============================================================
// All HTTP calls to the backend in one place.
// Every function throws on non-2xx so callers can catch cleanly.
// ============================================================

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function getToken() {
  return localStorage.getItem('kd_token');
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// ── Auth ────────────────────────────────────────────────────
export const auth = {
  register: (username, email, password) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    }),

  login: (username, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
};

// ── Sessions ─────────────────────────────────────────────────
export const sessions = {
  start: (deviceType = 'desktop') =>
    request('/api/session/start', {
      method: 'POST',
      body: JSON.stringify({ device_type: deviceType }),
    }),

  end: (sessionId) =>
    request('/api/session/end', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }),
};

// ── Feed ─────────────────────────────────────────────────────
export const feed = {
  get: (sessionId) => request(`/api/feed?session_id=${sessionId}`),
};

// ── Interactions ─────────────────────────────────────────────
export const interactions = {
  signal: (payload) =>
    request('/api/interact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

// ── Poems ────────────────────────────────────────────────────
export const poems = {
  list: (rasa, limit = 20) =>
    request(`/api/poems${rasa ? `?rasa=${rasa}&limit=${limit}` : `?limit=${limit}`}`),
};

// ── Profile ──────────────────────────────────────────────────
export const profile = {
  get: () => request('/api/profile'),
};
