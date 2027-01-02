import { createRouter, createWebHistory } from 'vue-router';

const AUTH_TOKEN_KEY = 'auth_token';
const AUTH_USER_KEY = 'auth_user';

const routes = [
  {
    path: '/',
    name: 'login',
    component: () => import('@/views/User/login.vue'),
    meta: { public: true }
  },
  {
    path: '/dashboard',
    component: () => import('@/components/layout/AppLayout.vue'), // Renders Sidebar + Header + Layout wrapper
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'Dashboard',
        component: () => import('@/views/Dashboard.vue')
      },
      {
        path: 'addNewOrderNo',
        name: 'AddNewOrder',
        component: () => import('@/views/OrderMaster/addNewOrderNo.vue')
      },
      {
        path: 'live_board',
        name: 'LiveBoard',
        component: () => import('@/views/Production_monitoring/live_board.vue')
      },
      {
        path: 'item_list',
        name: 'ItemList',
        component: () => import('@/views/Library/item_list.vue')
      },
      {
        path: 'buyer_list',
        name: 'BuyerList',
        component: () => import('@/views/Library/buyer_list.vue')
      },
      {
        path: 'machine_list',
        name: 'MachineList',
        component: () => import('@/views/Library/machine_list.vue')
      },
      {
        path: 'add_line',
        name: 'AddLine',
        component: () => import('@/views/Library/add_line.vue')
      },
      {
        path: 'UserList',
        name: 'UserList',
        component: () => import('@/views/User/UserList.vue')
      },
      {
        path: 'add_smv',
        name: 'AddSMV',
        component: () => import('@/views/smv/add_smv.vue')
      },
      {
        path: 'edit/:itemName?',
        name: 'EditSMV',
        component: () => import('@/views/smv/edit_smv.vue')
      },
      {
        path: 'smv_list',
        name: 'SMVList',
        component: () => import('@/views/smv/smv_list.vue')
      },
      {
        path: 'Empolyee_Evaluation',
        name: 'EmpolyeeEvaluation',
        component: () => import('@/views/EmpolyeeEvaluation/Empolyee_Evaluation.vue')
      },
      {
        path: 'add_ob',
        name: 'AddOB',
        component: () => import('@/views/operationBreakdown/add_ob.vue')
      },
      {
        path: 'ob_list',
        name: 'OBList',
        component: () => import('@/views/operationBreakdown/ob_list.vue')
      },
      {
        path: 'edit_ob/:PO_No?',
        name: 'EditOB',
        component: () => import('@/views/operationBreakdown/edit_ob.vue')
      },
      {
        path: 'test',
        name: 'test',
        component: () => import('@/views/EmpolyeeEvaluation/test.vue')
      },
      {
        path: 'add_lbs',
        name: 'AddLbs',
        component: () => import('@/views/lbs/add_lbs.vue')
      },
      {
        path: 'npt_by_qr_code',
        name: 'NPTByQRCode',
        component: () => import('@/views/npt_QR_code/npt_by_qr_code.vue')
      },
      {
        path: 'add_problem',
        name: 'AddProblem',
        component: () => import('@/views/npt_QR_code/add_problem.vue')
      },
      {
        path: 'addMachine',
        name: 'AddMachine',
        component: () => import('@/views/machine_inventory/addMachine.vue')
      },
      {
        path: 'DailyCutting',
        name: 'DailyCutting',
        component: () => import('@/views/DailyReport/DailyCutting.vue')
      },
      {
        path: 'DailyInputReport',
        name: 'DailyInput',
        component: () => import('@/views/DailyReport/DailyInputReport.vue')
      },
      {
        path: 'DailySewingQcPass',
        name: 'DailySewingQcPass',
        component: () => import('@/views/DailyReport/DailySewingQcPass.vue')
      },
      {
        path: 'DailyEfficiency',
        name: 'DailyEfficiency',
        component: () => import('@/views/Efficiency/DailyEfficiency.vue')
      },
      {
        path: 'Add_MC_Line_Wise',
        name: 'AddMCLineWise',
        component: () => import('@/views/machine_inventory/Add_MC_Line_Wise.vue')
      }
    ]
  },
  // Backward-compatible redirect if anything still links to /Dashboard
  {
    path: '/Dashboard',
    redirect: '/dashboard'
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

export function clearAuthSession() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

export function isAuthenticated() {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    const rawUser = localStorage.getItem(AUTH_USER_KEY);

    if (!token || token === 'undefined' || token === 'null') {
      return false;
    }
    if (!rawUser || rawUser === 'undefined' || rawUser === 'null') {
      return false;
    }

    const user = JSON.parse(rawUser);
    const hasIdentity = Boolean(
      user && (user.id || user.user_id || user.email || user.username || user.name)
    );
    if (!hasIdentity) {
      return false;
    }

    if (typeof user.expiresAt === 'number' && Date.now() >= user.expiresAt) {
      clearAuthSession();
      return false;
    }

    return true;
  } catch {
    clearAuthSession();
    return false;
  }
}

function getSafeRedirectTarget(redirectQuery) {
  if (typeof redirectQuery !== 'string' || !redirectQuery.trim()) {
    return '/dashboard';
  }

  const trimmed = redirectQuery.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/dashboard';
  }

  if (trimmed === '/Dashboard') {
    return '/dashboard';
  }
  if (trimmed.startsWith('/Dashboard/')) {
    return trimmed.replace(/^\/Dashboard/, '/dashboard');
  }

  return trimmed;
}

router.beforeEach((to) => {
  const loggedIn = isAuthenticated();
  const isPublic = to.matched.some((record) => record.meta?.public);

  if (!isPublic && !loggedIn) {
    return {
      name: 'login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined
    };
  }

  if (to.name === 'login' && loggedIn) {
    return getSafeRedirectTarget(to.query.redirect);
  }

  return true;
});

export default router;