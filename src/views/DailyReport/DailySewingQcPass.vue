<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useToast } from 'vue-toast-notification';
import * as unitLineModule from '@/services/unit_line_api.js';
import { dbAPI as cuttingAPI } from '@/services/DailyReport/DailyCuttingReport_api.js';
import { dbAPI as inputAPI } from '@/services/DailyReport/DailyInputReport_api.js';
import { dbAPI as sewingAPI } from '@/services/DailyReport/DailySewingReport_api.js';
import { dbAPI as orderMasterAPI } from '@/services/OrderMaster.js';

const toast = useToast();
const STORAGE_KEY = 'mis_daily_sewing_header_v1';
const INPUT_STORAGE_KEY = 'mis_daily_input_header_v1';
const CUTTING_STORAGE_KEY = 'mis_daily_cutting_header_v1';
const UID_SEQ_KEY = 'mis_daily_sewing_uid_seq_v1';

const normKey = (v) => String(v || '').trim().toLowerCase();

const makeSkuKey = (poNo, styleNo, item, factory, colorName) =>
  [
    normKey(poNo),
    normKey(styleNo),
    normKey(item),
    normKey(factory),
    normKey(colorName)
  ].join('|');

const todayLocalIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseIsoLocalDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};

const formatDateDdMmYyyy = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const dd = String(value.getDate()).padStart(2, '0');
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const yyyy = value.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  const s = String(value || '').trim();
  if (!s) return '';

  const isoMatch = /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/.exec(s);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
  }

  const partsMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
  if (partsMatch) {
    const a = Number(partsMatch[1]);
    const b = Number(partsMatch[2]);
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${partsMatch[3]}`;
  }

  const localIsoDate = parseIsoLocalDate(s);
  if (localIsoDate) {
    return formatDateDdMmYyyy(localIsoDate);
  }

  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const normalizeDateKey = (value) => {
  const formatted = formatDateDdMmYyyy(value);
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(formatted);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(value || '').trim();
};

const parseFlexibleTimestamp = (val) => {
  const s = String(val || '').trim();
  if (!s) return 0;
  const key = normalizeDateKey(s);
  const localD = parseIsoLocalDate(key);
  if (localD) return localD.getTime();
  const ts = new Date(s).getTime();
  return Number.isNaN(ts) ? 0 : ts;
};

const parseReportDateTimestamp = (rep) => {
  const dayTs = parseFlexibleTimestamp(rep?.reportDate || rep?.ReportDate || rep?.Report_Date || rep?.date || rep?.Date || '');
  const createdTs = parseFlexibleTimestamp(rep?.createdAt || rep?.CreatedAt || '');
  return dayTs * 1e6 + (createdTs % 1e6);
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
  lineNo: prev?.lineNo || '',
  poNo: prev?.poNo || '',
  styleNo: '',
  item: '',
  factory: '',
  colorName: '',
  dailySewingQty: 0,
  orderQty: 0,
  prevSewingQty: 0,
  baseTtlSewingQty: 0,
  status: 'Pending',
  remarks: ''
});

const report = reactive({
  reportDate: todayLocalIso(),
  section: 'Sewing',
  rows: [createEmptyRow()]
});

const lineOptions = ref([]);
const isLoadingLines = ref(false);
const lineLoadError = ref('');

const poOrders = ref([]);
const isLoadingPos = ref(false);
const poLoadError = ref('');

const savedSewingReports = ref([]);
const savedInputReports = ref([]);
const savedCuttingReports = ref([]);
const isSaving = ref(false);
const dayWiseFetchError = ref('');

const showDayWiseModal = ref(false);
const dayWiseDate = ref(todayLocalIso());
const showAllDatesInModal = ref(false);
const isLoadingDayWise = ref(false);
const dayWiseEditableRows = ref([]);
const dayWiseOriginalMap = ref(new Map());
const dirtyDayWiseIds = ref(new Set());
const isUpdatingDayWise = ref(false);
const isMutatingRows = ref(false);

const hasCallableMethod = (obj, names) => {
  if (!obj || typeof obj !== 'object') return null;
  for (const name of names) {
    if (typeof obj[name] === 'function') {
      return obj[name].bind(obj);
    }
  }
  return null;
};

const extractArray = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.reports)) return res.reports;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.rows)) return res.rows;
  if (Array.isArray(res?.items)) return res.items;
  return [];
};

const normalizeReportDate = (rep) =>
  rep?.reportDate || rep?.ReportDate || rep?.Report_Date || rep?.date || rep?.Date || '';

const groupFlatRowsByDate = (flatRows = []) => {
  const byDate = new Map();
  for (const r of flatRows) {
    const rawDate = normalizeReportDate(r);
    const dateKey = normalizeDateKey(rawDate);
    if (!dateKey) continue;
    if (!byDate.has(dateKey)) {
      byDate.set(dateKey, {
        id: `rep-${dateKey}`,
        reportDate: formatDateDdMmYyyy(dateKey),
        rows: []
      });
    }
    byDate.get(dateKey).rows.push(r);
  }
  return Array.from(byDate.values());
};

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

const normalizeLines = (rawLines = []) => {
  const list = Array.isArray(rawLines)
    ? rawLines
    : rawLines?.lines ||
    rawLines?.data ||
    rawLines?.rows ||
    rawLines?.items ||
    rawLines?.records ||
    rawLines?.unitLines ||
    [];
  const names = list
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      return String(item?.Line_No ?? item?.lineNo ?? '').trim();
    })
    .filter(Boolean);
  return Array.from(new Set(names)).sort();
};

const resolveLineApiTarget = () => {
  const candidates = [
    unitLineModule?.dbAPI,
    unitLineModule?.default,
    unitLineModule?.unitLineAPI,
    unitLineModule
  ].filter((obj) => obj && typeof obj === 'object');

  const preferredMethods = [
    'listUnitLines',
    'listLines',
    'getUnitLines',
    'getLines',
    'getAllLines',
    'fetchLines',
    'readLines',
    'getAll',
    'list'
  ];

  for (const api of candidates) {
    for (const methodName of preferredMethods) {
      if (typeof api[methodName] === 'function') {
        return { fn: api[methodName].bind(api), api, methodName };
      }
    }
    const fallbackName = Object.keys(api).find(
      (k) => typeof api[k] === 'function' && /^(list|get|fetch|read)/i.test(k)
    );
    if (fallbackName) {
      return { fn: api[fallbackName].bind(api), api, methodName: fallbackName };
    }
  }

  return { fn: null, api: candidates[0] || null, methodName: '' };
};

const fetchUnitLines = async () => {
  isLoadingLines.value = true;
  lineLoadError.value = '';
  try {
    const { fn, api, methodName } = resolveLineApiTarget();
    if (typeof fn !== 'function') {
      const moduleKeys = Object.keys(unitLineModule || {}).join(', ') || 'none';
      const apiKeys = api ? Object.keys(api).join(', ') || 'none' : 'none';
      lineLoadError.value = `Unit Line API list method not found. (module: ${moduleKeys}; api: ${apiKeys})`;
      return;
    }
    const res = await fn();
    lineOptions.value = normalizeLines(res);
    if (lineOptions.value.length === 0 && methodName) {
      lineLoadError.value = `Unit Line API (${methodName}) returned no Line_No values.`;
    }
  } catch (err) {
    const msg = err?.message || 'Could not load Line No from Unit Line API.';
    lineLoadError.value = msg;
    toast.error(msg);
  } finally {
    isLoadingLines.value = false;
  }
};

const fetchOrderMasterPos = async ({ notify = false } = {}) => {
  isLoadingPos.value = true;
  poLoadError.value = '';
  try {
    const listPosFn = hasCallableMethod(orderMasterAPI, ['listPos', 'list', 'getAll']);
    if (!listPosFn) throw new Error('Order Master API list method is not configured.');
    const data = await listPosFn();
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

const persistLocal = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
};

const readLocalArray = (key) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const fetchSavedSewingReports = async ({ forceRemote = false, filterDate = '' } = {}) => {
  dayWiseFetchError.value = '';
  const localCache = readLocalArray(STORAGE_KEY);
  try {
    const byDateFn = hasCallableMethod(sewingAPI, [
      'listDailySewingByDate',
      'getDailySewingByDate',
      'getByDate'
    ]);
    const listFn = hasCallableMethod(sewingAPI, [
      'listDailySewing',
      'listDailySewingReport',
      'getDailySewing',
      'list'
    ]);

    let raw = null;
    if (filterDate && byDateFn) {
      raw = await byDateFn(filterDate);
    } else if (listFn) {
      raw = await listFn();
    }

    if (raw && raw.ok === false && raw.error) {
      dayWiseFetchError.value = String(raw.error);
    }

    const remote = extractArray(raw);
    if (remote.length === 0 && raw) {
      console.warn('[DailySewingReport] listDailySewing returned empty array:', raw);
    }

    if (Array.isArray(raw) || remote.length > 0 || forceRemote) {
      const normalized =
        remote.length > 0 && !Array.isArray(remote[0]?.rows)
          ? groupFlatRowsByDate(remote)
          : remote;

      if (normalized.length > 0 || !localCache.length || filterDate) {
        savedSewingReports.value = normalized;
        if (!filterDate) persistLocal(STORAGE_KEY, normalized);
      } else {
        savedSewingReports.value = localCache;
      }
      return;
    }
  } catch (err) {
    dayWiseFetchError.value = err?.message || 'Failed to fetch sewing reports from API.';
    toast.warning(dayWiseFetchError.value);
  }
  savedSewingReports.value = localCache;
};

const fetchSavedInputReports = async () => {
  const localCache = readLocalArray(INPUT_STORAGE_KEY);
  try {
    const fn = hasCallableMethod(inputAPI, ['listDailyInput', 'list']);
    if (fn) {
      const raw = await fn();
      const remote = extractArray(raw);
      if (Array.isArray(raw) || remote.length > 0) {
        const normalized =
          remote.length > 0 && !Array.isArray(remote[0]?.rows)
            ? groupFlatRowsByDate(remote)
            : remote;
        savedInputReports.value = normalized;
        persistLocal(INPUT_STORAGE_KEY, normalized);
        return;
      }
    }
  } catch {
    // Fallback to local cache
  }
  savedInputReports.value = localCache;
};

const fetchSavedCuttingReports = async () => {
  const localCache = readLocalArray(CUTTING_STORAGE_KEY);
  try {
    const fn = hasCallableMethod(cuttingAPI, ['listDailyCutting', 'list']);
    if (fn) {
      const raw = await fn();
      const remote = extractArray(raw);
      if (Array.isArray(raw) || remote.length > 0) {
        const normalized =
          remote.length > 0 && !Array.isArray(remote[0]?.rows)
            ? groupFlatRowsByDate(remote)
            : remote;
        savedCuttingReports.value = normalized;
        persistLocal(CUTTING_STORAGE_KEY, normalized);
        return;
      }
    }
  } catch {
    // Fallback to local cache
  }
  savedCuttingReports.value = localCache;
};

const latestSavedInputMap = computed(() => {
  const map = new Map();
  const sorted = [...savedInputReports.value].sort(
    (a, b) => parseReportDateTimestamp(a) - parseReportDateTimestamp(b)
  );
  for (const rep of sorted) {
    for (const r of rep.rows || []) {
      const kPo = normKey(r.poNo || r.PO_No || r.PoNo);
      const kStyle = normKey(r.styleNo || r.Style_No || r.StyleNo);
      const kColor = normKey(r.colorName || r.ColorName);
      if (!kPo || !kStyle || !kColor) continue;
      const fullKey = makeSkuKey(r.poNo || r.PO_No || r.PoNo, r.styleNo || r.Style_No || r.StyleNo, r.item || r.Item, r.factory || r.Factory, r.colorName || r.ColorName);
      const fallbackKey = makeSkuKey(r.poNo || r.PO_No || r.PoNo, r.styleNo || r.Style_No || r.StyleNo, '', '', r.colorName || r.ColorName);
      const storedTtl = Number(r.ttlInputQty ?? r.TtlInputQty);
      const ttl = Number.isFinite(storedTtl) && storedTtl > 0
        ? storedTtl
        : (Number(r.prevInputQty) || 0) + (Number(r.dailyInputQty) || 0);
      map.set(fullKey, ttl);
      if (!map.has(fallbackKey) || (normKey(r.item || r.Item) && normKey(r.factory || r.Factory))) {
        map.set(fallbackKey, ttl);
      }
    }
  }
  return map;
});

const latestSavedCuttingMap = computed(() => {
  const map = new Map();
  const sorted = [...savedCuttingReports.value].sort(
    (a, b) => parseReportDateTimestamp(a) - parseReportDateTimestamp(b)
  );
  for (const rep of sorted) {
    for (const r of rep.rows || []) {
      const kPo = normKey(r.poNo || r.PO_No || r.PoNo);
      const kStyle = normKey(r.styleNo || r.Style_No || r.StyleNo);
      const kColor = normKey(r.colorName || r.ColorName);
      if (!kPo || !kStyle || !kColor) continue;
      const fullKey = makeSkuKey(r.poNo || r.PO_No || r.PoNo, r.styleNo || r.Style_No || r.StyleNo, r.item || r.Item, r.factory || r.Factory, r.colorName || r.ColorName);
      const fallbackKey = makeSkuKey(r.poNo || r.PO_No || r.PoNo, r.styleNo || r.Style_No || r.StyleNo, '', '', r.colorName || r.ColorName);
      const storedCut = Number(r.ttlCuttingQty ?? r.TtlCuttingQty);
      const cut = Number.isFinite(storedCut) && storedCut > 0
        ? storedCut
        : (Number(r.prevCuttingQty) || 0) + (Number(r.dailyCuttingQty) || 0);
      map.set(fullKey, cut);
      if (!map.has(fallbackKey) || (normKey(r.item || r.Item) && normKey(r.factory || r.Factory))) {
        map.set(fallbackKey, cut);
      }
    }
  }
  return map;
});

const latestSavedSewingMap = computed(() => {
  const map = new Map();
  const sorted = [...savedSewingReports.value].sort(
    (a, b) => parseReportDateTimestamp(a) - parseReportDateTimestamp(b)
  );
  for (const rep of sorted) {
    for (const r of rep.rows || []) {
      const kPo = normKey(r.poNo || r.PO_No || r.PoNo);
      const kStyle = normKey(r.styleNo || r.Style_No || r.StyleNo);
      const kColor = normKey(r.colorName || r.ColorName);
      if (!kPo || !kStyle || !kColor) continue;
      const fullKey = makeSkuKey(r.poNo || r.PO_No || r.PoNo, r.styleNo || r.Style_No || r.StyleNo, r.item || r.Item, r.factory || r.Factory, r.colorName || r.ColorName);
      const fallbackKey = makeSkuKey(r.poNo || r.PO_No || r.PoNo, r.styleNo || r.Style_No || r.StyleNo, '', '', r.colorName || r.ColorName);
      const storedTtl = Number(r.ttlSewingQty ?? r.ttlQcPassQty ?? r.TtlQcPasstQty ?? r.TtlSewingQty);
      const ttl = Number.isFinite(storedTtl) && storedTtl > 0
        ? storedTtl
        : (Number(r.prevSewingQty) || 0) + (Number(r.dailySewingQty ?? r.dailyQcPassQty) || 0);
      map.set(fullKey, ttl);
      if (!map.has(fallbackKey) || (normKey(r.item || r.Item) && normKey(r.factory || r.Factory))) {
        map.set(fallbackKey, ttl);
      }
    }
  }
  return map;
});

const lookupLatestSavedTtlSewingQty = (poNo, styleNo, item, factory, colorName) => {
  const kPo = normKey(poNo);
  const kStyle = normKey(styleNo);
  const kColor = normKey(colorName);
  if (!kPo || !kStyle || !kColor) return 0;
  const fullKey = makeSkuKey(poNo, styleNo, item, factory, colorName);
  if (latestSavedSewingMap.value.has(fullKey)) return latestSavedSewingMap.value.get(fullKey);
  const fallbackKey = makeSkuKey(poNo, styleNo, '', '', colorName);
  return latestSavedSewingMap.value.get(fallbackKey) || 0;
};

const getTtlInputQty = (row) => {
  const poNo = row?.poNo || row?.PO_No || row?.PoNo;
  const styleNo = row?.styleNo || row?.Style_No || row?.StyleNo;
  const item = row?.item || row?.Item;
  const factory = row?.factory || row?.Factory;
  const colorName = row?.colorName || row?.ColorName;
  if (!normKey(poNo) || !normKey(styleNo) || !normKey(colorName)) return 0;
  const fullKey = makeSkuKey(poNo, styleNo, item, factory, colorName);
  if (latestSavedInputMap.value.has(fullKey)) return latestSavedInputMap.value.get(fullKey);
  const fallbackKey = makeSkuKey(poNo, styleNo, '', '', colorName);
  return latestSavedInputMap.value.get(fallbackKey) || 0;
};

const getTtlCuttingQty = (row) => {
  const poNo = row?.poNo || row?.PO_No || row?.PoNo;
  const styleNo = row?.styleNo || row?.Style_No || row?.StyleNo;
  const item = row?.item || row?.Item;
  const factory = row?.factory || row?.Factory;
  const colorName = row?.colorName || row?.ColorName;
  if (!normKey(poNo) || !normKey(styleNo) || !normKey(colorName)) return 0;
  const fullKey = makeSkuKey(poNo, styleNo, item, factory, colorName);
  if (latestSavedCuttingMap.value.has(fullKey)) return latestSavedCuttingMap.value.get(fullKey);
  const fallbackKey = makeSkuKey(poNo, styleNo, '', '', colorName);
  return latestSavedCuttingMap.value.get(fallbackKey) || 0;
};

const dayWiseRows = computed(() => {
  const targetKey = normalizeDateKey(dayWiseDate.value);
  const rows = [];

  for (const rep of savedSewingReports.value || []) {
    const repDateRaw = normalizeReportDate(rep);

    for (const [idx, r] of (rep?.rows || []).entries()) {
      const rowDateRaw = normalizeReportDate(r) || repDateRaw;
      const rowKey = normalizeDateKey(rowDateRaw);
      if (!showAllDatesInModal.value && targetKey && rowKey !== targetKey) continue;

      const daily = Number(r.dailySewingQty ?? r.dailyQcPassQty ?? r.DailyQCPassQty ?? r.DailySewingQty ?? r.dailyInputQty ?? r.dailyCuttingQty) || 0;
      const order = Number(r.orderQty ?? r.OrderQty) || 0;
      const prev = Number(r.prevSewingQty ?? r.PrevSewingQty) || 0;
      const rawTtl = r.ttlSewingQty ?? r.ttlQcPassQty ?? r.TtlQcPasstQty ?? r.TtlSewingQty;
      const ttlSewing = rawTtl !== undefined && rawTtl !== null && rawTtl !== ''
        ? Number(rawTtl) || 0
        : prev + daily;
      const ttlInput = Number(r.ttlInputQty ?? r.TtlInputQty) || getTtlInputQty(r);
      const ttlCut = Number(r.ttlCuttingQty ?? r.TtlCuttingQty) || getTtlCuttingQty(r);
      const bal = ttlSewing - order;

      const reportUid = Number(r.reportUid ?? r.ReportUid ?? r.Report_UID) || 0;
      const rowIndex = Number(r.rowIndex ?? r.RowIndex) || 0;
      const id = r.id || `${rowKey}-${r.poNo || r.PoNo || r.PO_No || ''}-${r.styleNo || r.StyleNo || r.Style_No || ''}-${r.colorName || r.ColorName || ''}-${idx}`;

      rows.push({
        id,
        rowIndex,
        reportUid,
        reportId: rep?.id || '',
        reportDate: formatDateDdMmYyyy(rowDateRaw || dayWiseDate.value),
        lineNo: r.lineNo || r.LineNo || r.Line_No || '',
        poNo: r.poNo || r.PoNo || r.PO_No || '',
        styleNo: r.styleNo || r.StyleNo || r.Style_No || '',
        item: r.item || r.Item || '',
        factory: r.factory || r.Factory || '',
        colorName: r.colorName || r.ColorName || '',
        dailySewingQty: daily,
        orderQty: order,
        prevSewingQty: prev,
        ttlSewingQty: ttlSewing,
        sewingBalanceQty: Number(bal) || 0,
        ttlInputQty: ttlInput,
        ttlCuttingQty: ttlCut,
        status: r.status || r.Status || (order > 0 && ttlSewing >= order ? 'Completed' : 'Pending'),
        remarks: r.remarks || r.Remarks || ''
      });
    }
  }

  return rows;
});

const buildDayWiseRowKey = (r, idx) => {
  if (r.reportUid) return `uid:${r.reportUid}`;
  if (r.rowIndex) return `idx:${r.rowIndex}`;
  if (r.id) return `id:${r.id}:${idx}`;
  return `row:${r.reportDate}:${idx}`;
};

const syncDayWiseEditableRows = () => {
  const rows = dayWiseRows.value.map((r, idx) => ({
    ...r,
    _editKey: buildDayWiseRowKey(r, idx)
  }));
  const orig = new Map();
  for (const r of rows) {
    orig.set(r._editKey, {
      lineNo: String(r.lineNo || ''),
      dailySewingQty: Number(r.dailySewingQty) || 0,
      orderQty: Number(r.orderQty) || 0,
      remarks: String(r.remarks || '')
    });
  }
  dayWiseOriginalMap.value = orig;
  dayWiseEditableRows.value = rows;
  dirtyDayWiseIds.value = new Set();
};

watch([dayWiseDate, showAllDatesInModal], async () => {
  if (!showDayWiseModal.value) return;
  isLoadingDayWise.value = true;
  try {
    await fetchSavedSewingReports({
      forceRemote: true,
      filterDate: showAllDatesInModal.value ? '' : dayWiseDate.value
    });
    syncDayWiseEditableRows();
  } finally {
    isLoadingDayWise.value = false;
  }
});

const openDayWiseReport = async () => {
  dayWiseDate.value = report.reportDate || todayLocalIso();
  showDayWiseModal.value = true;
  isLoadingDayWise.value = true;
  try {
    await Promise.all([
      fetchSavedSewingReports({ forceRemote: true }),
      fetchSavedInputReports(),
      fetchSavedCuttingReports()
    ]);
    syncDayWiseEditableRows();
  } finally {
    isLoadingDayWise.value = false;
  }
};

const closeDayWiseReport = () => {
  showDayWiseModal.value = false;
  dirtyDayWiseIds.value = new Set();
};

const isRowActuallyDirty = (row) => {
  const base = dayWiseOriginalMap.value.get(row._editKey);
  if (!base) return true;
  return (
    String(row.lineNo || '') !== base.lineNo ||
    (Number(row.dailySewingQty) || 0) !== base.dailySewingQty ||
    (Number(row.orderQty) || 0) !== base.orderQty ||
    String(row.remarks || '') !== base.remarks
  );
};

const markDayWiseDirty = (row) => {
  const daily = Math.max(0, Number(row.dailySewingQty) || 0);
  const order = Math.max(0, Number(row.orderQty) || 0);
  const prev = Number(row.prevSewingQty) || 0;

  row.dailySewingQty = daily;
  row.orderQty = order;
  row.ttlSewingQty = prev + daily;
  row.sewingBalanceQty = row.ttlSewingQty - order;
  row.status = order > 0 && row.ttlSewingQty >= order ? 'Completed' : 'Pending';

  const next = new Set(dirtyDayWiseIds.value);
  if (isRowActuallyDirty(row)) next.add(row._editKey);
  else next.delete(row._editKey);
  dirtyDayWiseIds.value = next;
};

const dayWiseTotals = computed(() =>
  dayWiseEditableRows.value.reduce(
    (acc, r) => {
      acc.daily += Number(r.dailySewingQty) || 0;
      acc.order += Number(r.orderQty) || 0;
      acc.ttlSewing += Number(r.ttlSewingQty) || 0;
      acc.ttlInput += Number(r.ttlInputQty) || 0;
      acc.ttlCut += Number(r.ttlCuttingQty) || 0;
      acc.balance += Number(r.sewingBalanceQty) || 0;
      return acc;
    },
    { daily: 0, order: 0, ttlSewing: 0, ttlInput: 0, ttlCut: 0, balance: 0 }
  )
);

const patchLocalSewingRows = (targetDateKey, updatedRows) => {
  const byKey = new Map();
  for (const r of updatedRows) {
    if (r.reportUid) byKey.set(`uid:${r.reportUid}`, r);
    if (r.rowIndex) byKey.set(`idx:${r.rowIndex}`, r);
    if (r.id) byKey.set(`id:${r.id}`, r);
  }

  savedSewingReports.value = (savedSewingReports.value || []).map((rep) => {
    if (normalizeDateKey(normalizeReportDate(rep)) !== targetDateKey) return rep;
    return {
      ...rep,
      rows: (rep.rows || []).map((r) => {
        const uid = r.reportUid ?? r.ReportUid ?? r.Report_UID;
        const rIdx = r.rowIndex ?? r.RowIndex;
        const patch =
          (uid && byKey.get(`uid:${uid}`)) ||
          (rIdx && byKey.get(`idx:${rIdx}`)) ||
          (r.id && byKey.get(`id:${r.id}`)) ||
          null;
        return patch ? { ...r, ...patch } : r;
      })
    };
  });
  persistLocal(STORAGE_KEY, savedSewingReports.value);
};

const saveDayWiseEdits = async () => {
  const changedRows = dayWiseEditableRows.value.filter((r) =>
    dirtyDayWiseIds.value.has(r._editKey)
  );
  if (changedRows.length === 0) {
    toast.info('No changes to update.');
    return;
  }

  const updateFn = hasCallableMethod(sewingAPI, [
    'updateDailySewing',
    'updateDailySewingReport',
    'update'
  ]);
  if (!updateFn) {
    toast.error('Sewing API update method is not configured.');
    return;
  }

  const formattedDate = formatDateDdMmYyyy(dayWiseDate.value);
  const payload = {
    reportDate: formattedDate,
    reportDateIso: normalizeDateKey(dayWiseDate.value),
    section: report.section,
    updatedAt: new Date().toISOString(),
    totals: { ...dayWiseTotals.value },
    rows: changedRows.map((r) => ({
      id: r.id,
      rowIndex: r.rowIndex,
      reportUid: r.reportUid,
      Report_UID: r.reportUid,
      reportId: r.reportId,
      reportDate: r.reportDate || formattedDate,
      lineNo: r.lineNo,
      Line_No: r.lineNo,
      poNo: r.poNo,
      PO_No: r.poNo,
      styleNo: r.styleNo,
      Style_No: r.styleNo,
      item: r.item,
      Item: r.item,
      factory: r.factory,
      Factory: r.factory,
      colorName: r.colorName,
      ColorName: r.colorName,
      dailySewingQty: Number(r.dailySewingQty) || 0,
      dailyQcPassQty: Number(r.dailySewingQty) || 0,
      orderQty: Number(r.orderQty) || 0,
      prevSewingQty: Number(r.prevSewingQty) || 0,
      ttlSewingQty: Number(r.ttlSewingQty) || 0,
      ttlQcPassQty: Number(r.ttlSewingQty) || 0,
      sewingBalanceQty: Number(r.sewingBalanceQty) || 0,
      ttlInputQty: Number(r.ttlInputQty) || 0,
      ttlCuttingQty: Number(r.ttlCuttingQty) || 0,
      status: r.status,
      remarks: String(r.remarks || '').trim()
    }))
  };

  isUpdatingDayWise.value = true;
  try {
    await updateFn(payload);
    patchLocalSewingRows(normalizeDateKey(dayWiseDate.value), payload.rows);
    await fetchSavedSewingReports({ forceRemote: true });
    syncDayWiseEditableRows();
    toast.success(`Updated ${changedRows.length} row(s) for ${formattedDate}.`);
  } catch (err) {
    toast.error(err?.message || 'Failed to update report.');
  } finally {
    isUpdatingDayWise.value = false;
  }
};

const poOptions = computed(() => {
  const set = new Set(poOrders.value.map((p) => p.poNo));
  for (const rep of savedSewingReports.value) {
    for (const r of rep.rows || []) {
      const po = String(r.poNo || r.PoNo || r.PO_No || '').trim();
      if (po) set.add(po);
    }
  }
  return Array.from(set).sort();
});

const allLineOptions = computed(() => {
  const set = new Set(lineOptions.value);
  for (const r of report.rows) {
    const ln = String(r.lineNo || '').trim();
    if (ln) set.add(ln);
  }
  for (const r of dayWiseEditableRows.value) {
    const ln = String(r.lineNo || '').trim();
    if (ln) set.add(ln);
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

const resetRowBase = (row) => {
  row.orderQty = 0;
  row.prevSewingQty = 0;
  row.baseTtlSewingQty = 0;
};

const isRowBlank = (row) =>
  !row ||
  (!String(row.lineNo || '').trim() &&
    !String(row.poNo || '').trim() &&
    !String(row.styleNo || '').trim() &&
    !String(row.item || '').trim() &&
    !String(row.factory || '').trim() &&
    !String(row.colorName || '').trim() &&
    !(Number(row.dailySewingQty) > 0) &&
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
        normKey(c.styleNo) === normKey(row.styleNo) &&
        normKey(c.item) === normKey(row.item) &&
        normKey(c.factory) === normKey(row.factory) &&
        normKey(c.colorName) === normKey(row.colorName)
    );
  if (matched) row.orderQty = matched.qty;

  const latestTtl = lookupLatestSavedTtlSewingQty(
    row.poNo,
    row.styleNo,
    row.item,
    row.factory,
    row.colorName
  );
  row.prevSewingQty = latestTtl;
  row.baseTtlSewingQty = latestTtl;
};

const onPoChange = (row) => {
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
  ensureTrailingRow();
};

const addRowAfter = (rowIndex) => {
  const current = report.rows[rowIndex];
  isMutatingRows.value = true;
  try {
    report.rows.splice(
      rowIndex + 1,
      0,
      createEmptyRow(current?.poNo || current?.lineNo ? current : null)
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

const rowTtlSewingMap = computed(() => {
  const running = new Map();
  const map = new Map();
  for (const r of report.rows) {
    const base = Number(r.baseTtlSewingQty ?? r.prevSewingQty) || 0;
    const daily = Number(r.dailySewingQty) || 0;
    const hasSku = Boolean(normKey(r.poNo) && normKey(r.styleNo) && normKey(r.colorName));
    const key = makeSkuKey(r.poNo, r.styleNo, r.item, r.factory, r.colorName);
    const prevRunning = hasSku && running.has(key) ? running.get(key) : base;
    const ttl = prevRunning + daily;
    map.set(r.id, ttl);
    if (hasSku) running.set(key, ttl);
  }
  return map;
});

const getTtlSewingQty = (row) => {
  if (!row) return 0;
  if (rowTtlSewingMap.value.has(row.id)) return rowTtlSewingMap.value.get(row.id);
  return (Number(row.baseTtlSewingQty ?? row.prevSewingQty) || 0) + (Number(row.dailySewingQty) || 0);
};

const getSewingBalanceQty = (row) => getTtlSewingQty(row) - (Number(row.orderQty) || 0);

const getRowSewingPctValue = (row) => {
  const orderQty = Number(row.orderQty) || 0;
  if (!orderQty) return 0;
  return ((getTtlSewingQty(row) - orderQty) / orderQty) * 100;
};

const getRowSewingPct = (row) => `${getRowSewingPctValue(row).toFixed(1)}%`;

const getRowStatus = (row) => {
  const orderQty = Number(row.orderQty) || 0;
  const ttlQty = getTtlSewingQty(row);
  if (orderQty > 0 && ttlQty >= orderQty) return 'Completed';
  return 'Pending';
};

const activeRows = computed(() => report.rows.filter(isRowMeaningful));

const totals = computed(() =>
  activeRows.value.reduce(
    (acc, r) => {
      acc.daily += Number(r.dailySewingQty) || 0;
      acc.order += Number(r.orderQty) || 0;
      acc.ttlSewing += getTtlSewingQty(r);
      acc.ttlInput += getTtlInputQty(r);
      acc.ttlCut += getTtlCuttingQty(r);
      return acc;
    },
    { daily: 0, order: 0, ttlSewing: 0, ttlInput: 0, ttlCut: 0 }
  )
);

const balanceQty = computed(() => totals.value.ttlSewing - totals.value.order);
const sewingProgressPct = computed(() => {
  if (!totals.value.order) return '0.0';
  return ((totals.value.ttlSewing / totals.value.order) * 100).toFixed(1);
});
const totalVariancePct = computed(() => {
  if (!totals.value.order) return '0.0';
  return (((totals.value.ttlSewing - totals.value.order) / totals.value.order) * 100).toFixed(1);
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
    if (target instanceof HTMLSelectElement && e.key === 'ArrowDown') return;
    if (rowIdx + 1 < rowCount) {
      e.preventDefault();
      focusCell(tbody, rowIdx + 1, colIdx);
    }
    return;
  }
  if (e.key === 'ArrowUp') {
    if (target instanceof HTMLSelectElement) return;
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
  if (notify) toast.info('Sewing rows cleared.');
};

const saveReport = async () => {
  if (activeRows.value.length === 0) {
    toast.warning('Enter at least one sewing row before saving.');
    return;
  }
  const invalidRow = activeRows.value.some(
    (r) => !r.lineNo || !r.poNo || !r.styleNo || !r.item || !r.factory || !r.colorName
  );
  if (invalidRow) {
    toast.warning('Select Line No, PO No, Style No, Item, Factory, and Color Name on every row.');
    return;
  }

  const saveFn = hasCallableMethod(sewingAPI, ['saveDailySewing', 'save']);
  if (!saveFn) {
    toast.error('Sewing API save method is not configured.');
    return;
  }

  const formattedDate = formatDateDdMmYyyy(report.reportDate);
  const rowsWithTotals = activeRows.value.map((r) => ({
    id: r.id,
    lineNo: r.lineNo,
    Line_No: r.lineNo,
    poNo: r.poNo,
    PO_No: r.poNo,
    styleNo: r.styleNo,
    Style_No: r.styleNo,
    item: r.item,
    Item: r.item,
    factory: r.factory,
    Factory: r.factory,
    colorName: r.colorName,
    ColorName: r.colorName,
    dailySewingQty: Number(r.dailySewingQty) || 0,
    dailyQcPassQty: Number(r.dailySewingQty) || 0,
    orderQty: Number(r.orderQty) || 0,
    prevSewingQty: Number(r.baseTtlSewingQty ?? r.prevSewingQty) || 0,
    ttlSewingQty: getTtlSewingQty(r),
    ttlQcPassQty: getTtlSewingQty(r),
    sewingBalanceQty: getSewingBalanceQty(r),
    ttlInputQty: getTtlInputQty(r),
    ttlCuttingQty: getTtlCuttingQty(r),
    sewingPct: getRowSewingPct(r),
    status: getRowStatus(r),
    remarks: String(r.remarks || '').trim()
  }));

  const payload = {
    id: createUid(),
    reportDate: formattedDate,
    reportDateIso: normalizeDateKey(report.reportDate),
    section: report.section,
    createdAt: new Date().toISOString(),
    totals: { ...totals.value, balance: balanceQty.value },
    rows: rowsWithTotals
  };

  try {
    isSaving.value = true;
    const resData = await saveFn(payload);
    await fetchSavedSewingReports({ forceRemote: true });
    const uidNote = resData?.startReportUid ? ` (UID #${resData.startReportUid}+)` : '';
    toast.success(`Saved ${rowsWithTotals.length} rows to Google Sheet${uidNote}.`);
    resetForm({ notify: false });
  } catch (err) {
    toast.error(err?.message || 'Error saving sewing report to Google Sheet.');
  } finally {
    isSaving.value = false;
  }
};

