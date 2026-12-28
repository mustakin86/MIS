const DEPLOYED_URL =
  import.meta.env.VITE_CUTTING_SCRIPT_URL ||
  import.meta.env.VITE_APPS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbznOi5cubEy7M03StF_Bb8Fv5Uhzwo-34OrCX5IB2eaRq8cQA8G-iU5u3FU4v-7QWfH/exec';

const REQUEST_TIMEOUT_MS = 25000;

function isOkResponse(result) {
  return Boolean(
    result &&
      (result.ok === true || result.success === true || result.status === 'success')
  );
}

async function parseJsonSafe(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON (${response.status}): ${text.slice(0, 200)}`);
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs / 1000}s.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function buildUrl(params = {}) {
  if (!DEPLOYED_URL) throw new Error('VITE_CUTTING_SCRIPT_URL is not configured.');
  const url = new URL(DEPLOYED_URL);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  return url.toString();
}

async function getJson(url, fallbackError) {
  const res = await fetchWithTimeout(url, { method: 'GET', redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
  const data = await parseJsonSafe(res);
  if (!isOkResponse(data)) throw new Error(data?.error || data?.message || fallbackError);
  return data;
}

async function postJson(action, payload = {}, fallbackError) {
  if (!DEPLOYED_URL) throw new Error('VITE_CUTTING_SCRIPT_URL is not configured.');
  const res = await fetchWithTimeout(DEPLOYED_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, payload }),
    redirect: 'follow'
  });
  if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
  const data = await parseJsonSafe(res);
  if (!isOkResponse(data)) throw new Error(data?.error || data?.message || fallbackError);
  return data;
}

export const dbAPI = {
  async listDailyCutting() {
    const data = await getJson(
      buildUrl({ action: 'listDailyCutting' }),
      'Failed to fetch daily cutting reports'
    );
    return Array.isArray(data.reports) ? data.reports : data.data || [];
  },

  async saveDailyCutting(payload = {}) {
    return postJson('saveDailyCutting', payload, 'Failed to save daily cutting report');
  }
};