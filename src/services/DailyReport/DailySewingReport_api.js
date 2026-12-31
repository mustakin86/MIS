const SEWING_URL = String(
  import.meta.env.VITE_SEWING_SCRIPT_URL ||
  import.meta.env.VITE_INPUT_SCRIPT_URL ||
  import.meta.env.VITE_APPS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwamr2bgTdpzZWliUz6AuG2Kdj2YLDf9j58z-t5RM7WfoUuHkYjz7ctRCmuzzPkDJlN/exec'
).trim();

const REQUEST_TIMEOUT_MS = 25000;

function isOk(result) {
  return Boolean(
    result && (result.ok === true || result.success === true || result.status === 'success')
  );
}

function isConfigured() {
  return Boolean(SEWING_URL && !SEWING_URL.includes('YOUR_SEWING_APPS_SCRIPT_EXEC_URL'));
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      redirect: 'follow',
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Apps Script returned non-JSON response (check deployment access/auth).');
    }

    if (!isOk(data)) {
      throw new Error(data?.error || data?.message || 'Apps Script error');
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Apps Script request timed out after ${REQUEST_TIMEOUT_MS / 1000}s.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function listDailySewing(date = '') {
  if (!isConfigured()) {
    throw new Error('Sewing Apps Script URL is not configured.');
  }
  const url = new URL(SEWING_URL);
  url.searchParams.set('action', 'listDailySewing');
  if (date) url.searchParams.set('date', date);
  const data = await fetchJson(url.toString(), { method: 'GET' });
  return Array.isArray(data.reports) ? data.reports : data.data || [];
}

async function listDailyInput() {
  if (!isConfigured()) {
    throw new Error('Sewing Apps Script URL is not configured.');
  }
  const url = new URL(SEWING_URL);
  url.searchParams.set('action', 'listDailyInput');
  const data = await fetchJson(url.toString(), { method: 'GET' });
  return Array.isArray(data.reports) ? data.reports : data.data || [];
}

async function saveDailySewing(payload) {
  if (!isConfigured()) {
    throw new Error('Sewing Apps Script URL is not configured.');
  }
  return fetchJson(SEWING_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'saveDailySewing', payload })
  });
}

async function updateDailySewing(payload) {
  if (!isConfigured()) {
    throw new Error('Sewing Apps Script URL is not configured.');
  }
  return fetchJson(SEWING_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'updateDailySewing', payload })
  });
}

export const dbAPI = {
  isConfigured,
  listDailySewing,
  listDailyInput,
  saveDailySewing,
  updateDailySewing
};