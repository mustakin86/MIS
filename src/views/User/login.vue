<template>
  <div class="auth-shell">
    <div class="auth-layout">
      <!-- LEFT BRAND PANEL -->
      <aside class="brand-panel" aria-hidden="true">
        <div class="brand-top">
          <div class="brand-mark">
            <img :src="misLogo" alt="MIS logo" class="brand-logo" />
          </div>
          <div>
            <span class="brand-tag">MIS</span>
          </div>
        </div>

        <div class="brand-copy">
          <h2>Cut to dispatch,<br />in one view.</h2>
          <p>IE, OB &amp; SMV libraries, line monitoring, and daily reports.</p>
        </div>

        <ul class="brand-highlights">
          <li><span class="dot"></span><span>Sewing &amp; NPT tracking</span></li>
          <li><span class="dot"></span><span>Role-based sheet sync</span></li>
          <li><span class="dot"></span><span>Order &amp; capacity planning</span></li>
        </ul>
      </aside>

      <!-- RIGHT AUTH CARD -->
      <main class="auth-card">
        <div class="card-head">
          <div class="mobile-brand">
            <span class="brand-mark sm">
              <img :src="misLogo" alt="MIS logo" class="brand-logo" />
            </span>
            <span>MIS</span>
          </div>
          <h1>Sign in</h1>
          <p>User ID or work email. New accounts are created by an admin.</p>
        </div>

        <form class="auth-form" @submit.prevent="handleLogin" novalidate>
          <label class="field">
            <span>Email or User ID</span>
            <div class="input-wrap">
              <input
                v-model.trim="identifier"
                type="text"
                autocomplete="username"
                placeholder="U001 or name@company.com"
                required
              />
            </div>
          </label>

          <label class="field">
            <span>Password</span>
            <div class="input-wrap has-action">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="Enter password"
                required
              />
              <button
                type="button"
                class="ghost-toggle"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? 'Hide' : 'Show' }}
              </button>
            </div>
          </label>

          <label class="checkbox-row">
            <input v-model="rememberMe" type="checkbox" />
            <span>Remember device</span>
          </label>

          <div v-if="errorMessage" class="alert alert-error" role="alert">
            {{ errorMessage }}
          </div>
          <div v-if="successMessage" class="alert alert-success" role="status">
            {{ successMessage }}
          </div>

          <button type="submit" class="primary-btn" :disabled="loading">
            <span v-if="loading" class="spinner" aria-hidden="true"></span>
            <span>{{ loading ? 'Signing in...' : 'Sign In' }}</span>
          </button>
        </form>
      </main>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { isAuthenticated } from '@/router';
import { dbAPI as UserAPI } from '@/services/auth/user_api.js';
import misLogo from '@/assets/mis_logo.webp';

const AUTH_TOKEN_KEY = 'auth_token';
const AUTH_USER_KEY = 'auth_user';

const FALLBACK_SCRIPT_URL =
  import.meta.env.VITE_USERS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwtEzqbGRzeozDY93fm0dM2FYc2Or6HADYoomSIAf_lm5jCvqyhoJSk0R9-kVIhLzOUOg/exec';

const router = useRouter();
const route = useRoute();

const identifier = ref('');
const password = ref('');
const rememberMe = ref(true);
const showPassword = ref(false);

const loading = ref(false);
const errorMessage = ref('');
const successMessage = ref('');

