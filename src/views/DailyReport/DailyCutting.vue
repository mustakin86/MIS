<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { dbAPI as cuttingAPI } from '@/services/DailyCuttingReport_api.js';
import { dbAPI as orderMasterAPI } from '@/services/OrderMaster.js';

const STORAGE_KEY = 'mis_daily_cutting_header_v1';
const APPS_SCRIPT_URL =
  import.meta.env.VITE_CUTTING_SCRIPT_URL ||
  import.meta.env.VITE_APPS_SCRIPT_URL ||
  '';

const STATUS_OPTIONS = ['Pending', 'In Progress', 'Completed', 'Hold'];

const createUid = () =>
  crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

const createEmptyRow = (prev = null) => ({
  id: createUid(),
  poNo: prev?.poNo || '',
  styleNo: '',
  item: '',
  factory: '',
  colorName: '',
  dailyCuttingQty: 0,
  orderQty: 0,
  prevCuttingQty: 0,
  status: 'Pending',
  remarks: ''
});

const report = reactive({
  reportDate: new Date().toISOString().slice(0, 10),
  section: 'Cutting',
  rows: [createEmptyRow()]
});

const poOrders = ref([]);
const isLoadingPos = ref(false);
const poLoadError = ref('');

const savedReports = ref([]);
const isSaving = ref(false);
const statusMessage = ref('');
const statusError = ref(false);
const isMutatingRows = ref(false);

const normalizeOrders = (rawOrders = []) =>
  rawOrders
    .map((po) => {
      const poNo = String(po.poNo || po.PO_No || '').trim();
      const styles = (Array.isArray(po.styles) ? po.styles : []).map((st) => {
        const styleNo = String(st.styleNo || st.Style_No || '').trim();
        const item = String(st.item || st.Item || '').trim();
        const colorRows = (Array.isArray(st.colorRows) ? st.colorRows : st.colors || []).map(
          (c) =>
            typeof c === 'string'
              ? { colorName: c, factoryName: '', qty: 0 }
              : {
                  colorName: String(c.colorName || c.ColorName || '').trim(),
                  factoryName: String(c.factoryName || c.FactoryName || '').trim(),
                  qty: Number(c.qty ?? c.orderQty ?? 0) || 0
                }
        );
        return {
          styleNo,
          item: item || colorRows[0]?.item || '',
          colorRows
        };
      });
      return { poNo, styles };
    })
    .filter((po) => po.poNo);

const fetchOrderMasterPos = async () => {
  isLoadingPos.value = true;
  poLoadError.value = '';
  try {
    let orders = [];
    if (typeof orderMasterAPI?.listPos === 'function') {
      const data = await orderMasterAPI.listPos();
      orders = Array.isArray(data) ? data : data?.orders || data?.data || [];
    } else if (typeof orderMasterAPI?.list === 'function') {
      const data = await orderMasterAPI.list();
      orders = Array.isArray(data) ? data : data?.orders || data?.data || [];
    } else if (APPS_SCRIPT_URL && !APPS_SCRIPT_URL.includes('YOUR_DEPLOYMENT_ID')) {
      const res = await fetch(`${APPS_SCRIPT_URL}?action=listPos`);
      if (!res.ok) throw new Error('Failed to fetch PO list from backend.');
      const data = await res.json();
      orders = Array.isArray(data?.orders) ? data.orders : [];
    }
    poOrders.value = normalizeOrders(orders);
  } catch (err) {
    poLoadError.value = err?.message || 'Could not load POs from Order Master.';
  } finally {
    isLoadingPos.value = false;
  }
};

const persistLocal = () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(savedReports.value));
};

const fetchSavedReports = async () => {
  try {
    if (typeof cuttingAPI?.listDailyCutting === 'function') {
      const remote = await cuttingAPI.listDailyCutting();
      if (Array.isArray(remote) && remote.length > 0) {
        savedReports.value = remote;
        persistLocal();
        return;
      }
    }
  } catch {
    // Fall back to local cache when offline or before first backend sync
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) savedReports.value = parsed;
    }
  } catch {
    savedReports.value = [];
  }
};

