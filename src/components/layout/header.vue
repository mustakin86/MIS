<template>
  <header class="top-header px-3 d-flex align-items-center justify-content-between">
    <div class="d-flex align-items-center gap-3">
      <!-- Hamburger Toggle Button -->
      <button class="btn btn-light btn-sm border-0 shadow-sm px-2" @click="$emit('toggle-sidebar')" title="Toggle Navigation">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="3" y1="12" x2="21" y2="12"/>
          <line x1="3" y1="6" x2="21" y2="6"/>
          <line x1="3" y1="18" x2="21" y2="18"/>
        </svg>
      </button>

      <!-- Search Input -->
      <div class="position-relative d-none d-sm-block" style="width: 220px;">
        <input
          type="search"
          :value="searchQuery"
          @input="$emit('update:searchQuery', $event.target.value)"
          class="form-control form-control-sm ps-4 bg-light border-0"
          placeholder="Search system..."
        >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="position-absolute top-50 start-0 translate-middle-y ms-2 text-muted">
          <circle cx="11" cy="11" r="8"/>
          <line x1="21" x2="16.65" y1="21" y2="16.65"/>
        </svg>
      </div>
    </div>

    <div class="d-flex align-items-center gap-2">
      <!-- Sync Button -->
      <button class="btn btn-primary btn-sm d-flex align-items-center gap-2 shadow-sm px-3" @click="$emit('sync')" :disabled="isSyncing">
        <svg :class="{ 'spin': isSyncing }" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M21.5 2v6h-6M2.5 22v-6h6"/>
          <path d="M2 11.5a10 10 0 0 1 18.8-4.3L21.5 8M22 12.5a10 10 0 0 1-18.8 4.2L2.5 16"/>
        </svg>
        <span class="d-none d-sm-inline fw-semibold" style="font-size: 0.8125rem;">Sync Metrics</span>
      </button>

      <!-- User Dropdown -->
      <div class="dropdown">
        <a href="#" class="d-flex align-items-center text-decoration-none dropdown-toggle text-dark" id="dropdownUser"
          data-bs-toggle="dropdown" aria-expanded="false">
          <div
            class="bg-primary text-white rounded-circle me-2 d-flex align-items-center justify-content-center flex-shrink-0 fw-semibold"
            style="width: 32px; height: 32px; font-size: 0.8rem;">{{ userInitials }}</div>
          <div class="overflow-hidden me-auto d-none d-md-block" style="line-height: 1.2;">
            <strong class="d-block small text-truncate">{{ user?.name || 'User' }}</strong>
            <span class="text-muted" style="font-size: 0.75rem;">{{ user?.role || 'User' }}</span>
          </div>
        </a>
        <ul class="dropdown-menu dropdown-menu-end text-small shadow border-0" aria-labelledby="dropdownUser">
          <li><a class="dropdown-item" href="#">Profile</a></li>
          <li><a class="dropdown-item" href="#">Settings</a></li>
          <li><hr class="dropdown-divider"></li>
          <li>
            <a class="dropdown-item text-danger" href="#" @click.prevent="handleLogout">
              Sign out
            </a>
          </li>
        </ul>
      </div>
    </div>
  </header>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useToast } from 'vue-toast-notification';
import { authAPI } from '@/services/auth/user_api.js';

defineProps({
  searchQuery: String,
  isSyncing: Boolean,
  isSidebarCollapsed: Boolean,
  isCollapsed: Boolean
});
defineEmits(['toggle-sidebar', 'update:searchQuery', 'sync']);

const router = useRouter();
const toast = useToast();

const AUTH_STORAGE_KEY = 'mis_auth_session_v1';
const AUTH_TOKEN_KEY = 'auth_token';
const AUTH_USER_KEY = 'auth_user';

const user = ref(null);

function readSession() {
  const raw =
    localStorage.getItem(AUTH_STORAGE_KEY) ||
    sessionStorage.getItem(AUTH_STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const token = localStorage.getItem(AUTH_TOKEN_KEY) || sessionStorage.getItem(AUTH_TOKEN_KEY);
  const rawUser = localStorage.getItem(AUTH_USER_KEY) || sessionStorage.getItem(AUTH_USER_KEY);
  if (!token && !rawUser) return null;
  try {
    return { token, user: rawUser ? JSON.parse(rawUser) : null };
  } catch {
    return null;
  }
}

function syncUserFromStorage() {
  const session = readSession();
  user.value = session?.user || null;
}

const userInitials = computed(() => {
  const name = String(user.value?.name || user.value?.email || 'U').trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'U';
});

function clearAllAuthStorage() {
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem(AUTH_STORAGE_KEY);
    storage.removeItem(AUTH_TOKEN_KEY);
    storage.removeItem(AUTH_USER_KEY);
  }
  user.value = null;
}

const handleLogout = async () => {
  const session = readSession();

  try {
    if (session?.token) {
      await Promise.race([
        authAPI.logout(session.token),
        new Promise((resolve) => setTimeout(resolve, 2500))
      ]);
    }
  } catch (err) {
    console.warn('Logout API warning:', err);
  } finally {
    clearAllAuthStorage();
    toast.success('Signed out.');
    await router.replace({ name: 'login' });
    if (router.currentRoute.value.path !== '/') {
      window.location.replace('/');
    }
  }
};

onMounted(() => {
  syncUserFromStorage();
  window.addEventListener('storage', syncUserFromStorage);
});

onUnmounted(() => {
  window.removeEventListener('storage', syncUserFromStorage);
});
</script>

<style scoped>
.top-header {
  position: relative;
  top: 0;
  right: 0;
  left: 0;
  width: 100%;
  height: 52px;
  z-index: 1030;
  background-color: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid #e2e8f0;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
.spin { animation: spin 0.6s linear infinite; }
</style>