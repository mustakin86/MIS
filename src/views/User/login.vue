<script setup>
import { reactive, ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useToast } from 'vue-toast-notification';

const router = useRouter();
const route = useRoute();
const toast = useToast();

const AUTH_STORAGE_KEY = 'mis_auth_session_v1';

const form = reactive({
  identifier: '', // email or user ID (e.g. USR-0001)
  password: '',
  rememberMe: true
});

const showPassword = ref(false);
const isSubmitting = ref(false);
const errorMessage = ref('');

const handleLogin = async () => {
  errorMessage.value = '';

  const identifier = form.identifier.trim();
  if (!identifier || !form.password) {
    errorMessage.value = 'Please enter both Email / User ID and Password.';
    return;
  }

  isSubmitting.value = true;
  try {
    // Replace with your real auth API call (e.g. Laravel Sanctum / GAS endpoint)
    await new Promise((resolve) => setTimeout(resolve, 400));

    const session = {
      user: identifier,
      role: 'Admin',
      loggedInAt: new Date().toISOString()
    };

    if (form.rememberMe) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } else {
      sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }

    toast.success('Signed in to MIS.');
    const redirectTo = typeof route.query.redirect === 'string' ? route.query.redirect : '/';
    await router.push(redirectTo);
  } catch (err) {
    const msg = err?.message || 'Invalid credentials. Please try again.';
    errorMessage.value = msg;
    toast.error(msg);
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <div class="login-page">
    <!-- Subtle ambient orbs for frosted glass refraction -->
    <div class="ambient-orb orb-emerald" aria-hidden="true"></div>
    <div class="ambient-orb orb-teal" aria-hidden="true"></div>
    <div class="ambient-orb orb-slate" aria-hidden="true"></div>

    <section class="login-card">
      <div class="login-topbar">
        <span class="brand-badge">M</span>
        <div>
          <h1 class="login-title">MIS Sign In</h1>
          <p class="login-subtitle">Ready-Made Garments · IE &amp; Planning</p>
        </div>
      </div>

      <form class="login-form" @submit.prevent="handleLogin" novalidate>
        <div v-if="errorMessage" class="err-banner" role="alert">
          {{ errorMessage }}
        </div>

        <label class="field">
          <span>Email or User ID *</span>
          <input
            v-model="form.identifier"
            type="text"
            class="ctrl"
            placeholder="e.g. USR-0001 or name@company.com"
            autocomplete="username"
            required
          />
        </label>

        <label class="field">
          <span>Password *</span>
          <div class="password-wrap">
            <input
              v-model="form.password"
              :type="showPassword ? 'text' : 'password'"
              class="ctrl ctrl-password"
              placeholder="Enter password"
              autocomplete="current-password"
              required
            />
            <button
              type="button"
              class="toggle-btn"
              @click="showPassword = !showPassword"
            >
              {{ showPassword ? 'Hide' : 'Show' }}
            </button>
          </div>
        </label>

        <div class="meta-row">
          <label class="check-label">
            <input v-model="form.rememberMe" type="checkbox" />
            <span>Remember me</span>
          </label>
        </div>

        <button type="submit" class="btn btn-green" :disabled="isSubmitting">
          {{ isSubmitting ? 'Signing in...' : 'Sign In' }}
        </button>
      </form>
    </section>
  </div>
</template>

<style scoped>
.login-page {
  position: relative;
  overflow: hidden;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 18px;
  background:
    radial-gradient(circle at 15% 20%, rgba(33, 115, 70, 0.22), transparent 45%),
    radial-gradient(circle at 85% 80%, rgba(15, 118, 110, 0.2), transparent 48%),
    linear-gradient(135deg, #e6efe9 0%, #eef3f7 52%, #dce7e2 100%);
  font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
  font-size: 12px;
  color: #0f172a;
}

.ambient-orb {
  position: absolute;
  border-radius: 999px;
  filter: blur(56px);
  pointer-events: none;
  z-index: 0;
}

.orb-emerald {
  width: 300px;
  height: 300px;
  top: -70px;
  left: -60px;
  background: rgba(33, 115, 70, 0.32);
}

.orb-teal {
  width: 280px;
  height: 280px;
  right: -70px;
  bottom: -60px;
  background: rgba(20, 184, 166, 0.24);
}

.orb-slate {
  width: 220px;
  height: 220px;
  bottom: 18%;
  left: 22%;
  background: rgba(148, 163, 184, 0.25);
}

.login-card {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 380px;
  border-radius: 16px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.62);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.78);
  box-shadow:
    0 20px 45px rgba(15, 23, 42, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.login-topbar {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 14px 16px;
  background: linear-gradient(
    135deg,
    rgba(33, 115, 70, 0.88) 0%,
    rgba(20, 83, 45, 0.92) 100%
  );
  border-bottom: 1px solid rgba(255, 255, 255, 0.28);
  color: #ffffff;
}

.brand-badge {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(220, 252, 231, 0.55);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45);
  font-weight: 700;
  font-size: 15px;
}

.login-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.2px;
}

.login-subtitle {
  margin: 2px 0 0;
  font-size: 10.5px;
  color: #dcfce7;
}

.login-form {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.err-banner {
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(254, 242, 242, 0.82);
  border: 1px solid rgba(248, 113, 113, 0.65);
  color: #b91c1c;
  font-size: 11px;
  font-weight: 600;
  backdrop-filter: blur(8px);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field span {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: #1e293b;
}

.ctrl {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.55);
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(8px);
  font-size: 12px;
  color: #0f172a;
  box-sizing: border-box;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

.ctrl::placeholder {
  color: #64748b;
}

.ctrl:focus {
  outline: none;
  background: rgba(255, 255, 255, 0.94);
  border-color: rgba(33, 115, 70, 0.85);
  box-shadow: 0 0 0 3px rgba(33, 115, 70, 0.18);
}

.password-wrap {
  display: flex;
  gap: 6px;
}

.ctrl-password {
  flex: 1;
}

.toggle-btn {
  height: 34px;
  padding: 0 11px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.55);
  background: rgba(255, 255, 255, 0.62);
  backdrop-filter: blur(8px);
  color: #0f172a;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.18s ease, border-color 0.18s ease;
}

.toggle-btn:hover {
  background: rgba(255, 255, 255, 0.9);
  border-color: rgba(33, 115, 70, 0.6);
}

.meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.check-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #1e293b;
  cursor: pointer;
}

.check-label input[type='checkbox'] {
  accent-color: #217346;
  cursor: pointer;
}

.btn {
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.25px;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.18s ease, filter 0.18s ease;
}

.btn-green {
  background: linear-gradient(
    135deg,
    rgba(33, 115, 70, 0.94) 0%,
    rgba(24, 87, 52, 0.98) 100%
  );
  color: #ffffff;
  box-shadow:
    0 8px 20px rgba(24, 87, 52, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.btn-green:hover:not(:disabled) {
  filter: brightness(1.06);
  box-shadow:
    0 10px 24px rgba(24, 87, 52, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, 0.45);
}

.btn-green:active:not(:disabled) {
  transform: translateY(1px);
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>