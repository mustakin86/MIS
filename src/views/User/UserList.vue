<template>
  <div class="p-3 p-md-4">
    <div v-if="!isAdmin" class="alert alert-danger">
      Admin access is required to manage users and module permissions.
    </div>

    <template v-else>
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h4 class="mb-0 fw-bold">Users &amp; Module Permissions</h4>
          <small class="text-muted">Create accounts and assign CRUD/export rights per module.</small>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-secondary btn-sm" @click="loadUsers" :disabled="loadingUsers">
            {{ loadingUsers ? 'Refreshing...' : 'Refresh' }}
          </button>
          <button class="btn btn-success btn-sm" @click="openAddModal">
            + Add User
          </button>
        </div>
      </div>

      <div v-if="feedback.message" :class="['alert', feedback.type === 'error' ? 'alert-danger' : 'alert-success', 'py-2']">
        {{ feedback.message }}
      </div>

      <div class="row g-3">
        <!-- USERS TABLE -->
        <div class="col-lg-5">
          <div class="card border-0 shadow-sm">
            <div class="card-header bg-white fw-semibold">Users ({{ users.length }})</div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0 small">
                <thead class="table-light">
                  <tr>
                    <th>ID</th>
                    <th>User</th>
                    <th>Role</th>
                    <th>Active</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="u in users" :key="u.user_id" :class="{ 'table-active': selectedUser?.user_id === u.user_id }">
                    <td class="fw-semibold">{{ u.user_id }}</td>
                    <td>
                      <div class="fw-semibold">{{ u.name }}</div>
                      <div class="text-muted">{{ u.email }}</div>
                    </td>
                    <td><span class="badge bg-light text-dark border">{{ u.role || 'viewer' }}</span></td>
                    <td>
                      <input
                        type="checkbox"
                        class="form-check-input"
                        :checked="isActive(u.active)"
                        @change="toggleActive(u, $event.target.checked)"
                      />
                    </td>
                    <td class="text-end">
                      <button class="btn btn-sm btn-outline-primary" @click="selectUserForPerms(u)">
                        Permissions
                      </button>
                    </td>
                  </tr>
                  <tr v-if="!users.length && !loadingUsers">
                    <td colspan="5" class="text-center text-muted py-4">No users found.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- PERMISSIONS MATRIX -->
        <div class="col-lg-7">
          <div class="card border-0 shadow-sm">
            <div class="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <span class="fw-semibold">Module Permissions</span>
                <span v-if="selectedUser" class="text-muted ms-2 small">
                  — {{ selectedUser.name }} ({{ selectedUser.user_id }})
                </span>
              </div>
              <div v-if="selectedUser" class="d-flex gap-1">
                <button class="btn btn-xs btn-outline-secondary btn-sm" @click="setAllViews(true)">All View</button>
                <button class="btn btn-xs btn-outline-secondary btn-sm" @click="clearAllPerms">Clear</button>
                <button class="btn btn-primary btn-sm" @click="savePermissions" :disabled="savingPerms">
                  {{ savingPerms ? 'Saving...' : 'Save Permissions' }}
                </button>
              </div>
            </div>

            <div v-if="!selectedUser" class="card-body text-muted small">
              Select a user on the left to edit their module permissions.
            </div>

            <div v-else class="table-responsive">
              <table class="table table-sm table-bordered align-middle mb-0 small">
                <thead class="table-light">
                  <tr>
                    <th>Module</th>
                    <th class="text-center">View</th>
                    <th class="text-center">Create</th>
                    <th class="text-center">Edit</th>
                    <th class="text-center">Delete</th>
                    <th class="text-center">Export</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="perm in permDraft" :key="perm.menu_key">
                    <td class="fw-medium">{{ perm.label }}</td>
                    <td v-for="col in permCols" :key="col" class="text-center">
                      <input type="checkbox" class="form-check-input" v-model="perm[col]" />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <!-- ADD USER MODAL -->
      <div v-if="showAddModal" class="modal-backdrop-custom" @click.self="showAddModal = false">
        <div class="card border-0 shadow-lg modal-card-custom">
          <div class="card-header bg-white d-flex justify-content-between align-items-center">
            <h6 class="mb-0 fw-bold">Add New User</h6>
            <button class="btn-close" @click="showAddModal = false"></button>
          </div>
          <form class="card-body" @submit.prevent="createUser">
            <div class="row g-2">
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Full Name *</label>
                <input v-model.trim="newUser.name" type="text" class="form-control form-control-sm" required />
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Email *</label>
                <input v-model.trim="newUser.email" type="email" class="form-control form-control-sm" required />
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Password *</label>
                <input v-model="newUser.password" type="password" class="form-control form-control-sm" minlength="6" required />
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Role</label>
                <select v-model="newUser.role" class="form-select form-select-sm">
                  <option value="viewer">viewer</option>
                  <option value="operator">operator</option>
                  <option value="manager">manager</option>
                  <option value="admin">admin</option>
                </select>
              </div>
              <div class="col-12">
                <label class="form-label small fw-semibold">Allowed Sections</label>
                <input v-model.trim="newUser.allowed_sections" type="text" class="form-control form-control-sm" placeholder="e.g. Sewing, IE, All" />
              </div>
            </div>

            <div class="mt-3">
              <div class="small fw-semibold mb-1">Initial View Access</div>
              <div class="d-flex flex-wrap gap-2">
                <label v-for="m in MODULES" :key="m.key" class="form-check form-check-inline small m-0">
                  <input type="checkbox" class="form-check-input" v-model="newUserViewKeys" :value="m.key" />
                  <span>{{ m.label }}</span>
                </label>
              </div>
            </div>

            <div class="d-flex justify-content-end gap-2 mt-4">
              <button type="button" class="btn btn-light btn-sm" @click="showAddModal = false">Cancel</button>
              <button type="submit" class="btn btn-success btn-sm" :disabled="creatingUser">
                {{ creatingUser ? 'Creating...' : 'Create User' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';

const DEPLOYED_URL =
  import.meta.env.VITE_USERS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwtEzqbGRzeozDY93fm0dM2FYc2Or6HADYoomSIAf_lm5jCvqyhoJSk0R9-kVIhLzOUOg/exec';

const MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'order_master', label: 'Order Master' },
  { key: 'daily_report', label: 'Daily Report' },
  { key: 'live_board', label: 'Production Monitoring' },
  { key: 'users', label: 'Users & Permissions' },
  { key: 'skill_management', label: 'Skill Management' },
  { key: 'library', label: 'Library' },
  { key: 'smv', label: 'SMV Library' },
  { key: 'ob', label: 'Operation Breakdown' },
  { key: 'lbs', label: 'L.B.S' },
  { key: 'npt', label: 'N.P.T' },
  { key: 'machine_inventory', label: 'Machine Inventory' },
  { key: 'operations', label: 'Operations' }
];