const poOptions = computed(() => {
  const set = new Set(poOrders.value.map((p) => p.poNo));
  for (const rep of savedReports.value) {
    for (const r of rep.rows || []) {
      if (r.poNo) set.add(String(r.poNo).trim());
    }
  }
  return Array.from(set).sort();
});

const getStylesForPo = (poNo) => {
  const po = poOrders.value.find((p) => p.poNo === poNo);
  if (!po) return [];
  return Array.from(new Set(po.styles.map((s) => s.styleNo).filter(Boolean)));
};

const getItemsForStyle = (poNo, styleNo) => {
  const po = poOrders.value.find((p) => p.poNo === poNo);
  if (!po) return [];
  const items = po.styles
    .filter((s) => !styleNo || s.styleNo === styleNo)
    .map((s) => s.item)
    .filter(Boolean);
  return Array.from(new Set(items));
};

const getFactoriesForSelection = (poNo, styleNo, item) => {
  const po = poOrders.value.find((p) => p.poNo === poNo);
  if (!po) return [];
  const factories = new Set();
  for (const st of po.styles) {
    if (styleNo && st.styleNo !== styleNo) continue;
    if (item && st.item && st.item !== item) continue;
    for (const cr of st.colorRows || []) {
      if (cr.factoryName) factories.add(cr.factoryName);
    }
  }
  return Array.from(factories);
};

const getColorsForSelection = (poNo, styleNo, item, factory) => {
  const po = poOrders.value.find((p) => p.poNo === poNo);
  if (!po) return [];
  const colors = new Set();
  for (const st of po.styles) {
    if (styleNo && st.styleNo !== styleNo) continue;
    if (item && st.item && st.item !== item) continue;
    for (const cr of st.colorRows || []) {
      if (factory && cr.factoryName && cr.factoryName !== factory) continue;
      if (cr.colorName) colors.add(cr.colorName);
    }
  }
  return Array.from(colors);
};

const lookupPrevCuttingQty = (poNo, styleNo, item, factory, colorName) => {
  let prev = 0;
  for (const rep of savedReports.value) {
    for (const r of rep.rows || []) {
      if (
        r.poNo === poNo &&
        r.styleNo === styleNo &&
        (!item || r.item === item) &&
        (!factory || r.factory === factory) &&
        (!colorName || r.colorName === colorName)
      ) {
        prev += Number(r.dailyCuttingQty) || 0;
      }
    }
  }
  return prev;
};

const isRowBlank = (row) =>
  !row ||
  (!String(row.poNo || '').trim() &&
    !String(row.styleNo || '').trim() &&
    !String(row.item || '').trim() &&
    !String(row.factory || '').trim() &&
    !String(row.colorName || '').trim() &&
    !(Number(row.dailyCuttingQty) > 0) &&
    !(Number(row.orderQty) > 0));

const isRowMeaningful = (row) => !isRowBlank(row);

const ensureTrailingRow = () => {
  if (isMutatingRows.value) return;
  const last = report.rows[report.rows.length - 1];
  if (!last) {
    report.rows.push(createEmptyRow());
    return;
  }
  if (isRowMeaningful(last)) {
    report.rows.push(createEmptyRow());
  }
};

const onStyleChange = (row) => {
  row.item = '';
  row.factory = '';
  row.colorName = '';
  row.orderQty = 0;
  row.prevCuttingQty = 0;

  const items = getItemsForStyle(row.poNo, row.styleNo);
  if (items.length === 1) {
    row.item = items[0];
    onItemChange(row);
  }
};

const onItemChange = (row) => {
  row.factory = '';
  row.colorName = '';
  row.orderQty = 0;
  row.prevCuttingQty = 0;

  const factories = getFactoriesForSelection(row.poNo, row.styleNo, row.item);
  if (factories.length === 1) {
    row.factory = factories[0];
    onFactoryChange(row);
  }
};

const onFactoryChange = (row) => {
  row.colorName = '';
  row.orderQty = 0;
  row.prevCuttingQty = 0;

  const colors = getColorsForSelection(row.poNo, row.styleNo, row.item, row.factory);
  if (colors.length === 1) {
    row.colorName = colors[0];
    onColorChange(row);
  }
};

