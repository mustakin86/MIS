// src/services/auth/user_api.js
const DEPLOYED_URL =
  import.meta.env.VITE_USERS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwtEzqbGRzeozDY93fm0dM2FYc2Or6HADYoomSIAf_lm5jCvqyhoJSk0R9-kVIhLzOUOg/exec';

async function fetchGAS(options = {}) {
  try {
    const response = await fetch(options.url || DEPLOYED_URL, {
      redirect: 'follow',
      ...options
    });
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

    const result = await response.json();
    const ok = result.success === true || result.status === 'success';
    if (!ok) {
      throw new Error(result.message || 'Request failed');
    }
    return result;
  } catch (err) {
    console.error('GAS API error:', err);
    throw new Error(err.message || 'Failed to communicate with Apps Script');
  }
}

export const authAPI = {
  async login(identifier, password) {
    return fetchGAS({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'login',
        identifier,
        email: identifier, // satisfies older Code.gs checking payload.email
        password
      })
    });
  },

  async register(payload) {
    return fetchGAS({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'register', ...payload })
    });
  },

  async logout(token) {
    return fetchGAS({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'logout', token })
    });
  },

  async getPermissions(userId, email) {
    const params = new URLSearchParams({ action: 'getPermissions' });
    if (userId) params.set('user_id', userId);
    if (email) params.set('email', email);
    return fetchGAS({ url: `${DEPLOYED_URL}?${params.toString()}`, method: 'GET' });
  },

  async checkSession(token) {
    const url = `${DEPLOYED_URL}?action=session&token=${encodeURIComponent(token)}`;
    return fetchGAS({ url, method: 'GET' });
  }
};

export const dbAPI = {
  async readRecords(sheetName = 'Users') {
    if (typeof google !== 'undefined' && google.script?.run) {
      return new Promise((resolve, reject) => {
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).index(sheetName);
      });
    }
    const url = `${DEPLOYED_URL}?action=users.index&sheetName=${encodeURIComponent(sheetName)}`;
    const res = await fetchGAS({ url, method: 'GET' });
    return res.data;
  },

  async createRecord(sheetName = 'Users', userData = {}) {
    if (typeof google !== 'undefined' && google.script?.run) {
      return new Promise((resolve, reject) => {
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).store(sheetName, userData);
      });
    }
    const res = await fetchGAS({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'users.store', sheetName, user: userData })
    });
    return res.data;
  },

  async updateRecord(sheetName = 'Users', recordId, recordData = {}) {
    const payload = { ID: recordId, ...recordData };
    if (typeof google !== 'undefined' && google.script?.run) {
      return new Promise((resolve, reject) => {
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).update(sheetName, payload);
      });
    }
    const res = await fetchGAS({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'users.update', sheetName, user: payload })
    });
    return res.data;
  },

  async deleteRecord(sheetName = 'Users', recordId) {
    if (typeof google !== 'undefined' && google.script?.run) {
      return new Promise((resolve, reject) => {
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).destroy(sheetName, { ID: recordId });
      });
    }
    const res = await fetchGAS({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'users.delete', sheetName, ID: recordId })
    });
    return res.data;
  }
};