const permCols = ['can_view', 'can_create', 'can_edit', 'can_delete', 'can_export'];

const users = ref([]);
const loadingUsers = ref(false);
const selectedUser = ref(null);
const permDraft = ref([]);
const savingPerms = ref(false);

const showAddModal = ref(false);
const creatingUser = ref(false);
const newUser = ref({ name: '', email: '', password: '', role: 'viewer', allowed_sections: '' });
const newUserViewKeys = ref(['dashboard']);
const feedback = ref({ type: '', message: '' });

const currentSession = computed(() => {
  try {
    const raw = localStorage.getItem('mis_auth_session_v1') || sessionStorage.getItem('mis_auth_session_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    const token = parsed?.token || localStorage.getItem('auth_token');
    const user = parsed?.user || JSON.parse(localStorage.getItem('auth_user') || 'null');
    return { token, user };
  } catch {
    return { token: null, user: null };
  }
});

const isAdmin = computed(() => String(currentSession.value.user?.role || '').toLowerCase() === 'admin');

function isActive(val) {
  return val === true || String(val).toLowerCase() === 'true';
}

async function callGasPost(payload) {
  const res = await fetch(DEPLOYED_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify({ ...payload, token: currentSession.value.token })
  });
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

async function loadUsers() {
  loadingUsers.value = true;
  feedback.value = { type: '', message: '' };
  try {
    const url = `${DEPLOYED_URL}?action=users.index&token=${encodeURIComponent(currentSession.value.token || '')}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok || data.success === false) throw new Error(data.message || 'Failed to load users.');
    users.value = Array.isArray(data.data) ? data.data : [];
    if (selectedUser.value) {
      const match = users.value.find(u => u.user_id === selectedUser.value.user_id);
      if (match) await selectUserForPerms(match);
    }
  } catch (err) {
    feedback.value = { type: 'error', message: err.message };
  } finally {
    loadingUsers.value = false;
  }
}

async function selectUserForPerms(user) {
  selectedUser.value = user;
  feedback.value = { type: '', message: '' };
  let existing = [];
  try {
    const url = `${DEPLOYED_URL}?action=getPermissions&user_id=${encodeURIComponent(user.user_id)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.success && Array.isArray(data.permissions)) existing = data.permissions;
  } catch {
    existing = [];
  }

  permDraft.value = MODULES.map(m => {
    const found = existing.find(p => String(p.menu_key) === m.key) || {};
    return {
      menu_key: m.key,
      label: m.label,
      can_view: isActive(found.can_view),
      can_create: isActive(found.can_create),
      can_edit: isActive(found.can_edit),
      can_delete: isActive(found.can_delete),
      can_export: isActive(found.can_export)
    };
  });
}

function setAllViews(val) {
  permDraft.value.forEach(p => { p.can_view = val; });
}

function clearAllPerms() {
  permDraft.value.forEach(p => {
    permCols.forEach(col => { p[col] = false; });
  });
}

async function savePermissions() {
  if (!selectedUser.value) return;
  savingPerms.value = true;
  feedback.value = { type: '', message: '' };
  try {
    await callGasPost({
      action: 'permissions.save',
      user_id: selectedUser.value.user_id,
      permissions: permDraft.value.map(({ label, ...rest }) => rest)
    });
    feedback.value = { type: 'success', message: `Permissions saved for ${selectedUser.value.name}.` };
  } catch (err) {
    feedback.value = { type: 'error', message: err.message };
  } finally {
    savingPerms.value = false;
  }
}

function openAddModal() {
  newUser.value = { name: '', email: '', password: '', role: 'viewer', allowed_sections: '' };
  newUserViewKeys.value = ['dashboard'];
  showAddModal.value = true;
}

async function createUser() {
  creatingUser.value = true;
  feedback.value = { type: '', message: '' };
  try {
    const permissions = newUserViewKeys.value.map(key => ({
      menu_key: key,
      can_view: true,
      can_create: false,
      can_edit: false,
      can_delete: false,
      can_export: false
    }));
    const res = await callGasPost({
      action: 'register',
      ...newUser.value,
      permissions
    });
    showAddModal.value = false;
    feedback.value = { type: 'success', message: `Created user ${res.user?.user_id || newUser.value.email}.` };
    await loadUsers();
    if (res.user?.user_id) {
      const created = users.value.find(u => u.user_id === res.user.user_id);
      if (created) await selectUserForPerms(created);
    }
  } catch (err) {
    feedback.value = { type: 'error', message: err.message };
  } finally {
    creatingUser.value = false;
  }
}

async function toggleActive(user, active) {
  try {
    await callGasPost({ action: 'users.toggle_active', user_id: user.user_id, active });
    user.active = active;
    feedback.value = { type: 'success', message: `${user.name} marked ${active ? 'active' : 'inactive'}.` };
  } catch (err) {
    feedback.value = { type: 'error', message: err.message };
    await loadUsers();
  }
}

onMounted(() => {
  if (isAdmin.value) loadUsers();
});
</script>

<style scoped>
.modal-backdrop-custom {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: grid;
  place-items: center;
  padding: 16px;
  z-index: 1050;
}
.modal-card-custom {
  width: 100%;
  max-width: 560px;
}
</style>