const onColorChange = (row) => {
  const po = poOrders.value.find((p) => p.poNo === row.poNo);
  if (!po) return;
  const matched = po.styles
    .flatMap((st) =>
      (st.colorRows || []).map((cr) => ({
        styleNo: st.styleNo,
        item: st.item,
        factory: cr.factoryName,
        colorName: cr.colorName,
        qty: Number(cr.qty) || 0
      }))
    )
    .find(
      (c) =>
        (!row.styleNo || c.styleNo === row.styleNo) &&
        (!row.item || c.item === row.item) &&
        (!row.factory || c.factory === row.factory) &&
        c.colorName === row.colorName
    );
  if (matched) row.orderQty = matched.qty;
  row.prevCuttingQty = lookupPrevCuttingQty(
    row.poNo,
    row.styleNo,
    row.item,
    row.factory,
    row.colorName
  );
};

const onPoChange = (row, rowIndex) => {
  row.styleNo = '';
  row.item = '';
  row.factory = '';
  row.colorName = '';
  row.orderQty = 0;
  row.prevCuttingQty = 0;

  if (!row.poNo) return;

  const styles = getStylesForPo(row.poNo);
  if (styles.length === 1) {
    row.styleNo = styles[0];
    onStyleChange(row);
  }

  const nextRow = report.rows[rowIndex + 1];
  if (!isRowBlank(nextRow)) {
    isMutatingRows.value = true;
    try {
      report.rows.splice(rowIndex + 1, 0, createEmptyRow());
    } finally {
      isMutatingRows.value = false;
      ensureTrailingRow();
    }
  }
};

const addRowAfter = (rowIndex) => {
  const current = report.rows[rowIndex];
  isMutatingRows.value = true;
  try {
    report.rows.splice(
      rowIndex + 1,
      0,
      createEmptyRow(current?.poNo ? { poNo: current.poNo } : null)
    );
  } finally {
    isMutatingRows.value = false;
    ensureTrailingRow();
  }
};

const removeRow = (rowIndex) => {
  if (report.rows.length <= 1) return;
  report.rows.splice(rowIndex, 1);
  ensureTrailingRow();
};

const getTtlCuttingQty = (row) =>
  (Number(row.prevCuttingQty) || 0) + (Number(row.dailyCuttingQty) || 0);

const activeRows = computed(() => report.rows.filter(isRowMeaningful));

const totals = computed(() =>
  activeRows.value.reduce(
    (acc, r) => {
      acc.daily += Number(r.dailyCuttingQty) || 0;
      acc.order += Number(r.orderQty) || 0;
      acc.ttl += getTtlCuttingQty(r);
      return acc;
    },
    { daily: 0, order: 0, ttl: 0 }
  )
);

const balanceQty = computed(() => totals.value.order - totals.value.ttl);
const cutProgressPct = computed(() => {
  if (!totals.value.order) return '0.0';
  return ((totals.value.ttl / totals.value.order) * 100).toFixed(1);
});

const handleGridKeydown = (e) => {
  const target = e.target;
  if (!(target instanceof HTMLElement) || !target.matches('.cell-input, .cell-select')) return;

  const td = target.closest('td');
  const tr = td?.parentElement;
  const tbody = tr?.parentElement;
  if (!td || !tr || !tbody) return;

  const colIdx = Array.from(tr.children).indexOf(td);
  const rowIdx = Array.from(tbody.children).indexOf(tr);

  let nextRowIdx = rowIdx;
  if (e.key === 'Enter' || e.key === 'ArrowDown') nextRowIdx = rowIdx + 1;
  else if (e.key === 'ArrowUp') nextRowIdx = rowIdx - 1;
  else return;

  const nextEl = tbody.children[nextRowIdx]?.children[colIdx]?.querySelector(
    '.cell-input, .cell-select'
  );
  if (nextEl instanceof HTMLElement) {
    e.preventDefault();
    nextEl.focus();
    if (nextEl instanceof HTMLInputElement && nextEl.type === 'number') {
      nextEl.select();
    }
  }
};

const resetForm = () => {
  report.rows = [createEmptyRow()];
};

