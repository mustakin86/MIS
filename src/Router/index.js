import { createRouter, createWebHistory } from 'vue-router';
import DashboardLayout from '@/components/layout/applayout.vue';
import Dashboard from '@/views/Dashboard.vue';

const routes = [

  {
    path: '', // This loads Dashboard.vue inside the layout's <RouterView /> at root '/'
    name: 'login',
    component: () => import('@/views/User/login.vue')
  },
  {
    path: '/Dashboard',
    component: DashboardLayout, // This renders your Sidebar + Header + Layout wrapper
    children: [
      {
        path: '', // This loads Dashboard.vue inside the layout's <RouterView /> at root '/'
        name: 'Dashboard',
        component: Dashboard
      },
      {
        path: '/addNewOrderNo',
        name: 'AddNewOrder',
        component: () => import('@/views/OrderMaster/addNewOrderNo.vue')
      },
      {
        path: '/live_board',
        name: 'LiveBoard',
        component: () => import('@/views/Production_monitoring/live_board.vue')
      },
      {
        path: '/item_list',
        name: 'ItemList',
        component: () => import('@/views/Library/item_list.vue')
      },
      {
        path: '/buyer_list',
        name: 'BuyerList',
        component: () => import('@/views/Library/buyer_list.vue')
      },
      {
        path: '/machine_list',
        name: 'MachineList',
        component: () => import('@/views/Library/machine_list.vue')
      },
      {
        path: '/add_line',
        name: 'AddLine',
        component: () => import('@/views/Library/add_line.vue')
      },
      {
        path: '/user',
        name: 'UserList',
        component: () => import('@/views/User/user.vue')
      },
      {
        path: '/add_smv',
        name: 'AddSMV',
        component: () => import('@/views/smv/add_smv.vue')
      },
      {
        path: '/edit/:itemName?',
        name: 'EditSMV',
        component: () => import('@/views/smv/edit_smv.vue')
      },
      {
        path: '/smv_list',
        name: 'SMVList',
        component: () => import('@/views/smv/smv_list.vue')
      },
      {
        path: '/Empolyee_Evaluation',
        name: 'EmpolyeeEvaluation',
        component: () => import('@/views/EmpolyeeEvaluation/Empolyee_Evaluation.vue')
      },
      {
        path: '/add_ob',
        name: 'AddOB',
        component: () => import('@/views/operationBreakdown/add_ob.vue')
      },
      {
        path: '/ob_list',
        name: 'OBList',
        component: () => import('@/views/operationBreakdown/ob_list.vue')
      },
      {
        path: '/edit_ob/:PO_No?',
        name: 'EditOB',
        component: () => import('@/views/operationBreakdown/edit_ob.vue')
      },
      {
        path: '/test',
        name: 'test',
        component: () => import('@/views/EmpolyeeEvaluation/test.vue')
      },
      {
        path: '/add_lbs',
        name: 'AddLbs',
        component: () => import('@/views/lbs/add_lbs.vue')
      },
      {
        path: '/npt_by_qr_code',
        name: 'NPTByQRCode',
        component: () => import('@/views/npt_QR_code/npt_by_qr_code.vue')
      },
      {
        path: '/add_problem',
        name: 'AddProblem',
        component: () => import('@/views/npt_QR_code/add_problem.vue')
      },
      {
        path: '/addMachine',
        name: 'AddMachine',
        component: () => import('@/views/machine_inventory/addMachine.vue')
      },
      {
        path: '/DailyCutting',
        name: 'DailyCutting',
        component: () => import('@/views/DailyReport/DailyCutting.vue')
      },
      {
        path: '/DailyInputReport',
        name: 'DailyInput',
        component: () => import('@/views/DailyReport/DailyInputReport.vue')
      },
      {
        path: '/DailySewingQcPass',
        name: 'DailySewingQcPass',
        component: () => import('@/views/DailyReport/DailySewingQcPass.vue')
      },
      {
        path: '/Add_MC_Line_Wise',
        name: 'AddMCLineWise',
        component: () => import('@/views/machine_inventory/Add_MC_Line_Wise.vue')
      }
    ]
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

export default router;