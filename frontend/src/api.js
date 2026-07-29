// Base URL for the backend. In dev this is empty, so requests go to
// same-origin '/api/...' and Vite's proxy (see vite.config.js) forwards
// them to the local FastAPI server. In production, set VITE_API_URL to
// your deployed backend's URL (see .env.example).
const API_BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options) {
  const res = await fetch(API_BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text || `Request to ${path} failed (${res.status})`);
  }
  return res.json();
}

export function getMeta() {
  return request('/api/meta');
}

export function postForecast(days) {
  return request('/api/forecast', { method: 'POST', body: JSON.stringify({ days }) });
}

export function postAllocate(trucks, orders) {
  return request('/api/allocate', { method: 'POST', body: JSON.stringify({ trucks, orders }) });
}

export function postScenario(percent_increase, total_trucks, average_capacity_kg) {
  return request('/api/scenario', {
    method: 'POST',
    body: JSON.stringify({ percent_increase, total_trucks, average_capacity_kg }),
  });
}