const saveReport = async () => {
  statusMessage.value = '';
  statusError.value = false;

  if (activeRows.value.length === 0) {
    statusError.value = true;
    statusMessage.value = 'Enter at least one cutting row before saving.';
    return;
  }

  const invalidRow = activeRows.value.some(
    (r) => !r.poNo || !r.styleNo || !r.item || !r.factory || !r.colorName
  );
  if (invalidRow) {
    statusError.value = true;
    statusMessage.value = 'Select PO No, Style No, Item, Factory, and Color Name on every row.';
    return;
  }

  const rowsWithTotals = activeRows.value.map((r) => ({
    id: r.id,
    poNo: r.poNo,
    styleNo: r.styleNo,
    item: r.item,
    factory: r.factory,
    colorName: r.colorName,
    dailyCuttingQty: Number(r.dailyCuttingQty) || 0,
    orderQty: Number(r.orderQty) || 0,
    prevCuttingQty: Number(r.prevCuttingQty) || 0,
    ttlCuttingQty: getTtlCuttingQty(r),
    status: r.status || 'Pending',
    remarks: String(r.remarks || '').trim()
  }));

  const payload = {
    id: createUid(),
    reportDate: report.reportDate,
    section: report.section,
    totals: { ...totals.value, balance: balanceQty.value },
    rows: rowsWithTotals
  };

  try {
    isSaving.value = true;

    if (typeof cuttingAPI?.saveDailyCutting === 'function') {
      await cuttingAPI.saveDailyCutting(payload);
    } else if (APPS_SCRIPT_URL && !APPS_SCRIPT_URL.includes('YOUR_DEPLOYMENT_ID')) {
      const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'saveDailyCutting', payload })
      });
      if (!res.ok) throw new Error('Failed to sync cutting report to backend.');
      const data = await res.json();
      if (!data?.ok && !data?.success) throw new Error(data?.error || 'Invalid action');
    }

    savedReports.value.unshift(payload);
    persistLocal();
    statusMessage.value = `Saved ${rowsWithTotals.length} rows (${totals.value.daily.toLocaleString()} daily pcs).`;
    resetForm();
  } catch (err) {
    statusError.value = true;
    statusMessage.value = err?.message || 'Error saving cutting report.';
  } finally {
    isSaving.value = false;
  }
};

