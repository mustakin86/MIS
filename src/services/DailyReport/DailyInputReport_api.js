const INPUT_URL =
  import.meta.env.VITE_INPUT_SCRIPT_URL ||
  import.meta.env.VITE_APPS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbyqpiNB2ete5Eh17rlSS23YlVF0uPlASRQ7N1z2AyBWEktN3FZFoftRVeigTBIwhA/exec';

const REQUEST_TIMEOUT_MS = 25000;

function isOk(result) {
  return Boolean(
    result && (result.ok === true || result.success === true || result.status === 'success')
  );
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
      throw new Error('Invalid JSON response from Apps Script.');
    }

    if (!isOk(data)) {
      throw new Error(data?.error || data?.message || 'Apps Script error');
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const dbAPI = {
  isConfigured() {
    return Boolean(
      INPUT_URL &&
        !INPUT_URL.includes('YOUR_') &&
        /^https?:\/\//i.test(INPUT_URL)
    );
  },

  async listDailyInput() {
    if (!this.isConfigured()) {
      throw new Error('Input Apps Script URL is not configured.');
    }
    const url = new URL(INPUT_URL);
    url.searchParams.set('action', 'listDailyInput');
    const data = await fetchJson(url.toString(), { method: 'GET' });
    return Array.isArray(data.reports) ? data.reports : data.data || [];
  },

  async saveDailyInputReport(payload) {
    if (!this.isConfigured()) {
      throw new Error('Input Apps Script URL is not configured.');
    }
    return fetchJson(INPUT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'saveDailyInputReport', payload })
    });
  },

  // Alias for Vue component compatibility (saveReport checks saveDailyInput first)
  async saveDailyInput(payload) {
    return this.saveDailyInputReport(payload);
  },

  // Optional alias if any caller uses save()
  async save(payload) {
    return this.saveDailyInputReport(payload);
  }
};