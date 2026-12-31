<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useToast } from 'vue-toast-notification';
import { dbAPI as cuttingAPI } from '@/services/DailyReport/DailyCuttingReport_api.js';
import { dbAPI as orderMasterAPI } from '@/services/OrderMaster.js';

const toast = useToast();

const STORAGE_KEY = 'mis_daily_cutting_header_v1';
const UID_SEQ_KEY = 'mis_daily_cutting_uid_seq_v1';

const normKey = (v) => String(v || '').trim().toLowerCase();

const formatDateDdMmYyyy = (value) => {
  const s = String(value || '').trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;

  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (dmyMatch) return s;

  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const parseDateSortKey = (dateStr) => {
  const s = String(dateStr || '').trim();
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (dmy) return Number(`${dmy[3]}${dmy[2]}${dmy[1]}`);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return Number(`${iso[1]}${iso[2]}${iso[3]}`);
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? 0 : t;
};

const nextLocalSeq = () => {
  const current = Number(localStorage.getItem(UID_SEQ_KEY) || 0) + 1;
  localStorage.setItem(UID_SEQ_KEY, String(current));
  return current;
};

const createUid = () =>
  crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${nextLocalSeq()}`;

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
  baseTtlCuttingQty: 0,
  status: 'Pending',
  remarks: ''
});

const report = reactive({
  reportDate: new Date().toISOString().slice(0, 10),
  section: 'Cutting-1',
  workingHours: 8,
  rows: [createEmptyRow()]
});

const poOrders = ref([]);
const isLoadingPos = ref(false);
const poLoadError = ref('');

const savedReports = ref([]);
const isSaving = ref(false);
const isMutatingRows = ref(false);

const chartSectionFilter = ref('ALL');
const hoveredBarIndex = ref(-1);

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
        return { styleNo, item: item || colorRows[0]?.item || '', colorRows };
      });
      return { poNo, styles };
    })
    .filter((po) => po.poNo);

const fetchOrderMasterPos = async ({ notify = false } = {}) => {
  isLoadingPos.value = true;
  poLoadError.value = '';
  try {
    const data = await orderMasterAPI.listPos();
    const orders = Array.isArray(data) ? data : data?.orders || data?.data || [];
    poOrders.value = normalizeOrders(orders);
    if (notify) toast.success(`Loaded ${poOrders.value.length} PO(s) from Order Master.`);
  } catch (err) {
    const msg = err?.message || 'Could not load POs from Order Master.';
    poLoadError.value = msg;
    toast.error(msg);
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
      if (Array.isArray(remote)) {
        savedReports.value = remote;
        persistLocal();
        return;
      }
    }
  } catch {
    // Fall back to local cache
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
  return Array.from(
    new Set(
      po.styles
        .filter((s) => !styleNo || s.styleNo === styleNo)
        .map((s) => s.item)
        .filter(Boolean)
    )
  );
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

const lookupLatestSavedTtlQty = (poNo, styleNo, item, factory, colorName) => {
  const kPo = normKey(poNo);
  const kStyle = normKey(styleNo);
  const kItem = normKey(item);
  const kFactory = normKey(factory);
  const kColor = normKey(colorName);
  if (!kPo || !kStyle || !kColor) return 0;

  let latestTtl = 0;
  let found = false;

  const reportsChronological = [...savedReports.value].reverse();
  for (const rep of reportsChronological) {
    for (const r of rep.rows || []) {
      const match =
        normKey(r.poNo) === kPo &&
        normKey(r.styleNo) === kStyle &&
        (!kItem || normKey(r.item) === kItem) &&
        (!kFactory || normKey(r.factory) === kFactory) &&
        normKey(r.colorName) === kColor;

      if (match) {
        const storedTtl = Number(r.ttlCuttingQty ?? r.TtlCuttingQty);
        if (Number.isFinite(storedTtl) && storedTtl > 0) {
          latestTtl = storedTtl;
        } else {
          latestTtl = (Number(r.prevCuttingQty) || 0) + (Number(r.dailyCuttingQty) || 0);
        }
        found = true;
      }
    }
  }
  return found ? latestTtl : 0;
};

const resetRowBase = (row) => {
  row.orderQty = 0;
  row.prevCuttingQty = 0;
  row.baseTtlCuttingQty = 0;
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

const isRowStrictlyBlank = (row) => isRowBlank(row) && !String(row?.remarks || '').trim();

const isRowMeaningful = (row) => !isRowBlank(row);

const ensureTrailingRow = () => {
  if (isMutatingRows.value) return;
  isMutatingRows.value = true;
  try {
    if (!Array.isArray(report.rows) || report.rows.length === 0) {
      report.rows = [createEmptyRow()];
      return;
    }
    while (
      report.rows.length > 1 &&
      isRowStrictlyBlank(report.rows[report.rows.length - 1]) &&
      isRowStrictlyBlank(report.rows[report.rows.length - 2])
    ) {
      report.rows.pop();
    }
    const last = report.rows[report.rows.length - 1];
    if (!isRowStrictlyBlank(last)) report.rows.push(createEmptyRow());
  } finally {
    isMutatingRows.value = false;
  }
};

const onStyleChange = (row) => {
  row.item = '';
  row.factory = '';
  row.colorName = '';
  resetRowBase(row);
  const items = getItemsForStyle(row.poNo, row.styleNo);
  if (items.length === 1) {
    row.item = items[0];
    onItemChange(row);
  }
};

const onItemChange = (row) => {
  row.factory = '';
  row.colorName = '';
  resetRowBase(row);
  const factories = getFactoriesForSelection(row.poNo, row.styleNo, row.item);
  if (factories.length === 1) {
    row.factory = factories[0];
    onFactoryChange(row);
  }
};

const onFactoryChange = (row) => {
  row.colorName = '';
  resetRowBase(row);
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

  const latestTtl = lookupLatestSavedTtlQty(
    row.poNo,
    row.styleNo,
    row.item,
    row.factory,
    row.colorName
  );
  row.prevCuttingQty = latestTtl;
  row.baseTtlCuttingQty = latestTtl;
};

const onPoChange = (row, rowIndex) => {
  row.styleNo = '';
  row.item = '';
  row.factory = '';
  row.colorName = '';
  resetRowBase(row);

  if (!row.poNo) {
    ensureTrailingRow();
    return;
  }

  const styles = getStylesForPo(row.poNo);
  if (styles.length === 1) {
    row.styleNo = styles[0];
    onStyleChange(row);
  }

  const nextRow = report.rows[rowIndex + 1];
  if (!isRowStrictlyBlank(nextRow)) {
    isMutatingRows.value = true;
    try {
      report.rows.splice(rowIndex + 1, 0, createEmptyRow());
    } finally {
      isMutatingRows.value = false;
      ensureTrailingRow();
    }
  } else {
    ensureTrailingRow();
  }
};

const addRowAfter = (rowIndex) => {
  const current = report.rows[rowIndex];
  isMutatingRows.value = true;
  try {
    report.rows.splice(rowIndex + 1, 0, createEmptyRow(current?.poNo ? { poNo: current.poNo } : null));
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

const getTtlCuttingQty = (row) => {
  const base = Number(row.baseTtlCuttingQty ?? row.prevCuttingQty) || 0;
  const currentDaily = Number(row.dailyCuttingQty) || 0;

  if (!row?.poNo || !row?.styleNo || !row?.colorName) {
    return base + currentDaily;
  }

  const rowIndex = report.rows.findIndex((r) => r.id === row.id);
  for (let i = rowIndex - 1; i >= 0; i--) {
    const prev = report.rows[i];
    if (
      normKey(prev.poNo) === normKey(row.poNo) &&
      normKey(prev.styleNo) === normKey(row.styleNo) &&
      normKey(prev.item) === normKey(row.item) &&
      normKey(prev.factory) === normKey(row.factory) &&
      normKey(prev.colorName) === normKey(row.colorName)
    ) {
      return getTtlCuttingQty(prev) + currentDaily;
    }
  }

  return base + currentDaily;
};

const getBalanceQty = (row) => getTtlCuttingQty(row) - (Number(row.orderQty) || 0);

const getRowCuttingPctValue = (row) => {
  const orderQty = Number(row.orderQty) || 0;
  if (!orderQty) return 0;
  return ((getTtlCuttingQty(row) - orderQty) / orderQty) * 100;
};

const getRowCuttingPct = (row) => `${getRowCuttingPctValue(row).toFixed(1)}%`;

const getRowStatus = (row) => {
  const orderQty = Number(row.orderQty) || 0;
  const ttlQty = getTtlCuttingQty(row);
  if (orderQty > 0 && ttlQty > orderQty) return 'Completed';
  return 'Pending';
};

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

const balanceQty = computed(() => totals.value.ttl - totals.value.order);
const cutProgressPct = computed(() => {
  if (!totals.value.order) return '0.0';
  return ((totals.value.ttl / totals.value.order) * 100).toFixed(1);
});
const totalVariancePct = computed(() => {
  if (!totals.value.order) return '0.0';
  return (((totals.value.ttl - totals.value.order) / totals.value.order) * 100).toFixed(1);
});

const sectionOptions = computed(() => {
  const set = new Set(['Cutting-1', 'Cutting-2']);
  for (const rep of savedReports.value) {
    if (rep.section) set.add(String(rep.section).trim());
  }
  return Array.from(set);
});

const dateWiseSeries = computed(() => {
  const byDate = new Map();

  for (const rep of savedReports.value) {
    const sec = String(rep.section || 'Cutting').trim();
    if (chartSectionFilter.value !== 'ALL' && sec !== chartSectionFilter.value) continue;

    const dateLabel = formatDateDdMmYyyy(rep.reportDate || rep.ReportDate || '');
    if (!dateLabel) continue;

    const repDaily = (rep.rows || []).reduce(
      (sum, r) => sum + (Number(r.dailyCuttingQty ?? r.DailyCuttingQty) || 0),
      0
    );
    const hrs = Number(rep.workingHours ?? rep.Working_Hrs) || 0;

    if (!byDate.has(dateLabel)) {
      byDate.set(dateLabel, {
        date: dateLabel,
        sortKey: parseDateSortKey(dateLabel),
        dailyCut: 0,
        hours: 0,
        entries: 0
      });
    }
    const item = byDate.get(dateLabel);
    item.dailyCut += repDaily;
    item.hours += hrs;
    item.entries += 1;
  }

  if (activeRows.value.length > 0) {
    const draftDate = formatDateDdMmYyyy(report.reportDate);
    if (chartSectionFilter.value === 'ALL' || report.section === chartSectionFilter.value) {
      if (!byDate.has(draftDate)) {
        byDate.set(draftDate, {
          date: draftDate,
          sortKey: parseDateSortKey(draftDate),
          dailyCut: 0,
          hours: 0,
          entries: 0,
          isDraft: true
        });
      }
      const item = byDate.get(draftDate);
      item.dailyCut += totals.value.daily;
      item.hours += Number(report.workingHours) || 0;
      item.isDraft = true;
    }
  }

  return Array.from(byDate.values())
    .sort((a, b) => a.sortKey - b.sortKey)
    .slice(-14);
});

const chartMaxVal = computed(() => {
  const max = dateWiseSeries.value.reduce((m, d) => Math.max(m, d.dailyCut), 0);
  return max > 0 ? max : 100;
});

const chartLayout = computed(() => {
  const series = dateWiseSeries.value;
  const width = Math.max(540, series.length * 56 + 70);
  const height = 210;
  const padLeft = 54;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const step = series.length ? plotW / series.length : plotW;
  const barW = Math.min(36, Math.max(14, step * 0.58));

  const bars = series.map((d, i) => {
    const ratio = d.dailyCut / chartMaxVal.value;
    const h = Math.round(ratio * plotH);
    const x = Math.round(padLeft + i * step + (step - barW) / 2);
    const y = padTop + (plotH - h);
    return {
      ...d,
      x,
      y,
      w: barW,
      h,
      cx: x + barW / 2
    };
  });

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    value: Math.round(chartMaxVal.value * t),
    y: Math.round(padTop + plotH * (1 - t))
  }));

  return { width, height, padLeft, padRight, padTop, padBottom, plotW, plotH, bars, ticks };
});

const focusCell = (tbody, rowIdx, colIdx) => {
  const tr = tbody?.children?.[rowIdx];
  if (!tr) return false;
  const td = tr.children?.[colIdx];
  const el = td?.querySelector('.cell-input:not(:disabled), .cell-select:not(:disabled)');
  if (!(el instanceof HTMLElement)) return false;
  el.focus();
  if (el instanceof HTMLInputElement && el.type === 'number') el.select();
  return true;
};

const handleGridKeydown = (e) => {
  const target = e.target;
  if (!(target instanceof HTMLElement) || !target.matches('.cell-input, .cell-select')) return;
  const td = target.closest('td');
  const tr = td?.parentElement;
  const tbody = tr?.parentElement;
  if (!td || !tr || !tbody) return;

  const colIdx = Array.from(tr.children).indexOf(td);
  const rowIdx = Array.from(tbody.children).indexOf(tr);
  const rowCount = tbody.children.length;
  const colCount = tr.children.length;

  if (e.key === 'Enter' || e.key === 'ArrowDown') {
    if (rowIdx + 1 < rowCount) {
      e.preventDefault();
      focusCell(tbody, rowIdx + 1, colIdx);
    }
    return;
  }

  if (e.key === 'ArrowUp') {
    if (rowIdx - 1 >= 0) {
      e.preventDefault();
      focusCell(tbody, rowIdx - 1, colIdx);
    }
    return;
  }

  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const dir = e.key === 'ArrowRight' ? 1 : -1;

    if (target instanceof HTMLInputElement && target.type === 'text') {
      const pos = target.selectionStart ?? 0;
      const end = target.selectionEnd ?? 0;
      const len = target.value.length;
      const atBoundary = dir === -1 ? pos === 0 && end === 0 : pos === len && end === len;
      if (!atBoundary) return;
    }

    e.preventDefault();
    for (let c = colIdx + dir; c >= 0 && c < colCount; c += dir) {
      if (focusCell(tbody, rowIdx, c)) return;
    }
    const nextRow = rowIdx + dir;
    if (nextRow >= 0 && nextRow < rowCount) {
      const startCol = dir === 1 ? 0 : colCount - 1;
      for (let c = startCol; c >= 0 && c < colCount; c += dir) {
        if (focusCell(tbody, nextRow, c)) return;
      }
    }
  }
};

const resetForm = ({ notify = true } = {}) => {
  report.rows = [createEmptyRow()];
  ensureTrailingRow();
  if (notify) toast.info('Cutting rows cleared.');
};

const saveReport = async () => {
  if (activeRows.value.length === 0) {
    toast.warning('Enter at least one cutting row before saving.');
    return;
  }
  const hours = Number(report.workingHours);
  if (!Number.isFinite(hours) || hours <= 0) {
    toast.warning('Enter valid Working Hours greater than 0.');
    return;
  }
  const invalidRow = activeRows.value.some(
    (r) => !r.poNo || !r.styleNo || !r.item || !r.factory || !r.colorName
  );
  if (invalidRow) {
    toast.warning('Select PO No, Style No, Item, Factory, and Color Name on every row.');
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
    prevCuttingQty: Number(r.baseTtlCuttingQty ?? r.prevCuttingQty) || 0,
    ttlCuttingQty: getTtlCuttingQty(r),
    balanceQty: getBalanceQty(r),
    cuttingPct: getRowCuttingPct(r),
    status: getRowStatus(r),
    remarks: String(r.remarks || '').trim()
  }));

  const payload = {
    id: createUid(),
    reportDate: formatDateDdMmYyyy(report.reportDate),
    section: report.section,
    workingHours: hours,
    createdAt: new Date().toISOString(),
    totals: { ...totals.value, balance: balanceQty.value },
    rows: rowsWithTotals
  };

  try {
    isSaving.value = true;
    const resData = await cuttingAPI.saveDailyCutting(payload);
    await fetchSavedReports();
    const uidNote = resData?.startReportUid ? ` (UID #${resData.startReportUid}+)` : '';
    toast.success(`Saved ${rowsWithTotals.length} rows to Google Sheet${uidNote}.`);
    resetForm({ notify: false });
  } catch (err) {
    toast.error(err?.message || 'Error saving cutting report to Google Sheet.');
  } finally {
    isSaving.value = false;
  }
};