const exportCsv = () => {
  const headers = [
    '#', 'Date', 'Section', 'PO No', 'Style No', 'Item', 'Factory',
    'Color Name', 'Daily Cutting Qty', 'Order Qty', 'Ttl Cutting Qty', 'Status', 'Remarks'
  ];
  const lines = [headers.join(',')];

  activeRows.value.forEach((r, idx) => {
    const vals = [
      idx + 1, report.reportDate, report.section, r.poNo, r.styleNo, r.item,
      r.factory, r.colorName, Number(r.dailyCuttingQty) || 0, Number(r.orderQty) || 0,
      getTtlCuttingQty(r), r.status, r.remarks
    ].map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`);
    lines.push(vals.join(','));
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `daily-cutting-${report.reportDate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

onMounted(async () => {
  await Promise.all([fetchSavedReports(), fetchOrderMasterPos()]);
});
</script>

<template>
  <div class="cut-page">
    <section class="cut-card">
      <div class="cut-topbar">
        <span>Cutting Report · Daily Cutting Entry</span>
        <div class="kpi-strip">
          <span>Daily Cut: <strong>{{ totals.daily.toLocaleString() }}</strong></span>
          <span>Order Qty: <strong>{{ totals.order.toLocaleString() }}</strong></span>
          <span>Ttl Cut: <strong>{{ totals.ttl.toLocaleString() }}</strong></span>
          <span>Balance: <strong>{{ balanceQty.toLocaleString() }}</strong> ({{ cutProgressPct }}%)</span>
        </div>
      </div>

      <form class="cut-form" @submit.prevent="saveReport">
        <div class="meta-row">
          <label class="field">
            <span>Date *</span>
            <input v-model="report.reportDate" type="date" class="ctrl" required />
          </label>
          <label class="field">
            <span>Section</span>
            <select v-model="report.section" class="ctrl">
              <option value="Cutting">Cutting</option>
            </select>
          </label>
          <div class="field align-end">
            <button type="button" class="btn btn-outline" :disabled="isLoadingPos" @click="fetchOrderMasterPos">
              {{ isLoadingPos ? 'Loading POs...' : 'Reload POs' }}
            </button>
          </div>
          <button type="button" class="btn btn-outline" @click="exportCsv">Export CSV</button>
        </div>

        <div v-if="poLoadError" class="err-banner">{{ poLoadError }}</div>

        <div class="grid-wrap" @keydown="handleGridKeydown">
          <table class="cut-table">
            <thead>
              <tr>
                <th class="col-sl">#</th>
                <th>PO No</th>
                <th>Style No</th>
                <th>Item</th>
                <th>Factory</th>
                <th>Color Name</th>
                <th>Daily Cutting Qty</th>
                <th>Order Qty</th>
                <th>Ttl Cutting Qty</th>
                <th>Status</th>
                <th>Remarks</th>
                <th class="col-act">Row</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, idx) in report.rows" :key="row.id">
                <td class="col-sl">{{ idx + 1 }}</td>
                <td>
                  <select
                    v-model="row.poNo"
                    class="cell-select"
                    @change="onPoChange(row, idx); ensureTrailingRow();"
                  >
                    <option value="">{{ isLoadingPos ? 'Loading...' : 'Select PO No' }}</option>
                    <option v-for="po in poOptions" :key="po" :value="po">{{ po }}</option>
                  </select>
                </td>
                <td>
                  <select v-model="row.styleNo" class="cell-select" :disabled="!row.poNo" @change="onStyleChange(row)">
                    <option value="">Select Style</option>
                    <option v-for="st in getStylesForPo(row.poNo)" :key="st" :value="st">{{ st }}</option>
                  </select>
                </td>
                <td>
                  <select v-model="row.item" class="cell-select" :disabled="!row.styleNo" @change="onItemChange(row)">
                    <option value="">Select Item</option>
                    <option v-for="it in getItemsForStyle(row.poNo, row.styleNo)" :key="it" :value="it">{{ it }}</option>
                  </select>
                </td>
                <td>
                  <select v-model="row.factory" class="cell-select" :disabled="!row.item" @change="onFactoryChange(row)">
                    <option value="">Select Factory</option>
                    <option v-for="f in getFactoriesForSelection(row.poNo, row.styleNo, row.item)" :key="f" :value="f">
                      {{ f }}
                    </option>
                  </select>
                </td>
                <td>
                  <select v-model="row.colorName" class="cell-select" :disabled="!row.factory" @change="onColorChange(row)">
                    <option value="">Select Color</option>
                    <option
                      v-for="c in getColorsForSelection(row.poNo, row.styleNo, row.item, row.factory)"
                      :key="c"
                      :value="c"
                    >
                      {{ c }}
                    </option>
                  </select>
                </td>
                <td>
                  <input
                    v-model.number="row.dailyCuttingQty"
                    type="number"
                    min="0"
                    step="1"
                    class="cell-input"
                    @focus="$event.target.select()"
                    @input="ensureTrailingRow"
                  />
                </td>
                <td>
                  <input
                    v-model.number="row.orderQty"
                    type="number"
                    min="0"
                    step="1"
                    class="cell-input"
                    @focus="$event.target.select()"
                    @input="ensureTrailingRow"
                  />
                </td>
                <td class="text-right readonly-cell" :title="`Prev Cut: ${row.prevCuttingQty} + Daily: ${row.dailyCuttingQty}`">
                  {{ getTtlCuttingQty(row).toLocaleString() }}
                </td>
                <td>
                  <select v-model="row.status" class="cell-select">
                    <option v-for="st in STATUS_OPTIONS" :key="st" :value="st">{{ st }}</option>
                  </select>
                </td>
                <td>
                  <input v-model="row.remarks" type="text" class="cell-input text-left" placeholder="Remarks" />
                </td>
                <td class="text-center row-acts">
                  <button type="button" class="mini-btn" title="Add 1 row below" @click="addRowAfter(idx)">+1</button>
                  <button
                    type="button"
                    class="mini-btn mini-del"
                    :disabled="report.rows.length <= 1"
                    title="Remove row"
                    @click="removeRow(idx)"
                  >
                    ×
                  </button>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td colspan="6" class="text-right">TOTAL</td>
                <td class="text-right">{{ totals.daily.toLocaleString() }}</td>
                <td class="text-right">{{ totals.order.toLocaleString() }}</td>
                <td class="text-right">{{ totals.ttl.toLocaleString() }}</td>
                <td colspan="3"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="action-bar">
          <div class="msg-wrap">
            <span v-if="statusMessage" :class="statusError ? 'err' : 'ok'">{{ statusMessage }}</span>
          </div>
          <div class="btns">
            <button type="button" class="btn btn-outline" @click="resetForm">Clear</button>
            <button type="submit" class="btn btn-green" :disabled="isSaving">
              {{ isSaving ? 'Saving...' : 'Save Cutting Report' }}
            </button>
          </div>
        </div>
      </form>
    </section>
  </div>
</template>

<style scoped>
.cut-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
  font-size: 12px;
  color: #0f172a;
}

.cut-card {
  background: #ffffff;
  border: 1px solid #8fa3b8;
}

.cut-topbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  background: #217346;
  color: #ffffff;
  font-weight: 700;
  font-size: 11.5px;
}

.kpi-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-weight: 500;
  color: #dcfce7;
}

