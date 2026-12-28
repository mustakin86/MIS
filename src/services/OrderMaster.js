// src/services/OrderMaster.js

const DEPLOYED_URL =
  import.meta.env.VITE_ORDER_MASTER_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbxKi24iIQyi92ffSDehbXOZO51XScADD_-RXyxYfik4SM5LGQCxmK8dRbNFAF5S5g6Xmw/exec';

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
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs / 1000}s.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url, fallbackError) {
  if (!DEPLOYED_URL) {
    throw new Error('OrderMaster Apps Script URL is not configured.');
  }

  const response = await fetchWithTimeout(url, {
    method: 'GET',
    redirect: 'follow'
  });

  if (!response.ok) {
    throw new Error(`HTTP Error: ${response.status}`);
  }

  const result = await parseJsonSafe(response);
  if (!isOkResponse(result)) {
    throw new Error(result?.error || result?.message || fallbackError);
  }

  return result;
}

async function postJson(action, payload = {}, fallbackError) {
  if (!DEPLOYED_URL) {
    throw new Error('OrderMaster Apps Script URL is not configured.');
  }

  const safePayload =
    payload && typeof payload === 'object' ? payload : {};

  const response = await fetchWithTimeout(DEPLOYED_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...safePayload, action }),
    redirect: 'follow'
  });

  if (!response.ok) {
    throw new Error(`HTTP Error: ${response.status}`);
  }

  const result = await parseJsonSafe(response);
  if (!isOkResponse(result)) {
    throw new Error(result?.error || result?.message || fallbackError || `Failed to execute ${action}`);
  }

  return result;
}

export const dbAPI = {
  async listPos() {
    const result = await getJson(
      `${DEPLOYED_URL}?action=listPos`,
      'Failed to fetch PO list'
    );
    return Array.isArray(result.orders) ? result.orders : result.data || [];
  },

  async readRecords(sheetName = 'Orders_Master') {
    if (sheetName === 'Orders_Master' || sheetName === 'Orders') {
      return this.listPos();
    }

    const result = await getJson(
      `${DEPLOYED_URL}?action=index&sheetName=${encodeURIComponent(sheetName)}`,
      'Failed to fetch data'
    );
    return Array.isArray(result.data) ? result.data : [];
  },

  async list(sheetName = 'Orders_Master') {
    return this.readRecords(sheetName);
  },

  async saveOrder(payload = {}) {
    return postJson('saveOrder', payload, 'Failed to save order');
  },

  async createOrderHeader(payload = {}) {
    return postJson('createOrderHeader', payload, 'Failed to create order header');
  },

  async updateShipmentStatus(payload = {}) {
    return postJson('updateShipmentStatus', payload, 'Failed to update shipment status');
  },

  async deleteOrder(payloadOrKey = {}) {
    const payload =
      typeof payloadOrKey === 'string'
        ? { key: payloadOrKey }
        : payloadOrKey;
    return postJson('deleteOrder', payload, 'Failed to delete order');
  }
};