const exportCsv = () => {
  if (activeRows.value.length === 0) {
    toast.warning('No active cutting rows to export.');
    return;
  }
  const formattedDate = formatDateDdMmYyyy(report.reportDate);
  const headers = [
    '#', 'Date', 'Section', 'Working Hours', 'PO No', 'Style No', 'Item', 'Factory',
    'Color Name', 'Daily Cutting Qty(pcs)', 'Order Qty (pcs)', 'Ttl Cutting Qty (pcs)',
    'Cutting Balance Qty(pcs)', 'Cutting(%)', 'Status', 'Remarks'
  ];
  const lines = [headers.join(',')];
  activeRows.value.forEach((r, idx) => {
    const vals = [
      idx + 1, formattedDate, report.section, report.workingHours ?? '', r.poNo, r.styleNo, r.item,
      r.factory, r.colorName, Number(r.dailyCuttingQty) || 0, Number(r.orderQty) || 0,
      getTtlCuttingQty(r), getBalanceQty(r), getRowCuttingPct(r), getRowStatus(r), r.remarks
    ].map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`);
    lines.push(vals.join(','));
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `daily-cutting-${formattedDate.replaceAll('/', '-')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast.info(`Exported ${activeRows.value.length} row(s) to CSV.`);
};

onMounted(async () => {
  ensureTrailingRow();
  await Promise.all([fetchSavedReports(), fetchOrderMasterPos()]);
});
</script>

<template>
  <div class="cut-page">
    <section class="cut-card">
      <div class="cut-topbar">
        <span class="topbar-title">Cutting Report · Daily Cutting Entry</span>
        <div class="kpi-strip">
          <span class="kpi-item">Daily Cut: <strong>{{ totals.daily.toLocaleString() }}</strong></span>
          <span class="kpi-item">Order Qty: <strong>{{ totals.order.toLocaleString() }}</strong></span>
          <span class="kpi-item">Ttl Cut: <strong>{{ totals.ttl.toLocaleString() }}</strong></span>
          <span class="kpi-item">Balance: <strong>{{ balanceQty.toLocaleString() }}</strong>
            ({{ cutProgressPct }}%)</span>
        </div>
      </div>

      <form class="cut-form" @submit.prevent="saveReport">
        <div class="meta-row">
          <fieldset class="field-box">
            <legend class="field-legend">Date *</legend>
            <input v-model="report.reportDate" type="date" class="ctrl" required />
          </fieldset>

          <fieldset class="field-box">
            <legend class="field-legend">Section</legend>
            <select v-model="report.section" class="ctrl">
              <option value="Cutting-1">Cutting-1</option>
              <option value="Cutting-2">Cutting-2</option>
            </select>
          </fieldset>

          <fieldset class="field-box field-box-sm">
            <legend class="field-legend">Working Hours *</legend>
            <input v-model.number="report.workingHours" type="number" min="0.5" step="0.5" placeholder="8.0"
              class="ctrl ctrl-num" required />
          </fieldset>

          <div class="meta-actions">
            <button type="button" class="btn btn-outline" :disabled="isLoadingPos"
              @click="fetchOrderMasterPos({ notify: true })">
              {{ isLoadingPos ? 'Loading POs...' : 'Reload POs' }}
            </button>
            <button type="button" class="btn btn-outline" @click="exportCsv">Export CSV</button>
          </div>
        </div>

        <div v-if="poLoadError" class="err-banner">{{ poLoadError }}</div>

        <div class="grid-wrap" @keydown="handleGridKeydown">
          <table class="cut-table">
            <colgroup>
              <col style="width: 40px" />
              <col style="width: 125px" />
              <col style="width: 120px" />
              <col style="width: 105px" />
              <col style="width: 110px" />
              <col style="width: 115px" />
              <col style="width: 110px" />
              <col style="width: 105px" />
              <col style="width: 115px" />
              <col style="width: 120px" />
              <col style="width: 85px" />
              <col style="width: 85px" />
              <col style="width: 150px" />
              <col style="width: 68px" />
            </colgroup>
            <thead>
              <tr>
                <th class="col-sl th-center">#</th>
                <th>PO No</th>
                <th>Style No</th>
                <th>Item</th>
                <th>Factory</th>
                <th>Color Name</th>
                <th class="th-num">Daily Cutting Qty(pcs)</th>
                <th class="th-num">Order Qty (pcs)</th>
                <th class="th-num">Ttl Cutting Qty (pcs)</th>
                <th class="th-num">Cutting Balance Qty(pcs)</th>
                <th class="th-num">Cutting(%)</th>
                <th class="th-center">Status</th>
                <th>Remarks</th>
                <th class="col-act th-center">Row</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, idx) in report.rows" :key="row.id">
                <td class="col-sl">{{ idx + 1 }}</td>
                <td>
                  <select v-model="row.poNo" class="cell-select" @change="onPoChange(row, idx)">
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
                    <option v-for="it in getItemsForStyle(row.poNo, row.styleNo)" :key="it" :value="it">
                      {{ it }}
                    </option>
                  </select>
                </td>
                <td>
                  <select v-model="row.factory" class="cell-select" :disabled="!row.item"
                    @change="onFactoryChange(row)">
                    <option value="">Select Factory</option>
                    <option v-for="f in getFactoriesForSelection(row.poNo, row.styleNo, row.item)" :key="f" :value="f">
                      {{ f }}
                    </option>
                  </select>
                </td>
                <td>
                  <select v-model="row.colorName" class="cell-select" :disabled="!row.factory"
                    @change="onColorChange(row)">
                    <option value="">Select Color</option>
                    <option v-for="c in getColorsForSelection(row.poNo, row.styleNo, row.item, row.factory)" :key="c"
                      :value="c">
                      {{ c }}
                    </option>
                  </select>
                </td>
                <td>
                  <input v-model.number="row.dailyCuttingQty" type="number" min="0" step="1" class="cell-input"
                    @wheel.prevent @focus="$event.target.select()" @input="ensureTrailingRow" />
                </td>
                <td>
                  <input v-model.number="row.orderQty" type="number" min="0" step="1" class="cell-input" @wheel.prevent
                    @focus="$event.target.select()" @input="ensureTrailingRow" />
                </td>
                <td class="text-right readonly-cell"
                  :title="`Last Saved Ttl: ${row.baseTtlCuttingQty} + Daily: ${row.dailyCuttingQty}`">
                  {{ getTtlCuttingQty(row).toLocaleString() }}
                </td>
                <td class="text-right readonly-cell">
                  {{ getBalanceQty(row).toLocaleString() }}
                </td>
                <td class="text-right readonly-cell" :class="{ 'pct-over': getRowCuttingPctValue(row) > 2 }">
                  {{ getRowCuttingPct(row) }}
                </td>
                <td class="text-center readonly-cell"
                  :class="getRowStatus(row) === 'Completed' ? 'status-done' : 'status-pending'">
                  {{ getRowStatus(row) }}
                </td>
                <td>
                  <input v-model="row.remarks" type="text" class="cell-input text-left" placeholder="Remarks"
                    @input="ensureTrailingRow" />
                </td>
                <td class="col-act row-acts">
                  <button type="button" class="mini-btn" title="Add 1 row below" @click="addRowAfter(idx)">+1</button>
                  <button type="button" class="mini-btn mini-del" :disabled="report.rows.length <= 1" title="Remove row"
                    @click="removeRow(idx)">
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
                <td class="text-right">{{ balanceQty.toLocaleString() }}</td>
                <td class="text-right" :class="{ 'pct-over': Number(totalVariancePct) > 2 }">{{ totalVariancePct }}%
                </td>
                <td colspan="3"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="action-bar">
          <div class="msg-wrap">
            <span>Rows: <strong>{{ activeRows.length }}</strong> · Hours:
              <strong>{{ report.workingHours ?? 0 }}</strong></span>
          </div>
          <div class="btns">
            <button type="button" class="btn btn-outline" @click="resetForm()">Clear</button>
            <button type="submit" class="btn btn-green" :disabled="isSaving">
              {{ isSaving ? 'Saving...' : 'Save Cutting Report' }}
            </button>
          </div>
        </div>
      </form>
    </section>

    <section class="cut-card">
      <div class="cut-topbar chart-topbar">
        <span class="topbar-title">Date-Wise Cutting Qty Bar Chart (Last 14 Dates)</span>
        <div class="chart-controls">
          <label class="chart-filter">
            Section:
            <select v-model="chartSectionFilter" class="chart-select">
              <option value="ALL">All Sections</option>
              <option v-for="sec in sectionOptions" :key="sec" :value="sec">{{ sec }}</option>
            </select>
          </label>
        </div>
      </div>

      <div class="chart-body">
        <div v-if="dateWiseSeries.length === 0" class="chart-empty">
          No saved or active cutting data available for the chart.
        </div>

        <div v-else class="chart-scroll">
          <svg :viewBox="`0 0 ${chartLayout.width} ${chartLayout.height}`" class="bar-svg" role="img"
            aria-label="Date-wise daily cutting quantity bar chart">
            <g v-for="t in chartLayout.ticks" :key="t.value">
              <line :x1="chartLayout.padLeft" :x2="chartLayout.width - chartLayout.padRight" :y1="t.y" :y2="t.y"
                stroke="#e2e8f0" stroke-dasharray="3 3" />
              <text :x="chartLayout.padLeft - 6" :y="t.y + 3" text-anchor="end" class="chart-axis-text">
                {{ t.value.toLocaleString() }}
              </text>
            </g>

            <line :x1="chartLayout.padLeft" :x2="chartLayout.width - chartLayout.padRight"
              :y1="chartLayout.padTop + chartLayout.plotH" :y2="chartLayout.padTop + chartLayout.plotH"
              stroke="#8fa3b8" />

            <g v-for="(bar, idx) in chartLayout.bars" :key="bar.date" @mouseenter="hoveredBarIndex = idx"
              @mouseleave="hoveredBarIndex = -1">
              <rect :x="bar.x" :y="bar.y" :width="bar.w" :height="Math.max(2, bar.h)"
                :fill="bar.isDraft ? '#16a34a' : hoveredBarIndex === idx ? '#14532d' : '#217346'"
                :stroke="bar.isDraft ? '#14532d' : 'none'" :stroke-dasharray="bar.isDraft ? '3 2' : 'none'" rx="1" />
              <text :x="bar.cx" :y="bar.y - 4" text-anchor="middle" class="chart-val-text">
                {{ bar.dailyCut.toLocaleString() }}
              </text>
              <text :x="bar.cx" :y="chartLayout.padTop + chartLayout.plotH + 14" text-anchor="middle"
                class="chart-date-text">
                {{ bar.date.slice(0, 5) }}
              </text>
              <text v-if="bar.hours > 0" :x="bar.cx" :y="chartLayout.padTop + chartLayout.plotH + 26"
                text-anchor="middle" class="chart-hrs-text">
                {{ bar.hours }}h
              </text>
              <title>
                {{ `${bar.date}: ${bar.dailyCut.toLocaleString()} pcs (${bar.hours} hrs)${bar.isDraft ? ' [Draft]' : ''}` }}
              </title>
            </g>
          </svg>
        </div>
      </div>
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
  gap: 8px 14px;
  padding: 6px 10px;
  background: #217346;
  color: #ffffff;
  font-weight: 700;
  font-size: 11.5px;
}

.topbar-title {
  white-space: nowrap;
}

.kpi-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  font-weight: 500;
  color: #dcfce7;
}