.kpi-strip strong {
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}

.cut-form {
  padding: 8px;
  background: #f3f6f9;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 170px;
}

.field.align-end {
  justify-content: flex-end;
}

.field span {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: #334155;
}

.ctrl {
  height: 26px;
  padding: 0 6px;
  border: 1px solid #8fa3b8;
  background: #ffffff;
  font-size: 11.5px;
  box-sizing: border-box;
}

.ctrl:focus {
  outline: 2px solid #217346;
  outline-offset: -1px;
}

.err-banner {
  padding: 5px 8px;
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #b91c1c;
  font-weight: 600;
}

.grid-wrap {
  max-height: 420px;
  overflow: auto;
  scrollbar-gutter: stable;
  background: #ffffff;
  border: 1px solid #8fa3b8;
  scrollbar-width: thin;
  scrollbar-color: #8fa3b8 #eef2f6;
}

.cut-table {
  width: 100%;
  border-collapse: collapse;
}

.cut-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 5px 6px;
  background: #d9e1f2;
  border: 1px solid #9bb0c6;
  font-size: 10.5px;
  text-transform: uppercase;
  white-space: nowrap;
}

.cut-table td {
  border: 1px solid #cbd5e1;
  height: 26px;
  padding: 0 4px;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.col-sl {
  width: 36px;
  text-align: center;
  background: #e9eef5;
  font-weight: 700;
}

.col-act {
  width: 62px;
}

.row-acts {
  white-space: nowrap;
}

.mini-btn {
  height: 20px;
  min-width: 22px;
  padding: 0 4px;
  border: 1px solid #8fa3b8;
  background: #ffffff;
  color: #0f172a;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  margin-right: 2px;
}

.mini-del {
  border-color: #fca5a5;
  background: #fef2f2;
  color: #b91c1c;
}

.mini-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.cell-input,
.cell-select {
  width: 100%;
  min-width: 105px;
  height: 25px;
  border: none;
  background: transparent;
  padding: 0 4px;
  font-size: 11.5px;
  text-align: right;
  box-sizing: border-box;
}

.cell-input.text-left,
.cell-select {
  text-align: left;
}

.cell-select:disabled {
  color: #94a3b8;
  background: #f8fafc;
}

.cell-input:focus,
.cell-select:focus {
  outline: 2px solid #217346;
  outline-offset: -2px;
  background: #f0fdf4;
}

.readonly-cell {
  background: #f8fafc;
  font-weight: 600;
  color: #14532d;
}

.total-row td {
  position: sticky;
  bottom: 0;
  background: #e2efda;
  border-top: 1.5px solid #217346;
  font-weight: 700;
  color: #14532d;
}

.action-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.btns {
  display: flex;
  gap: 6px;
  align-items: center;
}

.msg-wrap {
  font-weight: 700;
}

.ok {
  color: #15803d;
}

.err {
  color: #dc2626;
}

.btn {
  height: 27px;
  padding: 0 11px;
  border: 1px solid #8fa3b8;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.btn-outline {
  background: #ffffff;
  color: #0f172a;
}

.btn-green {
  background: #217346;
  border-color: #185734;
  color: #ffffff;
}

.text-right {
  text-align: right;
}

.text-center {
  text-align: center;
}
</style>