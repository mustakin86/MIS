const CUTTING_URL =
  import.meta.env.VITE_CUTTING_SCRIPT_URL ||
  import.meta.env.VITE_APPS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwvjyH7IUiDVFfYFQkKiLLypdokyQfRnr9P8ixd3tN697AvspZrItWAaih27yajXdYu/exec';

const REQUEST_TIMEOUT_MS = 25000;

function isOk(result) {
  return Boolean(result && (result.ok === true || result.success === true || result.status === 'success'));
}


async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, redirect: 'follow', signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    const text = await res.text();
    const data = JSON.parse(text);
    if (!isOk(data)) throw new Error(data?.error || data?.message || 'Apps Script error');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export const dbAPI = {
  isConfigured() {
    return Boolean(CUTTING_URL && !CUTTING_URL.includes('YOUR_CUTTING_APPS_SCRIPT_EXEC_URL'));
  },

  async listDailyCutting() {
    if (!this.isConfigured()) throw new Error('Cutting Apps Script URL is not configured.');
    const url = new URL(CUTTING_URL);
    url.searchParams.set('action', 'listDailyCutting');
    const data = await fetchJson(url.toString(), { method: 'GET' });
    return Array.isArray(data.reports) ? data.reports : data.data || [];
  },

  async saveDailyCutting(payload) {
    if (!this.isConfigured()) throw new Error('Cutting Apps Script URL is not configured.');
    return fetchJson(CUTTING_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'saveDailyCutting', payload })
    });
  }
};