.kpi-item {
  white-space: nowrap;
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
  display: grid;
  grid-template-columns: repeat(3, minmax(150px, 190px)) auto;
  align-items: end;
  gap: 8px 10px;
}

.field-box {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.field-box-sm {
  max-width: 170px;
}

.field-legend {
  float: left;
  width: 100%;
  padding: 0;
  margin: 0;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: #334155;
  line-height: 1.2;
  white-space: nowrap;
}

.ctrl {
  width: 100%;
  height: 26px;
  padding: 0 7px;
  border: 1px solid #8fa3b8;
  background: #ffffff;
  font-size: 11.5px;
  box-sizing: border-box;
  font-variant-numeric: tabular-nums;
}

.ctrl-num {
  text-align: right;
}

.ctrl:focus {
  outline: 2px solid #217346;
  outline-offset: -1px;
}

.meta-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  height: 26px;
}

@media (max-width: 900px) {
  .meta-row {
    grid-template-columns: repeat(2, minmax(140px, 1fr));
  }

  .field-box-sm {
    max-width: none;
  }

  .meta-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}

.err-banner {
  padding: 5px 8px;
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #b91c1c;
  font-weight: 600;
}

.grid-wrap {
  height: 270px;
  overflow-y: scroll;
  overflow-x: scroll;
  scrollbar-gutter: stable both-edges;
  background: #ffffff;
  border: 1px solid #8fa3b8;
  scrollbar-width: thin;
  scrollbar-color: #64748b #e2e8f0;
}

