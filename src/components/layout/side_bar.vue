<template>
  <aside class="sidebar d-flex flex-column" :class="{ 'collapsed': isCollapsed }" id="sidebar">
    <div class="p-3 pb-2">
      <div class="d-flex align-items-center justify-content-between px-1">
        <div class="d-flex align-items-center gap-2">
          <div class="bg-primary rounded-2 d-flex align-items-center justify-content-center text-white fw-bold"
            style="width: 24px; height: 24px; font-size: 0.75rem;">M</div>
          <span class="fw-bold text-dark fs-6">MIS</span>
        </div>
      </div>
    </div>

    <div class="sidebar-content px-3">
      <ul class="nav nav-pills flex-column gap-1">
        <li class="nav-item">
          <RouterLink :to="{ name: 'Dashboard' }" class="nav-link">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              class="me-2">
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            Dashboard
          </RouterLink>
        </li>
        <li class="nav-item">
          <a href="#" class="nav-link">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              class="me-2">
              <line x1="18" x2="18" y1="20" y2="10" />
              <line x1="12" x2="12" y1="20" y2="4" />
              <line x1="6" x2="6" y1="20" y2="14" />
            </svg>
            Analytics
          </a>
        </li>
        <li class="nav-item">
          <a href="#order_master" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="order_master">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            Order Master
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="order_master">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <router-link :to="{ name: 'AddNewOrder' }" class="nav-link py-1 fs-7">Add New Order</router-link>
              </li>
            </ul>
          </div>
        </li>
        <li class="nav-item">
          <a href="#dailyReport" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="dailyReport">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <polyline points="9 16 11 18 15 14" />
            </svg>
            Daily Report
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="dailyReport">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <router-link :to="{ name: 'DailyCutting' }" class="nav-link py-1 fs-7">Cutting Report</router-link>
              </li>
              <li>
                <router-link :to="{ name: 'DailyInput' }" class="nav-link py-1 fs-7">Daily Input Report</router-link>
              </li>
              <li>
                <router-link :to="{ name: 'DailySewingQcPass' }" class="nav-link py-1 fs-7">Daily Sewing
                  Report</router-link>
              </li>
            </ul>
          </div>
        </li>
        <li class="nav-item">
          <a href="#dailyEfficency" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="dailyEfficency">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <polyline points="9 16 11 18 15 14" />
            </svg>
            Efficiency Report
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="dailyEfficency">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <router-link :to="{ name: 'DailyEfficiency' }" class="nav-link py-1 fs-7">Daily Efficiency
                  Report</router-link>
              </li>
            </ul>
          </div>
        </li>

        <li class="nav-item">
          <a href="#liveboard" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="liveboard">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
            Production monitoring
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="liveboard">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <router-link :to="{ name: 'LiveBoard' }" class="nav-link py-1 fs-7">Production Board</router-link>
              </li>
            </ul>
          </div>
        </li>

        <!-- User Dropdown -->
        <li class="nav-item">
          <a href="#userMenu" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="userMenu">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            User
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="userMenu">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <router-link :to="{ name: 'UserList' }" class="nav-link py-1 fs-7">User list</router-link>
              </li>
            </ul>
          </div>
        </li>

        <!-- Skill Management Dropdown -->
        <li class="nav-item">
          <a href="#skillTest" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="skillTest">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <circle cx="12" cy="8" r="6" />
              <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
            </svg>
            Skill Management
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="skillTest">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <RouterLink :to="{ name: 'EmpolyeeEvaluation' }" class="nav-link py-1 fs-7">Skill Test</RouterLink>
              </li>
              <li>
                <RouterLink :to="{ name: 'test' }" class="nav-link py-1 fs-7">Test</RouterLink>
              </li>
            </ul>
          </div>
        </li>

        <!-- Library Dropdown -->
        <li class="nav-item">
          <a href="#library" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="library">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
              <path d="M8 7h6" />
              <path d="M8 11h8" />
            </svg>
            Library
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="library">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <RouterLink :to="{ name: 'ItemList' }" class="nav-link py-1 fs-7">Item List</RouterLink>
              </li>
              <li>
                <RouterLink :to="{ name: 'BuyerList' }" class="nav-link py-1 fs-7">Buyer List</RouterLink>
              </li>
              <li>
                <RouterLink :to="{ name: 'MachineList' }" class="nav-link py-1 fs-7">Machine List</RouterLink>
              </li>
              <li>
                <RouterLink :to="{ name: 'AddLine' }" class="nav-link py-1 fs-7">Add Line</RouterLink>
              </li>
            </ul>
          </div>
        </li>

        <!-- SMV Dropdown -->
        <li class="nav-item">
          <a href="#smv" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="smv">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <circle cx="12" cy="13" r="8" />
              <path d="M12 9v4l2.5 2.5" />
              <path d="M9.5 2h5" />
            </svg>
            S.m.v Library
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="smv">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <Router-Link :to="{ name: 'AddSMV' }" class="nav-link py-1 fs-7">Add SMV</Router-Link>
              </li>
              <li>
                <Router-Link :to="{ name: 'SMVList' }" class="nav-link py-1 fs-7">SMV List</Router-Link>
              </li>
            </ul>
          </div>
        </li>
        <li class="nav-item">
          <a href="#ob" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="ob">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <rect x="3" y="3" width="6" height="6" rx="1" />
              <rect x="15" y="3" width="6" height="6" rx="1" />
              <rect x="15" y="15" width="6" height="6" rx="1" />
              <path d="M9 6h6" />
              <path d="M18 9v6" />
              <path d="M6 9v9h9" />
            </svg>
            Operation Breakdown
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="ob">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <RouterLink :to="{ name: 'AddOB' }" class="nav-link py-1 fs-7">Add Operation</RouterLink>
              </li>
              <li>
                <RouterLink :to="{ name: 'OBList' }" class="nav-link py-1 fs-7">OB List</RouterLink>
              </li>
            </ul>
          </div>
        </li>
        <li class="nav-item">
          <a href="#lbs" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="lbs">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <line x1="4" y1="21" x2="4" y2="14" />
              <line x1="4" y1="10" x2="4" y2="3" />
              <line x1="12" y1="21" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12" y2="3" />
              <line x1="20" y1="21" x2="20" y2="16" />
              <line x1="20" y1="12" x2="20" y2="3" />
              <line x1="2" y1="14" x2="6" y2="14" />
              <line x1="10" y1="8" x2="14" y2="8" />
              <line x1="18" y1="16" x2="22" y2="16" />
            </svg>
            L.B.S
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="lbs">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <RouterLink :to="{ name: 'AddLbs' }" class="nav-link py-1 fs-7">Add L.B.S</RouterLink>
              </li>
            </ul>
          </div>
        </li>
        <li class="nav-item">
          <a href="#npt" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="npt">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            N.P.T
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="npt">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <router-link :to="{ name: 'NPTByQRCode' }" class="nav-link py-1 fs-7">NPT</router-link>
              </li>
              <li>
                <RouterLink :to="{ name: 'AddProblem' }" class="nav-link py-1 fs-7">Add Problem</RouterLink>
              </li>
            </ul>
          </div>
        </li>
        <li class="nav-item">
          <a href="#machineInventory" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="machineInventory">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="2" />
              <rect x="9" y="9" width="6" height="6" />
              <path d="M9 1v3" />
              <path d="M15 1v3" />
              <path d="M9 20v3" />
              <path d="M15 20v3" />
              <path d="M20 9h3" />
              <path d="M20 14h3" />
              <path d="M1 9h3" />
              <path d="M1 14h3" />
            </svg>
            Machine Inventory
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="machineInventory">
            <ul class="nav nav-pills flex-column gap-1">
              <li>
                <RouterLink :to="{ name: 'AddMachine' }" class="nav-link py-1 fs-7">Add Machine</RouterLink>
              </li>
              <li>
                <RouterLink :to="{ name: 'AddMCLineWise' }" class="nav-link py-1 fs-7">Add MC Line Wise</RouterLink>
              </li>
            </ul>
          </div>
        </li>

        <!-- Operations Dropdown -->
        <li class="nav-item">
          <a href="#smvCollapse" class="nav-link dropdown-toggle collapsed" data-bs-toggle="collapse" role="button"
            aria-expanded="false" aria-controls="smvCollapse">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" class="me-2 flex-shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            Operations
          </a>
          <div class="collapse ms-3 border-start ps-2 my-1" id="smvCollapse">
            <ul class="nav nav-pills flex-column gap-1">
              <li><a href="#" class="nav-link py-1 fs-7">SMV Breakdowns</a></li>
              <li><a href="#" class="nav-link py-1 fs-7">Machine Targets</a></li>
              <li><a href="#" class="nav-link py-1 fs-7">Daily Reports</a></li>
            </ul>
          </div>
        </li>
      </ul>
    </div>

    <!-- Sidebar Footer -->
    <div class="sidebar-footer p-3 mt-auto">
      <div class="dropdown dropup">
        <a href="#" class="d-flex align-items-center text-decoration-none dropdown-toggle text-dark" id="dropdownUser"
          data-bs-toggle="dropdown" aria-expanded="false">
          <div
            class="bg-primary text-white rounded-circle me-2 d-flex align-items-center justify-content-center flex-shrink-0 fw-semibold"
            style="width: 32px; height: 32px; font-size: 0.8rem;">{{ userInitials }}</div>
          <div class="overflow-hidden me-auto" style="line-height: 1.2;">
            <strong class="d-block small text-truncate">{{ user?.name || 'User' }}</strong>
            <span class="text-muted" style="font-size: 0.75rem;">{{ user?.role || 'User' }}</span>
          </div>
        </a>
        <ul class="dropdown-menu dropdown-menu-end text-small shadow border-0" aria-labelledby="dropdownUser">
          <li><a class="dropdown-item" href="#">Profile</a></li>
          <li><a class="dropdown-item" href="#">Settings</a></li>
          <li>
            <hr class="dropdown-divider">
          </li>
          <li>
            <a class="dropdown-item text-danger" href="#" @click.prevent="handleLogout">
              Sign out
            </a>
          </li>
        </ul>
      </div>
    </div>
  </aside>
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
.sidebar {
  width: 240px;
  height: 100vh;
  position: fixed;
  top: 0;
  left: 0;
  z-index: 1045;
  background-color: #ffffff;
  border-right: 1px solid #e2e8f0;
  transition: transform 0.3s ease, width 0.3s ease;
}

.sidebar.collapsed {
  transform: translateX(-100%);
}

.sidebar-content {
  flex: 1;
  overflow-y: auto;
}

.sidebar-footer {
  border-top: 1px solid #e2e8f0;
}

.sidebar .nav-link {
  color: #475569;
  font-size: 0.875rem;
  font-weight: 500;
  padding: 0.5rem 0.75rem;
  border-radius: 0.375rem;
  display: flex;
  align-items: center;
}

.sidebar .nav-link:hover,
.sidebar .nav-link.active {
  color: #0d6efd;
  background-color: #f1f5f9;
}
</style>