function resolveEndpoint() {
  if (typeof UserAPI === 'string' && UserAPI.trim()) {
    return UserAPI.trim();
  }
  if (UserAPI && typeof UserAPI === 'object') {
    const candidate = UserAPI.url || UserAPI.endpoint || UserAPI.baseUrl;
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return FALLBACK_SCRIPT_URL;
}

function getStorage() {
  return rememberMe.value ? window.localStorage : window.sessionStorage;
}

function getRedirectTarget() {
  const raw = route.query?.redirect;
  if (typeof raw !== 'string' || !raw.trim()) {
    return '/dashboard';
  }
  const cleaned = raw.trim();
  if (!cleaned.startsWith('/') || cleaned.startsWith('//')) {
    return '/dashboard';
  }
  if (cleaned === '/Dashboard') return '/dashboard';
  if (cleaned.startsWith('/Dashboard/')) {
    return cleaned.replace(/^\/Dashboard/, '/dashboard');
  }
  return cleaned;
}

function persistAuthSession(payload, fallbackIdentifier) {
  const isBooleanTrue = payload === true;
  const data = payload && typeof payload === 'object' ? payload : {};

  const token =
    data.token ||
    data.accessToken ||
    data.access_token ||
    (isBooleanTrue || data.success === true || data.ok === true
      ? `session_${Date.now()}`
      : null);

  const rawUser = data.user || data.data?.user || null;
  const user =
    rawUser && typeof rawUser === 'object'
      ? {
          ...rawUser,
          id: rawUser.id || rawUser.user_id || fallbackIdentifier,
          email:
            rawUser.email ||
            (fallbackIdentifier.includes('@') ? fallbackIdentifier : undefined),
          username:
            rawUser.username ||
            (!fallbackIdentifier.includes('@') ? fallbackIdentifier : undefined)
        }
      : token
        ? {
            id: fallbackIdentifier,
            email: fallbackIdentifier.includes('@')
              ? fallbackIdentifier
              : undefined,
            username: !fallbackIdentifier.includes('@')
              ? fallbackIdentifier
              : undefined
          }
        : null;

  const hasIdentity = Boolean(
    user && (user.id || user.user_id || user.email || user.username || user.name)
  );

  if (!token || !hasIdentity) {
    return false;
  }

  const storage = getStorage();
  const otherStorage =
    storage === window.localStorage ? window.sessionStorage : window.localStorage;

  storage.setItem(AUTH_TOKEN_KEY, String(token));
  storage.setItem(AUTH_USER_KEY, JSON.stringify(user));

  if (storage !== window.localStorage) {
    window.localStorage.setItem(AUTH_TOKEN_KEY, String(token));
    window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  }
  otherStorage.removeItem(AUTH_TOKEN_KEY);

  return true;
}

async function postToAppsScript(bodyObj) {
  const endpoint = resolveEndpoint();
  if (!endpoint) {
    throw new Error('Auth API endpoint is not configured.');
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify(bodyObj)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const text = (await response.text()).trim();
  if (text === 'true') return true;
  if (text === 'false') return false;

  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Server returned non-JSON response.');
  }
}

async function handleLogin() {
  errorMessage.value = '';
  successMessage.value = '';

  if (!identifier.value || !password.value) {
    errorMessage.value = 'Please enter both Email/User ID and Password.';
    return;
  }

  loading.value = true;
  try {
    const payload = await postToAppsScript({
      action: 'login',
      identifier: identifier.value,
      email: identifier.value,
      password: password.value,
      rememberMe: rememberMe.value
    });

    if (payload === false || payload?.success === false || payload?.ok === false) {
      errorMessage.value = payload?.message || 'Invalid Email / User ID or password.';
      return;
    }

    const saved = persistAuthSession(payload, identifier.value);
    if (!saved) {
      errorMessage.value = 'Login succeeded, but token/user data was missing.';
      return;
    }

    if (!isAuthenticated()) {
      errorMessage.value = 'Session check failed after login.';
      return;
    }

    successMessage.value = 'Signed in. Redirecting...';
    await router.replace(getRedirectTarget());
  } catch (err) {
    console.error('Login error:', err);
    errorMessage.value = err?.message || 'Network error while signing in.';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  if (isAuthenticated()) {
    router.replace(getRedirectTarget());
  }
});
</script>

<style scoped>
.auth-shell {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 16px;
  background:
    radial-gradient(circle at 15% 15%, rgba(47, 107, 68, 0.14), transparent 40%),
    radial-gradient(circle at 85% 85%, rgba(15, 118, 110, 0.12), transparent 42%),
    #eef3f0;
  font-family: Inter, system-ui, -apple-system, sans-serif;
}

.auth-layout {
  width: 100%;
  max-width: 760px;
  display: grid;
  grid-template-columns: 0.88fr 1.12fr;
  background: #ffffff;
  border-radius: 18px;
  overflow: hidden;
  box-shadow:
    0 18px 44px rgba(15, 35, 25, 0.11),
    0 0 0 1px rgba(15, 35, 25, 0.05);
}

.brand-panel {
  padding: 26px 24px;
  background: linear-gradient(155deg, #1b4332 0%, #2f6b44 60%, #1e564a 100%);
  color: #f3f8f5;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
}

.brand-top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-mark {
  width: 44px;
  height: 44px;
  padding: 5px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.45);
  box-shadow: 0 6px 16px rgba(10, 28, 18, 0.22);
  display: grid;
  place-items: center;
  overflow: hidden;
  box-sizing: border-box;
}

.brand-mark.sm {
  width: 34px;
  height: 34px;
  padding: 4px;
  border-radius: 9px;
  background: #f4f8f5;
  border: 1px solid #d1dfd6;
  box-shadow: none;
}

.brand-logo {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.brand-tag {
  display: block;
  font-size: 12px;
  letter-spacing: 0.14em;
  font-weight: 700;
  opacity: 0.95;
}

.brand-copy h2 {
  margin: 0 0 8px;
  font-size: 23px;
  line-height: 1.16;
  letter-spacing: -0.02em;
}

.brand-copy p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: rgba(243, 248, 245, 0.85);
}

.brand-highlights {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 7px;
  font-size: 12px;
  color: rgba(243, 248, 245, 0.92);
}

.brand-highlights li {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #86efac;
  flex-shrink: 0;
}

.auth-card {
  padding: 26px 26px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.mobile-brand {
  display: none;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 14px;
  color: #1b4332;
  margin-bottom: 8px;
}

.card-head h1 {
  margin: 0;
  font-size: 20px;
  color: #0f172a;
  letter-spacing: -0.02em;
}

.card-head p {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: #64748b;
}

.auth-form {
  margin-top: 18px;
  display: grid;
  gap: 12px;
}

.field {
  display: grid;
  gap: 4px;
}

.field > span {
  font-size: 11.5px;
  font-weight: 600;
  color: #334155;
}

.input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.input-wrap input {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 13px;
  color: #0f172a;
  background: #fff;
  box-sizing: border-box;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.input-wrap.has-action input {
  padding-right: 54px;
}

.input-wrap input:focus {
  outline: none;
  border-color: #2f6b44;
  box-shadow: 0 0 0 3px rgba(47, 107, 68, 0.13);
}

.ghost-toggle {
  position: absolute;
  right: 6px;
  padding: 3px 6px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #475569;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.ghost-toggle:hover {
  background: #f1f5f9;
  color: #0f172a;
}

.checkbox-row {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: #475569;
  cursor: pointer;
}

.checkbox-row input {
  accent-color: #2f6b44;
  width: 14px;
  height: 14px;
}

.alert {
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.35;
}

.alert-error {
  background: #fef2f2;
  color: #b91c1c;
  border: 1px solid #fecaca;
}

.alert-success {
  background: #f0fdf4;
  color: #166534;
  border: 1px solid #bbf7d0;
}

.primary-btn {
  margin-top: 2px;
  padding: 10px 14px;
  border: 0;
  border-radius: 9px;
  background: linear-gradient(135deg, #2f6b44 0%, #1f5134 100%);
  color: #fff;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  transition: transform 0.12s ease, opacity 0.15s ease;
  box-shadow: 0 6px 16px rgba(47, 107, 68, 0.22);
}

.primary-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.primary-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
  box-shadow: none;
}

.spinner {
  width: 13px;
  height: 13px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #ffffff;
  border-radius: 999px;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 720px) {
  .auth-layout {
    grid-template-columns: 1fr;
    max-width: 400px;
  }

  .brand-panel {
    display: none;
  }

  .mobile-brand {
    display: flex;
  }

  .auth-card {
    padding: 22px 18px;
  }
}
</style>