.grid-wrap::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

.grid-wrap::-webkit-scrollbar-track {
  background: #e2e8f0;
}

.grid-wrap::-webkit-scrollbar-thumb {
  background: #8fa3b8;
  border: 2px solid #e2e8f0;
  border-radius: 2px;
}

.grid-wrap::-webkit-scrollbar-thumb:hover {
  background: #64748b;
}

.cut-table {
  width: 100%;
  min-width: 1380px;
  table-layout: fixed;
  border-collapse: collapse;
}

.cut-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 4px 6px;
  background: #d9e1f2;
  border: 1px solid #9bb0c6;
  font-size: 10.5px;
  text-transform: uppercase;
  text-align: left;
  vertical-align: middle;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cut-table thead th.th-num {
  text-align: right;
}

.cut-table thead th.th-center {
  text-align: center;
}

.cut-table thead th.col-sl,
.cut-table tbody td.col-sl,
.cut-table tfoot td:first-child {
  position: sticky;
  left: 0;
  z-index: 3;
}

.cut-table thead th.col-sl {
  z-index: 4;
}

.cut-table thead th.col-act,
.cut-table tbody td.col-act,
.cut-table tbody td.row-acts {
  position: sticky;
  right: 0;
  background: #ffffff;
  z-index: 3;
  box-shadow: -1px 0 0 #cbd5e1;
}