const sanitizeCsvCell = (value) => {
  const raw = String(value ?? '');
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
};

const exportCsv = () => {
  if (activeRows.value.length === 0) {
    toast.warning('No active sewing rows to export.');
    return;
  }
  const formattedDate = formatDateDdMmYyyy(report.reportDate);
  const headers = [
    '#', 'Date', 'Section', 'Line No', 'PO No', 'Style No', 'Item', 'Factory',
    'Color Name', 'Daily Sewing Qty(pcs)', 'Order Qty (pcs)', 'Ttl Sewing Qty (pcs)',
    'Sewing Balance Qty(pcs)', 'Ttl Input Qty(pcs)', 'Ttl Cutting Qty(pcs)',
    'Sewing(%)', 'Status', 'Remarks'
  ];
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  activeRows.value.forEach((r, idx) => {
    const vals = [
      idx + 1, formattedDate, report.section, r.lineNo, r.poNo, r.styleNo, r.item,
      r.factory, r.colorName, Number(r.dailySewingQty) || 0, Number(r.orderQty) || 0,
      getTtlSewingQty(r), getSewingBalanceQty(r), getTtlInputQty(r), getTtlCuttingQty(r),
      getRowSewingPct(r), getRowStatus(r), r.remarks
    ].map(sanitizeCsvCell);
    lines.push(vals.join(','));
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `daily-sewing-${formattedDate.replaceAll('/', '-')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast.info(`Exported ${activeRows.value.length} row(s) to CSV.`);
};

onMounted(async () => {
  ensureTrailingRow();
  await Promise.all([
    fetchUnitLines(),
    fetchSavedSewingReports(),
    fetchSavedInputReports(),
    fetchSavedCuttingReports(),
    fetchOrderMasterPos()
  ]);
});
</script>

<template>
  <div class="cut-page">
    <section class="cut-card">
      <div class="cut-topbar">
        <span>Sewing Report · Daily Sewing Entry</span>
        <div class="kpi-strip">
          <span>Daily: <strong>{{ totals.daily.toLocaleString() }}</strong></span>
          <span>Order: <strong>{{ totals.order.toLocaleString() }}</strong></span>
          <span>Ttl Sewing: <strong>{{ totals.ttlSewing.toLocaleString() }}</strong></span>
          <span>Ttl Input: <strong>{{ totals.ttlInput.toLocaleString() }}</strong></span>
          <span>Ttl Cut: <strong>{{ totals.ttlCut.toLocaleString() }}</strong></span>
          <span>Bal: <strong>{{ balanceQty.toLocaleString() }}</strong> ({{ sewingProgressPct }}%)</span>
        </div>
      </div>

      <form class="cut-form" @submit.prevent="saveReport">
        <div class="meta-row">
          <label class="field">
            <span>Date *</span>
            <input v-model="report.reportDate" type="date" class="ctrl" required />
          </label>
          <label class="field field-sm">
            <span>Section</span>
            <select v-model="report.section" class="ctrl">
              <option value="Sewing">Sewing</option>
            </select>
          </label>
          <div class="meta-actions">
            <button type="button" class="btn btn-outline" @click="openDayWiseReport">
              Day Wise Report
            </button>
            <button type="button" class="btn btn-outline" :disabled="isLoadingPos"
              @click="fetchOrderMasterPos({ notify: true })">
              {{ isLoadingPos ? 'Loading...' : 'Reload POs' }}
            </button>
            <button type="button" class="btn btn-outline" :disabled="isLoadingLines" @click="fetchUnitLines()">
              {{ isLoadingLines ? 'Loading...' : 'Reload Lines' }}
            </button>
            <button type="button" class="btn btn-outline" @click="exportCsv">Export CSV</button>
          </div>
        </div>

        <div v-if="poLoadError" class="err-banner">{{ poLoadError }}</div>
        <div v-if="lineLoadError" class="err-banner">{{ lineLoadError }}</div>

        <div class="grid-wrap" @keydown="handleGridKeydown">
          <table class="cut-table">
            <thead>
              <tr>
                <th class="col-sl sticky-col">#</th>
                <th class="col-line">Line</th>
                <th class="col-po">PO No</th>
                <th class="col-style">Style No</th>
                <th class="col-item">Item</th>
                <th class="col-factory">Factory</th>
                <th class="col-color">Color</th>
                <th class="col-qty">Daily Sew</th>
                <th class="col-qty">Order</th>
                <th class="col-qty">Ttl Sew</th>
                <th class="col-qty">Bal Sew</th>
                <th class="col-qty">Ttl In</th>
                <th class="col-qty">Ttl Cut</th>
                <th class="col-pct">Sew %</th>
                <th class="col-status">Status</th>
                <th class="col-remarks">Remarks</th>
                <th class="col-act">Row</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, idx) in report.rows" :key="row.id">
                <td class="col-sl sticky-col">{{ idx + 1 }}</td>
                <td>
                  <select v-model="row.lineNo" class="cell-select" @change="ensureTrailingRow">
                    <option value="">{{ isLoadingLines ? '...' : 'Line' }}</option>
                    <option v-for="ln in allLineOptions" :key="ln" :value="ln">{{ ln }}</option>
                  </select>
                </td>
                <td>
                  <select v-model="row.poNo" class="cell-select" @change="onPoChange(row)">
                    <option value="">{{ isLoadingPos ? '...' : 'PO No' }}</option>
                    <option v-for="po in poOptions" :key="po" :value="po">{{ po }}</option>
                  </select>
                </td>
                <td>
                  <select v-model="row.styleNo" class="cell-select" :disabled="!row.poNo" @change="onStyleChange(row)">
                    <option value="">Style</option>
                    <option v-for="st in getStylesForPo(row.poNo)" :key="st" :value="st">{{ st }}</option>
                  </select>
                </td>
                <td>
                  <select v-model="row.item" class="cell-select" :disabled="!row.styleNo" @change="onItemChange(row)">
                    <option value="">Item</option>
                    <option v-for="it in getItemsForStyle(row.poNo, row.styleNo)" :key="it" :value="it">{{ it }}
                    </option>
                  </select>
                </td>
                <td>
                  <select v-model="row.factory" class="cell-select" :disabled="!row.item"
                    @change="onFactoryChange(row)">
                    <option value="">Factory</option>
                    <option v-for="f in getFactoriesForSelection(row.poNo, row.styleNo, row.item)" :key="f" :value="f">
                      {{ f }}</option>
                  </select>
                </td>
                <td>
                  <select v-model="row.colorName" class="cell-select" :disabled="!row.factory"
                    @change="onColorChange(row)">
                    <option value="">Color</option>
                    <option v-for="c in getColorsForSelection(row.poNo, row.styleNo, row.item, row.factory)" :key="c"
                      :value="c">{{ c }}</option>
                  </select>
                </td>
                <td>
                  <input v-model.number="row.dailySewingQty" type="number" min="0" step="1" class="cell-input"
                    @wheel.prevent @focus="$event.target.select()" @input="ensureTrailingRow" />
                </td>
                <td>
                  <input v-model.number="row.orderQty" type="number" min="0" step="1" class="cell-input" @wheel.prevent
                    @focus="$event.target.select()" @input="ensureTrailingRow" />
                </td>
                <td class="text-right readonly-cell"
                  :title="`Last Saved Ttl Sewing: ${row.baseTtlSewingQty} + Daily: ${row.dailySewingQty}`">
                  {{ getTtlSewingQty(row).toLocaleString() }}
                </td>
                <td class="text-right readonly-cell">{{ getSewingBalanceQty(row).toLocaleString() }}</td>
                <td class="text-right readonly-cell">{{ getTtlInputQty(row).toLocaleString() }}</td>
                <td class="text-right readonly-cell">{{ getTtlCuttingQty(row).toLocaleString() }}</td>
                <td class="text-right readonly-cell" :class="{ 'pct-over': getRowSewingPctValue(row) > 2 }">
                  {{ getRowSewingPct(row) }}
                </td>
                <td class="text-center readonly-cell"
                  :class="getRowStatus(row) === 'Completed' ? 'status-done' : 'status-pending'">
                  {{ getRowStatus(row) }}
                </td>
                <td>
                  <input v-model="row.remarks" type="text" class="cell-input text-left" placeholder="Remarks"
                    @input="ensureTrailingRow" />
                </td>
                <td class="text-center row-acts">
                  <button type="button" class="mini-btn" title="Add 1 row below" @click="addRowAfter(idx)">+1</button>
                  <button type="button" class="mini-btn mini-del" :disabled="report.rows.length <= 1" title="Remove row"
                    @click="removeRow(idx)">×</button>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td colspan="7" class="text-right sticky-col">TOTAL</td>
                <td class="text-right">{{ totals.daily.toLocaleString() }}</td>
                <td class="text-right">{{ totals.order.toLocaleString() }}</td>
                <td class="text-right">{{ totals.ttlSewing.toLocaleString() }}</td>
                <td class="text-right">{{ balanceQty.toLocaleString() }}</td>
                <td class="text-right">{{ totals.ttlInput.toLocaleString() }}</td>
                <td class="text-right">{{ totals.ttlCut.toLocaleString() }}</td>
                <td class="text-right" :class="{ 'pct-over': Number(totalVariancePct) > 2 }">{{ totalVariancePct }}%
                </td>
                <td colspan="3"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="action-bar">
          <div class="msg-wrap"></div>
          <div class="btns">
            <button type="button" class="btn btn-outline" @click="resetForm()">Clear</button>
            <button type="submit" class="btn btn-green" :disabled="isSaving">
              {{ isSaving ? 'Saving...' : 'Save Sewing Report' }}
            </button>
          </div>
        </div>
      </form>
    </section>

    <div v-if="showDayWiseModal" class="modal-backdrop" @click.self="closeDayWiseReport">
      <section class="modal-card" role="dialog" aria-modal="true" aria-label="Day Wise Sewing Report">
        <div class="cut-topbar">
          <span>Day Wise Sewing Report</span>
          <button type="button" class="modal-close" @click="closeDayWiseReport">×</button>
        </div>

        <div class="modal-body">
          <div v-if="dayWiseFetchError" class="err-banner">{{ dayWiseFetchError }}</div>

          <div class="modal-toolbar">
            <label class="field">
              <span>Report Date</span>
              <input v-model="dayWiseDate" type="date" class="ctrl" :disabled="showAllDatesInModal" />
            </label>
            <label class="check-toggle">
              <input v-model="showAllDatesInModal" type="checkbox" />
              <span>Show all dates</span>
            </label>
            <div class="kpi-strip modal-kpis">
              <span>Rows: <strong>{{ dayWiseEditableRows.length }}</strong></span>
              <span>Daily: <strong>{{ dayWiseTotals.daily.toLocaleString() }}</strong></span>
              <span>Ttl Sewing: <strong>{{ dayWiseTotals.ttlSewing.toLocaleString() }}</strong></span>
              <span>Bal: <strong>{{ dayWiseTotals.balance.toLocaleString() }}</strong></span>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-outline" :disabled="isLoadingDayWise" @click="openDayWiseReport">
                Refresh
              </button>
              <button type="button" class="btn btn-green" :disabled="isUpdatingDayWise || dirtyDayWiseIds.size === 0"
                @click="saveDayWiseEdits">
                {{ isUpdatingDayWise ? 'Updating...' : `Update Report (${dirtyDayWiseIds.size})` }}
              </button>
            </div>
          </div>

          <div class="grid-wrap modal-grid">
            <table class="cut-table modal-table">
              <thead>
                <tr>
                  <th class="col-sl">#</th>
                  <th class="col-date">Date</th>
                  <th class="col-line">Line</th>
                  <th class="col-po">PO No</th>
                  <th class="col-style">Style No</th>
                  <th class="col-item">Item</th>
                  <th class="col-factory">Factory</th>
                  <th class="col-color">Color</th>
                  <th class="col-qty">Daily Sew</th>
                  <th class="col-qty">Order</th>
                  <th class="col-qty">Ttl Sew</th>
                  <th class="col-qty">Bal Sew</th>
                  <th class="col-qty">Ttl In</th>
                  <th class="col-qty">Ttl Cut</th>
                  <th class="col-status">Status</th>
                  <th class="col-remarks">Remarks</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="isLoadingDayWise">
                  <td colspan="16" class="text-center readonly-cell">Loading saved sewing reports...</td>
                </tr>
                <tr v-else-if="dayWiseEditableRows.length === 0">
                  <td colspan="16" class="text-center readonly-cell">
                    No saved sewing rows found for {{ formatDateDdMmYyyy(dayWiseDate) }}.
                  </td>
                </tr>
                <tr v-for="(r, i) in dayWiseEditableRows" :key="r._editKey"
                  :class="{ 'row-dirty': dirtyDayWiseIds.has(r._editKey) }">
                  <td class="col-sl">{{ i + 1 }}</td>
                  <td class="text-center readonly-cell">{{ r.reportDate }}</td>
                  <td>
                    <select v-model="r.lineNo" class="cell-select" @change="markDayWiseDirty(r)">
                      <option value="">Line</option>
                      <option v-for="ln in allLineOptions" :key="ln" :value="ln">{{ ln }}</option>
                    </select>
                  </td>
                  <td>{{ r.poNo }}</td>
                  <td>{{ r.styleNo }}</td>
                  <td>{{ r.item }}</td>
                  <td>{{ r.factory }}</td>
                  <td>{{ r.colorName }}</td>
                  <td>
                    <input v-model.number="r.dailySewingQty" type="number" min="0" step="1" class="cell-input"
                      @wheel.prevent @focus="$event.target.select()" @input="markDayWiseDirty(r)" />
                  </td>
                  <td>
                    <input v-model.number="r.orderQty" type="number" min="0" step="1" class="cell-input" @wheel.prevent
                      @focus="$event.target.select()" @input="markDayWiseDirty(r)" />
                  </td>
                  <td class="text-right readonly-cell">{{ r.ttlSewingQty.toLocaleString() }}</td>
                  <td class="text-right readonly-cell">{{ r.sewingBalanceQty.toLocaleString() }}</td>
                  <td class="text-right readonly-cell">{{ r.ttlInputQty.toLocaleString() }}</td>
                  <td class="text-right readonly-cell">{{ r.ttlCuttingQty.toLocaleString() }}</td>
                  <td class="text-center" :class="r.status === 'Completed' ? 'status-done' : 'status-pending'">
                    {{ r.status }}
                  </td>
                  <td>
                    <input v-model="r.remarks" type="text" class="cell-input text-left" placeholder="Remarks"
                      @input="markDayWiseDirty(r)" />
                  </td>
                </tr>
              </tbody>
              <tfoot v-if="dayWiseEditableRows.length > 0">
                <tr class="total-row">
                  <td colspan="8" class="text-right">TOTAL</td>
                  <td class="text-right">{{ dayWiseTotals.daily.toLocaleString() }}</td>
                  <td class="text-right">{{ dayWiseTotals.order.toLocaleString() }}</td>
                  <td class="text-right">{{ dayWiseTotals.ttlSewing.toLocaleString() }}</td>
                  <td class="text-right">{{ dayWiseTotals.balance.toLocaleString() }}</td>
                  <td class="text-right">{{ dayWiseTotals.ttlInput.toLocaleString() }}</td>
                  <td class="text-right">{{ dayWiseTotals.ttlCut.toLocaleString() }}</td>
                  <td colspan="2"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.cut-page {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  max-width: 100%;
  font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
  font-size: 11px;
  color: #0f172a;
}

.cut-card {
  background: #ffffff;
  border: 1px solid #8fa3b8;
  width: 100%;
  min-width: 0;
}

.cut-topbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  background: #217346;
  color: #ffffff;
  font-weight: 700;
  font-size: 11px;
}

.kpi-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-weight: 500;
  color: #dcfce7;
}

.kpi-strip strong {
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}

.cut-form {
  padding: 6px;
  background: #f3f6f9;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 6px;
}

.meta-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 130px;
}

.field-sm {
  min-width: 96px;
}

.field span {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  color: #334155;
}

.check-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  font-size: 10.5px;
  font-weight: 600;
  color: #334155;
  cursor: pointer;
}

.ctrl {
  height: 24px;
  padding: 0 5px;
  border: 1px solid #8fa3b8;
  background: #ffffff;
  font-size: 11px;
  box-sizing: border-box;
}

.ctrl:focus {
  outline: 2px solid #217346;
  outline-offset: -1px;
}

.err-banner {
  padding: 4px 7px;
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #b91c1c;
  font-weight: 600;
}

.grid-wrap {
  width: 100%;
  max-height: calc(100vh - 220px);
  min-height: 0;
  height: auto;
  overflow: auto;
  scrollbar-gutter: stable;
  background: #ffffff;
  border: 1px solid #8fa3b8;
  scrollbar-width: thin;
  scrollbar-color: #8fa3b8 #eef2f6;
}

.cut-table {
  width: 100%;
  min-width: 1120px;
  border-collapse: collapse;
  table-layout: fixed;
}

.cut-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 4px 3px;
  background: #d9e1f2;
  border: 1px solid #9bb0c6;
  font-size: 9.5px;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cut-table td {
  border: 1px solid #cbd5e1;
  height: 24px;
  padding: 0 2px;
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}

.row-dirty td {
  background: #fffbeb;
}

.sticky-col {
  position: sticky;
  left: 0;
  z-index: 1;
}

.cut-table thead th.sticky-col {
  z-index: 3;
}

.col-sl {
  width: 30px;
  text-align: center;
  background: #e9eef5;
  font-weight: 700;
}

.col-date {
  width: 76px;
}

.col-line {
  width: 78px;
}

.col-po {
  width: 98px;
}

.col-style {
  width: 118px;
}

.col-item {
  width: 74px;
}

.col-factory {
  width: 70px;
}

.col-color {
  width: 88px;
}

.col-qty {
  width: 64px;
}

.col-pct {
  width: 54px;
}

.col-status {
  width: 66px;
}

.col-remarks {
  width: 84px;
}

.col-act {
  width: 52px;
}

.row-acts {
  white-space: nowrap;
}

.mini-btn {
  height: 19px;
  min-width: 20px;
  padding: 0 3px;
  border: 1px solid #8fa3b8;
  background: #ffffff;
  color: #0f172a;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  margin-right: 1px;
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
  height: 23px;
  border: none;
  background: transparent;
  padding: 0 3px;
  font-size: 10.5px;
  text-align: right;
  box-sizing: border-box;
}

.cell-input[type='number']::-webkit-inner-spin-button,
.cell-input[type='number']::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.cell-input[type='number'] {
  -moz-appearance: textfield;
  appearance: textfield;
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
  gap: 6px;
}

.btns {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-left: auto;
}

.btn {
  height: 25px;
  padding: 0 10px;
  border: 1px solid #8fa3b8;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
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

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: grid;
  place-items: center;
  padding: 12px;
  background: rgba(15, 23, 42, 0.48);
}

.modal-card {
  width: min(1160px, 96vw);
  max-height: 88vh;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #8fa3b8;
  box-shadow: 0 18px 40px rgba(15, 23, 42, 0.25);
}

.modal-close {
  border: none;
  background: transparent;
  color: #ffffff;
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}

.modal-body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 8px;
  background: #f3f6f9;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: auto;
}

.modal-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
}

.modal-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.modal-kpis {
  color: #0f172a;
}

.modal-kpis strong {
  color: #14532d;
}

.modal-grid {
  min-height: 120px;
  max-height: 62vh;
}

.modal-table {
  min-width: 1140px;
}
</style>