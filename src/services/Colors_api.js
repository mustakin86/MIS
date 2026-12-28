// src/services/Colors_api.js

const DEPLOYED_URL =
  import.meta.env.VITE_COLORS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbxaZiokq--WO6f_mpb-1c50AhjbKsPaWgRH3MH8gblASwpogyu-ZBjGkAYCmS3LZOUhpw/exec';

async function parseJsonResponse(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON response (${response.status}): ${text.slice(0, 200)}`);
  }
}

async function postAction(body, fallbackError) {
  if (!DEPLOYED_URL) {
    throw new Error('Colors Apps Script URL is not configured.');
  }

  const response = await fetch(DEPLOYED_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`HTTP Error: ${response.status}`);
  }

  const result = await parseJsonResponse(response);
  const isFailure =
    result.ok === false ||
    result.success === false ||
    (result.status && result.status !== 'success');

  if (isFailure) {
    throw new Error(result.error || result.message || fallbackError);
  }

  return result.data ?? result;
}

export const dbAPI = {
  async readRecords(sheetName = 'Colors') {
    try {
      const url = `${DEPLOYED_URL}?action=index&sheetName=${encodeURIComponent(sheetName)}`;
      const response = await fetch(url, { method: 'GET', redirect: 'follow' });

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const result = await parseJsonResponse(response);
      if (result.ok === false || result.success === false) {
        throw new Error(result.error || result.message || 'Server returned unsuccessful response');
      }

      return Array.isArray(result.data) ? result.data : [];
    } catch (err) {
      console.error('[Colors_api.readRecords]', err);
      throw new Error(err?.message || 'Failed to fetch data from backend');
    }
  },

  async list(sheetName = 'Colors') {
    return this.readRecords(sheetName);
  },

  async createRecord(sheetName = 'Colors', data = {}) {
    try {
      const raw =
        data && typeof data === 'object' && data.payload && typeof data.payload === 'object'
          ? data.payload
          : data;

      const ColorName = String(raw?.ColorName ?? '').trim();
      if (!ColorName) {
        console.error('[Colors_api.createRecord] Missing ColorName in:', { sheetName, data });
        throw new Error('ColorName is required.');
      }

      return await postAction(
        { action: 'create', sheetName, payload: { ...raw, ColorName } },
        'Failed to create record'
      );
    } catch (err) {
      console.error('[Colors_api.createRecord]', err);
      throw new Error(err?.message || 'Failed to communicate with Apps Script');
    }
  },

  async updateRecord(sheetName = 'Colors', rowIndex, recordData = {}) {
    try {
      const payload = {
        ...recordData,
        rowIndex: recordData.rowIndex ?? rowIndex,
      };
      return await postAction(
        { action: 'update', sheetName, payload },
        'Failed to update record'
      );
    } catch (err) {
      console.error('[Colors_api.updateRecord]', err);
      throw new Error(err?.message || 'Failed to communicate with Apps Script');
    }
  },

  async deleteRecord(sheetName = 'Colors', rowIndexOrObj) {
    try {
      const payload =
        typeof rowIndexOrObj === 'object' && rowIndexOrObj !== null
          ? rowIndexOrObj
          : { rowIndex: rowIndexOrObj };

      return await postAction(
        { action: 'delete', sheetName, payload },
        'Failed to delete record'
      );
    } catch (err) {
      console.error('[Colors_api.deleteRecord]', err);
      throw new Error(err?.message || 'Failed to communicate with Apps Script');
    }
  },
};