.cut-table thead th.col-act {
  background: #d9e1f2;
  z-index: 4;
}

.cut-table td {
  border: 1px solid #cbd5e1;
  height: 26px;
  padding: 0 4px;
  font-size: 11.5px;
  vertical-align: middle;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.col-sl {
  width: 40px;
  text-align: center;
  background: #e9eef5;
  font-weight: 700;
}

.col-act {
  width: 68px;
  text-align: center;
}

.row-acts {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 26px;
}

.mini-btn {
  height: 20px;
  min-width: 24px;
  padding: 0 4px;
  border: 1px solid #8fa3b8;
  background: #ffffff;
  color: #0f172a;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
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
  min-width: 0;
  height: 25px;
  border: none;
  background: transparent;
  padding: 0 4px;
  font-size: 11.5px;
  line-height: 25px;
  box-sizing: border-box;
  font-variant-numeric: tabular-nums;
}

.cell-input[type='number'] {
  text-align: right;
  -moz-appearance: textfield;
  appearance: textfield;
}

.cell-input[type='number']::-webkit-inner-spin-button,
.cell-input[type='number']::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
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

.pct-over {
  color: #b91c1c;
  background: #fef2f2;
  font-weight: 700;
}

.status-done {
  color: #15803d;
  background: #dcfce7;
  font-weight: 700;
}

.status-pending {
  color: #b45309;
  background: #fef3c7;
  font-weight: 700;
}

.total-row td {
  position: sticky;
  bottom: 0;
  z-index: 2;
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

.msg-wrap {
  font-size: 11px;
  color: #475569;
}

.btns {
  display: flex;
  gap: 6px;
  align-items: center;
}

.btn {
  height: 26px;
  padding: 0 12px;
  border: 1px solid #8fa3b8;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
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

.chart-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chart-filter {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 500;
  color: #dcfce7;
}

.chart-select {
  height: 22px;
  padding: 0 6px;
  border: 1px solid #8fa3b8;
  background: #ffffff;
  color: #0f172a;
  font-size: 11px;
}

.chart-body {
  padding: 8px;
  background: #f8fafc;
}

.chart-empty {
  padding: 20px;
  text-align: center;
  color: #64748b;
  font-size: 11.5px;
}

.chart-scroll {
  overflow-x: scroll;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  padding: 4px;
  scrollbar-width: thin;
  scrollbar-color: #64748b #e2e8f0;
}

.chart-scroll::-webkit-scrollbar {
  height: 10px;
}

.chart-scroll::-webkit-scrollbar-track {
  background: #e2e8f0;
}

.chart-scroll::-webkit-scrollbar-thumb {
  background: #8fa3b8;
  border: 2px solid #e2e8f0;
  border-radius: 2px;
}

.bar-svg {
  display: block;
  width: 100%;
  min-width: 540px;
  height: 180px;
}

.chart-axis-text,
.chart-date-text {
  font-size: 9.5px;
  fill: #475569;
  font-variant-numeric: tabular-nums;
}

.chart-val-text {
  font-size: 9.5px;
  font-weight: 700;
  fill: #14532d;
  font-variant-numeric: tabular-nums;
}

.chart-hrs-text {
  font-size: 8.5px;
  fill: #64748b;
  font-variant-numeric: tabular-nums;
}

.text-right {
  text-align: right;
}

.text-center {
  text-align: center;
}
</style>