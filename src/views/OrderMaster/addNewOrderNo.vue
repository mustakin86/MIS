<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { dbAPI } from '@/services/OrderMaster.js';
import { dbAPI as Buyer_API } from '@/services/buyer_api.js';
import { dbAPI as item_API } from '@/services/item_api.js';
import { dbAPI as color_API } from '@/services/Colors_api.js';

const APPS_SCRIPT_URL =
  import.meta.env.VITE_APPS_SCRIPT_URL ||
  import.meta.env.VITE_ORDER_MASTER_SCRIPT_URL ||
  '';

const FALLBACK_FACTORIES = ['ACL', 'AKL'];
const DEFAULT_FABRIC_TYPES = [
  'Single Jersey',
  'Pique',
  'French Terry',
  'Fleece',
  'Rib 1x1',
  'Interlock'
];
const FALLBACK_COLORS = [];

const BUYER_API_METHODS = ['readRecords'];
const ITEM_SHEET_CANDIDATES = ['Items'];
const COLOR_SHEET_CANDIDATES = ['Colors', 'Color', 'colors'];

const buyerOptions = ref([]);
const itemOptions = ref([]);
const factoryOptions = ref([...FALLBACK_FACTORIES]);
const fabricTypeOptions = ref([...DEFAULT_FABRIC_TYPES]);
const colorOptions = ref([...FALLBACK_COLORS]);

const isLoadingBuyers = ref(false);
const isLoadingItems = ref(false);
const isLoadingColors = ref(false);
const addingColorDraftId = ref('');
const isSaving = ref(false);
const statusMessage = ref('');
const statusError = ref(false);
const buyerFetchError = ref('');
const itemFetchError = ref('');
const colorFetchError = ref('');
const colorSaveNotice = ref('');

const activeOrderTab = ref('running');
const groupByShipMonth = ref(true);
const groupByBuyerInMonth = ref(true);
const poRecords = ref([]);
const isLoadingPos = ref(false);
const poTableError = ref('');
const poSearch = ref('');
const poBuyerFilter = ref('');
const poFactoryFilter = ref('');

const newOrderModalOpen = ref(false);
const newOrderError = ref('');
const newOrderForm = reactive({
  buyer: '',
  poNo: '',
  poReceivedDate: '',
  poShipDate: '',
  isShipped: false
});

const entryFormOpen = ref(false);
const editingPoKey = ref('');

const createUid = () =>
  crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

const createColorDraft = (colorName = '', customColorInput = '') => ({
  id: createUid(),
  colorName,
  customColorInput
});

const modalState = reactive({
  isOpen: false,
  targetStyleIndex: 0,
  poNo: '',
  styleLabel: '',
  styleNo: '',
  buyer: '',
  isLoadingPo: false,
  totalColorCount: 3,
  colorDrafts: [],
  errorMsg: ''
});

const orderForm = reactive({
  buyer: '',
  poNo: '',
  poReceivedDate: '',
  poShipDate: '',
  applyDatesToAllStyles: false,
  isShipped: false,
  shippedAt: '',
  styles: []
});

const createEmptyStyle = () => ({
  id: createUid(),
  styleNo: '',
  item: '',
  poReceivedDate: orderForm.applyDatesToAllStyles ? orderForm.poReceivedDate : '',
  poShipDate: orderForm.applyDatesToAllStyles ? orderForm.poShipDate : '',
  colorsConfigured: false,
  colors: []
});

orderForm.styles.push(createEmptyStyle());

watch(
  () => [
    orderForm.applyDatesToAllStyles,
    orderForm.poReceivedDate,
    orderForm.poShipDate
  ],
  ([checked]) => {
    if (!checked) return;
    orderForm.styles.forEach((style) => {
      style.poReceivedDate = orderForm.poReceivedDate;
      style.poShipDate = orderForm.poShipDate;
    });
  }
);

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

  const nextControl = tbody.children[nextRowIdx]?.children[colIdx]?.querySelector(
    '.cell-input, .cell-select'
  );
  if (nextControl instanceof HTMLElement) {
    e.preventDefault();
    nextControl.focus();
    if (nextControl instanceof HTMLInputElement && nextControl.type === 'number') {
      nextControl.select();
    }
  }
};

const findColorMatch = (name) => {
  const target = String(name || '').trim().toLowerCase();
  if (!target) return '';
  return colorOptions.value.find((c) => String(c).trim().toLowerCase() === target) || '';
};

const parseListResponse = (res, extraKeys = []) => {
  if (typeof res === 'string') {
    try {
      res = JSON.parse(res);
    } catch {
      return [];
    }
  }
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== 'object') return [];

  return (
    [
      ...extraKeys.map((k) => res[k]),
      res.items,
      res.colors,
      res.buyers,
      res.records,
      res.rows,
      res.result,
      res.payload,
      res.data?.items,
      res.data?.colors,
      res.data?.buyers,
      res.data?.records,
      res.data?.rows,
      res.data?.result,
      res.data
    ].find(Array.isArray) || []
  );
};

const extractOptionNames = (res, keys = []) => {
  const rawList = parseListResponse(res, keys);
  const fields = [
    'Item_name', 'item_name', 'ItemName', 'itemName',
    'ColorName', 'Color_name', 'color_name', 'colorName',
    'BuyerName', 'buyerName', 'buyer_name',
    'ItemDescription', 'GarmentName', 'name', 'color', 'buyer', 'item', 'code', 'title', 'label'
  ];

  return Array.from(
    new Set(
      rawList
        .map((entry) => {
          if (typeof entry === 'string') return entry.trim();
          if (!entry || typeof entry !== 'object') return '';
          for (const f of fields) {
            const v = entry[f];
            if (typeof v === 'string' && v.trim()) return v.trim();
            if (typeof v === 'number') return String(v);
          }
          return '';
        })
        .filter(Boolean)
    )
  );
};

const resolveApiObject = (mod) => {
  if (!mod) return null;
  if (typeof mod.readRecords === 'function') return mod;
  if (mod.default && typeof mod.default === 'object') return mod.default;
  return mod;
};

const isPlaceholderBackend = () =>
  !APPS_SCRIPT_URL || APPS_SCRIPT_URL.includes('YOUR_DEPLOYMENT_ID');

const postToBackend = async (payload) => {
  const response = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const text = await response.text();
  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON response from backend.');
  }
  if (!response.ok || result.ok === false || result.success === false) {
    throw new Error(result.error || result.message || 'Backend request failed.');
  }
  return result;
};

const fetchSheetOptions = async (apiMod, sheetCandidates, extraKeys, targetRef, errRef, loadingRef) => {
  loadingRef.value = true;
  errRef.value = '';
  try {
    const apiObj = resolveApiObject(apiMod);
    if (!apiObj) {
      errRef.value = 'API module is undefined.';
      return;
    }

    let rawList = [];
    const errors = [];
    if (typeof apiObj.readRecords === 'function') {
      for (const sheetName of sheetCandidates) {
        try {
          const res = await apiObj.readRecords(sheetName);
          const parsed = parseListResponse(res, extraKeys);
          if (parsed.length > 0) {
            rawList = parsed;
            break;
          }
        } catch (err) {
          errors.push(`${sheetName}: ${err?.message || err}`);
        }
      }
    }

    const extracted = extractOptionNames(rawList, extraKeys);
    if (extracted.length > 0) {
      targetRef.value = extracted;
    } else if (errors.length > 0) {
      errRef.value = errors.join(' | ');
    }
  } catch (err) {
    errRef.value = err?.message || 'Failed to load options.';
  } finally {
    loadingRef.value = false;
  }
};

const fetchBuyersFromApi = () => {
  const methodName = BUYER_API_METHODS.find(
    (fn) => typeof resolveApiObject(Buyer_API)?.[fn] === 'function'
  );
  if (!methodName) return;
  return fetchSheetOptions(Buyer_API, ['Buyers'], ['buyers'], buyerOptions, buyerFetchError, isLoadingBuyers);
};

const fetchItems = () =>
  fetchSheetOptions(item_API, ITEM_SHEET_CANDIDATES, ['items'], itemOptions, itemFetchError, isLoadingItems);

const fetchColorsFromApi = () =>
  fetchSheetOptions(color_API, COLOR_SHEET_CANDIDATES, ['colors'], colorOptions, colorFetchError, isLoadingColors);

const saveColorToSheet = async (colorName) => {
  const ColorName = String(colorName ?? '').trim();
  if (!ColorName) return;

  const apiObj = resolveApiObject(color_API);
  if (typeof apiObj?.createRecord === 'function') {
    await apiObj.createRecord('Colors', { ColorName });
    return;
  }
  if (!isPlaceholderBackend()) {
    await postToBackend({ action: 'create', sheetName: 'Colors', payload: { ColorName } });
    return;
  }
  throw new Error('No createRecord method on Colors_api.js.');
};

const buildStyleColors = (colorsList = [], existingColors = [], defaultFactory = '') => {
  const existingByColor = new Map(existingColors.map((c) => [c.colorName, c]));
  return colorsList.map((colorName, idx) => {
    const prev = existingByColor.get(colorName) || existingColors[idx];
    return {
      id: prev?.id || createUid(),
      colorName,
      factoryName: prev?.factoryName || defaultFactory || '',
      qty: Number(prev?.qty) || 0,
      fabricType: prev?.fabricType || '',
      fabricQty: Number(prev?.fabricQty) || 0,
      fabricKnitting: Number(prev?.fabricKnitting) || 0
    };
  });
};

const syncColorDraftsCount = (count) => {
  const safeCount = Math.max(1, Math.min(50, Number(count) || 1));
  modalState.totalColorCount = safeCount;
  while (modalState.colorDrafts.length < safeCount) modalState.colorDrafts.push(createColorDraft());
  if (modalState.colorDrafts.length > safeCount) modalState.colorDrafts.splice(safeCount);
};

const openStyleColorModal = async (styleIndex) => {
  const style = orderForm.styles[styleIndex];
  if (!style) return;

  if (colorOptions.value.length === 0) {
    await fetchColorsFromApi();
  }

  modalState.targetStyleIndex = styleIndex;
  modalState.poNo = orderForm.poNo.trim();
  modalState.styleLabel = `Style #${styleIndex + 1}`;
  modalState.styleNo = (style.styleNo || '').trim();
  modalState.buyer = orderForm.buyer;
  modalState.errorMsg = '';
  colorSaveNotice.value = '';
  modalState.isOpen = true;

  const existingColors = style.colors.map((c) => c.colorName).filter(Boolean);
  const targetCount = existingColors.length > 0 ? existingColors.length : 3;
  modalState.totalColorCount = targetCount;
  modalState.colorDrafts = Array.from({ length: targetCount }, (_, idx) => {
    const existingColor = existingColors[idx];
    if (!existingColor) return createColorDraft();
    const matched = findColorMatch(existingColor);
    return matched ? createColorDraft(matched, '') : createColorDraft('__CUSTOM__', existingColor);
  });
};

const closeColorAssignModal = () => {
  modalState.isOpen = false;
  modalState.errorMsg = '';
  colorSaveNotice.value = '';
};

const isColorTakenByOtherDraft = (colorName, currentDraftId) =>
  modalState.colorDrafts.some(
    (d) =>
      d.id !== currentDraftId &&
      String(d.colorName || '').toLowerCase() === String(colorName || '').toLowerCase()
  );

const handleModalColorChange = (draft) => {
  if (draft.colorName !== '__CUSTOM__') draft.customColorInput = '';
};

const saveModalCustomColor = async (draft) => {
  const clean = String(draft.customColorInput || '').trim();
  if (!clean) {
    modalState.errorMsg = 'Enter a color name before clicking Add.';
    return false;
  }

  modalState.errorMsg = '';
  colorSaveNotice.value = '';
  addingColorDraftId.value = draft.id;

  const existingMatch = findColorMatch(clean);
  try {
    if (!existingMatch) {
      await saveColorToSheet(clean);
      colorOptions.value.push(clean);
      colorSaveNotice.value = `Saved "${clean}" to Colors sheet.`;
    } else {
      colorSaveNotice.value = `"${existingMatch}" already exists in Colors.`;
    }
    colorFetchError.value = '';
    draft.colorName = existingMatch || clean;
    draft.customColorInput = '';
    return true;
  } catch (err) {
    const msg = err?.message || 'Failed to save color to Colors sheet.';
    colorFetchError.value = msg;
    modalState.errorMsg = msg;
    return false;
  } finally {
    addingColorDraftId.value = '';
  }
};

const resolveDraftColor = (draft) =>
  draft.colorName === '__CUSTOM__'
    ? String(draft.customColorInput || '').trim()
    : String(draft.colorName || '').trim();

const applyColorsToStyle = async () => {
  for (const draft of modalState.colorDrafts) {
    if (draft.colorName === '__CUSTOM__' && String(draft.customColorInput || '').trim()) {
      const saved = await saveModalCustomColor(draft);
      if (!saved) return;
    }
  }

  const resolvedColors = modalState.colorDrafts.map(resolveDraftColor);
  if (resolvedColors.some((name) => !name)) {
    modalState.errorMsg = 'Please select or enter a color for every row.';
    return;
  }
  if (new Set(resolvedColors.map((c) => c.toLowerCase())).size !== resolvedColors.length) {
    modalState.errorMsg = 'Duplicate colors are not allowed in the same style.';
    return;
  }

  resolvedColors.forEach((name) => {
    if (!findColorMatch(name)) colorOptions.value.push(name);
  });

  const targetStyle = orderForm.styles[modalState.targetStyleIndex];
  if (targetStyle) {
    targetStyle.colors = buildStyleColors(resolvedColors, targetStyle.colors);
    targetStyle.colorsConfigured = true;
  }
  closeColorAssignModal();
};

const isColorUsedInOtherRow = (style, currentRowId, option) =>
  style.colors.some(
    (r) =>
      r.id !== currentRowId &&
      String(r.colorName || '').toLowerCase() === String(option || '').toLowerCase()
  );

const addStyle = () => orderForm.styles.push(createEmptyStyle());
const removeStyle = (styleIndex) => {
  if (orderForm.styles.length > 1) orderForm.styles.splice(styleIndex, 1);
};

const sumRows = (style, key) =>
  style.colors.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);

const getStyleTotal = (style) => sumRows(style, 'qty');
const getStyleFabricGrayTotal = (style) => sumRows(style, 'fabricQty');
const getStyleFabricFinishedTotal = (style) => sumRows(style, 'fabricKnitting');
const getPoGrandTotal = () => orderForm.styles.reduce((sum, style) => sum + getStyleTotal(style), 0);

const normalizeStyle = (st) => {
  const colorRows = Array.isArray(st.colorRows)
    ? st.colorRows
    : Array.isArray(st.colors)
      ? st.colors.map((c) => (typeof c === 'string' ? { colorName: c, qty: 0, fabricQty: 0 } : c))
      : [];

  return {
    styleNo: st.styleNo || '',
    item: st.item || '',
    poReceivedDate: st.poReceivedDate || '',
    poShipDate: st.poShipDate || '',
    styleTotal: Number(st.styleTotal) || colorRows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
    colorRows
  };
};

const normalizePoRecord = (raw) => {
  const styles = Array.isArray(raw.styles) ? raw.styles.map(normalizeStyle) : [];
  const totalQty = styles.reduce(
    (sum, s) =>
      sum +
      (Array.isArray(s.colorRows)
        ? s.colorRows.reduce((rSum, r) => rSum + (Number(r.qty) || 0), 0)
        : Number(s.styleTotal) || 0),
    0
  );
  const fabricQtyTotal = styles.reduce(
    (sum, s) =>
      sum + (s.colorRows || []).reduce((rSum, r) => rSum + (Number(r.fabricQty) || 0), 0),
    0
  );

  const factories = new Set();
  const items = new Set();
  styles.forEach((s) => {
    if (s.item) items.add(s.item);
    (s.colorRows || []).forEach((r) => {
      if (r.factoryName) factories.add(r.factoryName);
    });
  });

  const poNo = (raw.poNo || '').trim();
  const buyer = (raw.buyer || '').trim();

  return {
    key: raw.key || `${poNo}__${buyer}`,
    buyer,
    poNo,
    poReceivedDate: raw.poReceivedDate || '',
    poShipDate: raw.poShipDate || '',
    isShipped: Boolean(raw.isShipped),
    shippedAt: raw.shippedAt || '',
    styleCount: styles.length,
    items: Array.from(items),
    factories: Array.from(factories),
    totalQty: Number(raw.grandTotal) || totalQty,
    fabricQtyTotal,
    styles
  };
};

const upsertCurrentFormIntoPoTable = (payload, explicitKey = '', previousKey = '') => {
  const normalized = normalizePoRecord({
    ...payload,
    key: explicitKey || editingPoKey.value || undefined
  });
  const oldKey = previousKey || editingPoKey.value;
  if (oldKey && oldKey !== normalized.key) {
    poRecords.value = poRecords.value.filter((p) => p.key !== oldKey);
  }
  const idx = poRecords.value.findIndex((p) => p.key === normalized.key);
  if (idx >= 0) poRecords.value[idx] = normalized;
  else poRecords.value.unshift(normalized);
  editingPoKey.value = normalized.key;
};

const localDateIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const openNewOrderModal = () => {
  newOrderError.value = '';
  Object.assign(newOrderForm, {
    buyer: '',
    poNo: '',
    poReceivedDate: '',
    poShipDate: '',
    isShipped: activeOrderTab.value === 'shipment'
  });
  newOrderModalOpen.value = true;
  if (buyerOptions.value.length === 0) fetchBuyersFromApi();
};

const closeNewOrderModal = () => {
  newOrderModalOpen.value = false;
  newOrderError.value = '';
};

const saveNewOrderHeader = async () => {
  newOrderError.value = '';
  statusMessage.value = '';
  statusError.value = false;

  const cleanPo = newOrderForm.poNo.trim();
  const cleanBuyer = newOrderForm.buyer.trim();
  if (!cleanBuyer || !cleanPo) {
    newOrderError.value = 'Buyer and PO No are required.';
    return;
  }

  const payload = {
    action: 'createOrderHeader',
    buyer: cleanBuyer,
    poNo: cleanPo,
    poReceivedDate: newOrderForm.poReceivedDate,
    poShipDate: newOrderForm.poShipDate,
    applyDatesToAllStyles: false,
    isShipped: Boolean(newOrderForm.isShipped),
    shippedAt: newOrderForm.isShipped ? localDateIso() : '',
    grandTotal: 0,
    styles: []
  };

  try {
    isSaving.value = true;
    if (!isPlaceholderBackend()) await postToBackend(payload);
    else if (typeof dbAPI?.createOrderHeader === 'function') await dbAPI.createOrderHeader(payload);
    else if (typeof dbAPI?.saveOrder === 'function') await dbAPI.saveOrder(payload);

    upsertCurrentFormIntoPoTable(payload, `${cleanPo}__${cleanBuyer}`);
    activeOrderTab.value = payload.isShipped ? 'shipment' : 'running';
    statusMessage.value = `Created PO "${cleanPo}". Click Details to add styles & colors.`;
    closeNewOrderModal();
  } catch (err) {
    newOrderError.value = err.message || 'Error creating order.';
  } finally {
    isSaving.value = false;
  }
};

const togglePoShipped = async (po, checked) => {
  const prevShipped = po.isShipped;
  const prevShippedAt = po.shippedAt;

  po.isShipped = Boolean(checked);
  po.shippedAt = po.isShipped ? localDateIso() : '';
  if (editingPoKey.value === po.key) {
    orderForm.isShipped = po.isShipped;
    orderForm.shippedAt = po.shippedAt;
  }

  try {
    const reqPayload = {
      action: 'updateShipmentStatus',
      poNo: po.poNo,
      buyer: po.buyer,
      isShipped: po.isShipped,
      shippedAt: po.shippedAt
    };
    if (!isPlaceholderBackend()) await postToBackend(reqPayload);
    else if (typeof dbAPI?.updateShipmentStatus === 'function') await dbAPI.updateShipmentStatus(reqPayload);

    statusError.value = false;
    statusMessage.value = po.isShipped
      ? `Moved PO "${po.poNo}" to Shipment Order.`
      : `Moved PO "${po.poNo}" back to Running Order.`;
  } catch (err) {
    po.isShipped = prevShipped;
    po.shippedAt = prevShippedAt;
    if (editingPoKey.value === po.key) {
      orderForm.isShipped = prevShipped;
      orderForm.shippedAt = prevShippedAt;
    }
    poTableError.value = err.message || 'Failed to sync shipment status.';
  }
};

const fetchPoOrdersFromBackend = async () => {
  poTableError.value = '';
  isLoadingPos.value = true;
  try {
    if (!isPlaceholderBackend()) {
      const res = await fetch(`${APPS_SCRIPT_URL}?action=listPos`);
      if (!res.ok) throw new Error('Failed to fetch PO list.');
      const data = await res.json();
      if (Array.isArray(data.orders)) poRecords.value = data.orders.map(normalizePoRecord);
    } else {
      const data =
        typeof dbAPI?.listPos === 'function'
          ? await dbAPI.listPos()
          : typeof dbAPI?.list === 'function'
            ? await dbAPI.list()
            : null;
      const orders = Array.isArray(data) ? data : data?.orders || data?.data || [];
      poRecords.value = orders.map(normalizePoRecord);
    }
  } catch (err) {
    poTableError.value = err.message || 'Could not load PO list.';
  } finally {
    isLoadingPos.value = false;
  }
};

const openStyleColorEntryForm = (po = null) => {
  statusMessage.value = '';
  statusError.value = false;
  if (!po) return openNewOrderModal();

  editingPoKey.value = po.key;
  Object.assign(orderForm, {
    buyer: po.buyer || '',
    poNo: po.poNo || '',
    poReceivedDate: po.poReceivedDate || '',
    poShipDate: po.poShipDate || '',
    applyDatesToAllStyles: false,
    isShipped: Boolean(po.isShipped),
    shippedAt: po.shippedAt || '',
    styles: (po.styles || []).map((st) => ({
      id: createUid(),
      styleNo: st.styleNo || '',
      item: st.item || '',
      poReceivedDate: st.poReceivedDate || '',
      poShipDate: st.poShipDate || '',
      colorsConfigured: Array.isArray(st.colorRows) && st.colorRows.length > 0,
      colors: (st.colorRows || []).map((row) => ({
        id: createUid(),
        colorName: row.colorName || '',
        factoryName: row.factoryName || '',
        qty: Number(row.qty) || 0,
        fabricType: row.fabricType || '',
        fabricQty: Number(row.fabricQty) || 0,
        fabricKnitting: Number(row.fabricKnitting) || 0
      }))
    }))
  });

  if (orderForm.styles.length === 0) orderForm.styles.push(createEmptyStyle());
  entryFormOpen.value = true;

  if (buyerOptions.value.length === 0) fetchBuyersFromApi();
  if (itemOptions.value.length === 0) fetchItems();
  if (colorOptions.value.length === 0) fetchColorsFromApi();
};

const closeStyleColorEntryForm = () => {
  closeColorAssignModal();
  entryFormOpen.value = false;
};

const submitOrder = async () => {
  statusMessage.value = '';
  statusError.value = false;

  const previousKey = editingPoKey.value || '';
  const existingRecord = poRecords.value.find((p) => p.key === previousKey);
  const hasConfiguredStyles = orderForm.styles.some(
    (style) => style.colorsConfigured && style.colors.length > 0
  );

  if (hasConfiguredStyles) {
    if (orderForm.styles.some((s) => !s.colorsConfigured || s.colors.length === 0)) {
      statusError.value = true;
      statusMessage.value = 'Please assign colors for every style before saving.';
      return;
    }
    if (orderForm.styles.some((s) => s.colors.some((r) => !r.factoryName))) {
      statusError.value = true;
      statusMessage.value = 'Please select a Factory Name for every color row.';
      return;
    }
  }

  const cleanPo = orderForm.poNo.trim();
  const cleanBuyer = orderForm.buyer.trim();
  const nextStyles = hasConfiguredStyles
    ? orderForm.styles.map((style, idx) => ({
      styleIndex: idx + 1,
      styleNo: (style.styleNo || '').trim(),
      item: style.item,
      poReceivedDate: orderForm.applyDatesToAllStyles ? orderForm.poReceivedDate : style.poReceivedDate,
      poShipDate: orderForm.applyDatesToAllStyles ? orderForm.poShipDate : style.poShipDate,
      colors: style.colors.map((r) => r.colorName),
      styleTotal: getStyleTotal(style),
      colorRows: style.colors.map((row) => ({
        colorName: row.colorName,
        factoryName: row.factoryName,
        qty: Number(row.qty) || 0,
        fabricType: row.fabricType || '',
        fabricQty: Number(row.fabricQty) || 0,
        fabricKnitting: Number(row.fabricKnitting) || 0
      }))
    }))
    : existingRecord?.styles || [];

  const payload = {
    buyer: cleanBuyer,
    poNo: cleanPo,
    previousKey,
    poReceivedDate: orderForm.poReceivedDate,
    poShipDate: orderForm.poShipDate,
    applyDatesToAllStyles: orderForm.applyDatesToAllStyles,
    isShipped: Boolean(orderForm.isShipped),
    shippedAt: orderForm.isShipped ? orderForm.shippedAt || localDateIso() : '',
    grandTotal: hasConfiguredStyles ? getPoGrandTotal() : existingRecord?.totalQty || 0,
    styles: nextStyles
  };

  try {
    isSaving.value = true;
    const poKey = `${cleanPo}__${cleanBuyer}`;

    if (!isPlaceholderBackend()) {
      const result = await postToBackend({ action: 'saveOrder', ...payload });
      upsertCurrentFormIntoPoTable(payload, poKey, previousKey);
      statusMessage.value = `Saved PO "${result.poNo}" (${result.rowsInserted} rows).`;
    } else {
      if (typeof dbAPI?.saveOrder === 'function') await dbAPI.saveOrder(payload);
      upsertCurrentFormIntoPoTable(payload, poKey, previousKey);
      statusMessage.value = `Updated PO "${payload.poNo}" in ${payload.isShipped ? 'Shipment Order' : 'Running Order'}.`;
    }
    activeOrderTab.value = payload.isShipped ? 'shipment' : 'running';
  } catch (err) {
    statusError.value = true;
    statusMessage.value = err.message || 'Error saving order.';
  } finally {
    isSaving.value = false;
  }
};

const runningPoRecords = computed(() => poRecords.value.filter((po) => !po.isShipped));
const shipmentPoRecords = computed(() => poRecords.value.filter((po) => po.isShipped));

const filteredPoRecords = computed(() => {
  const q = poSearch.value.trim().toLowerCase();
  const list = activeOrderTab.value === 'shipment' ? shipmentPoRecords.value : runningPoRecords.value;
  return list.filter((po) => {
    if (poBuyerFilter.value && po.buyer !== poBuyerFilter.value) return false;
    if (poFactoryFilter.value && !po.factories.includes(poFactoryFilter.value)) return false;
    if (!q) return true;
    return (
      po.poNo.toLowerCase().includes(q) ||
      po.buyer.toLowerCase().includes(q) ||
      po.items.some((it) => it.toLowerCase().includes(q)) ||
      (po.styles || []).some((st) => (st.styleNo || '').toLowerCase().includes(q))
    );
  });
});

const getShipMonthKey = (dateStr) => {
  const match = String(dateStr || '').trim().match(/^(\d{4}-\d{2})/);
  return match ? match[1] : 'NO_DATE';
};

const formatShipMonthLabel = (monthKey) => {
  if (monthKey === 'NO_DATE') return 'No Ship Date';
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, (month || 1) - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric'
  });
};

const shipMonthGroups = computed(() => {
  const map = new Map();
  for (const po of filteredPoRecords.value) {
    const key = getShipMonthKey(po.poShipDate);
    if (!map.has(key)) {
      map.set(key, { monthKey: key, label: formatShipMonthLabel(key), orders: [], totalQty: 0, fabricQtyTotal: 0 });
    }
    const g = map.get(key);
    g.orders.push(po);
    g.totalQty += Number(po.totalQty) || 0;
    g.fabricQtyTotal += Number(po.fabricQtyTotal) || 0;
  }

  return Array.from(map.values())
    .sort((a, b) => (a.monthKey === 'NO_DATE' ? 1 : b.monthKey === 'NO_DATE' ? -1 : a.monthKey.localeCompare(b.monthKey)))
    .map((group) => {
      const buyerMap = new Map();
      for (const po of group.orders) {
        const buyerName = (po.buyer || '').trim() || 'Unspecified Buyer';
        if (!buyerMap.has(buyerName)) {
          buyerMap.set(buyerName, { buyer: buyerName, orders: [], totalQty: 0, fabricQtyTotal: 0 });
        }
        const sub = buyerMap.get(buyerName);
        sub.orders.push(po);
        sub.totalQty += Number(po.totalQty) || 0;
        sub.fabricQtyTotal += Number(po.fabricQtyTotal) || 0;
      }
      return {
        ...group,
        buyerGroups: Array.from(buyerMap.values()).sort((a, b) => a.buyer.localeCompare(b.buyer))
      };
    });
});

const filteredPoGrandTotal = computed(() =>
  filteredPoRecords.value.reduce((sum, po) => sum + (Number(po.totalQty) || 0), 0)
);
const filteredPoFabricTotal = computed(() =>
  filteredPoRecords.value.reduce((sum, po) => sum + (Number(po.fabricQtyTotal) || 0), 0)
);

onMounted(async () => {
  await Promise.all([
    fetchBuyersFromApi(),
    fetchItems(),
    fetchColorsFromApi(),
    fetchPoOrdersFromBackend()
  ]);
});
</script>

<template>
  <div class="page-stack">
    <section class="po-card po-list-card">
      <div class="excel-sheet-bar">
        <span>Order Master · PO Matrix</span>
        <span class="sheet-meta-chip">
          {{ activeOrderTab === 'shipment' ? 'Shipment Orders' : 'Running Orders' }} · {{ filteredPoRecords.length }} POs
        </span>
      </div>

      <div class="po-list-head">
        <div class="order-tabs" role="tablist" aria-label="Order Status">
          <button type="button" role="tab" :aria-selected="activeOrderTab === 'running'" class="order-tab"
            :class="{ active: activeOrderTab === 'running' }" @click="activeOrderTab = 'running'">
            Running Order <span class="po-count-pill">{{ runningPoRecords.length }}</span>
          </button>
          <button type="button" role="tab" :aria-selected="activeOrderTab === 'shipment'" class="order-tab"
            :class="{ active: activeOrderTab === 'shipment' }" @click="activeOrderTab = 'shipment'">
            Shipment Order <span class="po-count-pill po-count-ship">{{ shipmentPoRecords.length }}</span>
          </button>
        </div>

        <div class="po-list-filters">
          <label class="po-check" for="group-ship-month">
            <input id="group-ship-month" v-model="groupByShipMonth" type="checkbox" />
            <span>Ship Month Subtotal</span>
          </label>
          <label v-if="groupByShipMonth" class="po-check po-check-buyer" for="group-buyer-month">
            <input id="group-buyer-month" v-model="groupByBuyerInMonth" type="checkbox" />
            <span>Buyer Subtotal</span>
          </label>
          <input v-model="poSearch" type="text" class="po-control po-search-input"
            placeholder="Search PO No, Buyer, Style, Item..." />
          <select v-model="poBuyerFilter" class="po-control" aria-label="Filter by Buyer">
            <option value="">{{ isLoadingBuyers ? 'Loading Buyers...' : 'All Buyers' }}</option>
            <option v-for="b in buyerOptions" :key="b" :value="b">{{ b }}</option>
          </select>
          <select v-model="poFactoryFilter" class="po-control" aria-label="Filter by Factory">
            <option value="">All Factories</option>
            <option v-for="f in factoryOptions" :key="f" :value="f">{{ f }}</option>
          </select>
          <button type="button" class="po-btn po-btn-outline" :disabled="isLoadingPos" @click="fetchPoOrdersFromBackend">
            {{ isLoadingPos ? 'Refreshing...' : 'Refresh' }}
          </button>
          <button type="button" class="po-btn po-btn-green" @click="openNewOrderModal">+ New Order</button>
        </div>
      </div>

      <div v-if="statusMessage && !entryFormOpen && !newOrderModalOpen" class="po-list-msg"
        :class="statusError ? 'msg-err' : 'msg-ok'">
        {{ statusMessage }}
      </div>
      <div v-if="buyerFetchError" class="po-list-msg msg-err">Buyers: {{ buyerFetchError }}</div>
      <div v-if="poTableError" class="po-list-msg msg-err">{{ poTableError }}</div>

      <div class="grid-wrap">
        <table class="grid-table po-wise-table">
          <thead>
            <tr>
              <th class="col-sl">#</th>
              <th class="col-check text-center">Shipped</th>
              <th>PO No</th>
              <th>Buyer</th>
              <th>Items</th>
              <th>Factory</th>
              <th class="col-date">Received</th>
              <th class="col-date">Ship Date</th>
              <th class="text-right">Order Qty(Pcs)</th>
              <th class="text-center col-action">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="filteredPoRecords.length === 0">
              <td colspan="10" class="style-empty">
                No {{ activeOrderTab === 'shipment' ? 'Shipment Order' : 'Running Order' }} records.
              </td>
            </tr>

            <template v-else-if="groupByShipMonth">
              <template v-for="group in shipMonthGroups" :key="group.monthKey">
                <tr class="month-group-row">
                  <td colspan="10">
                    <strong>Ship Month: {{ group.label }}</strong>
                    <span class="month-meta">({{ group.orders.length }} POs · {{ group.buyerGroups.length }} Buyers)</span>
                  </td>
                </tr>

                <template
                  v-for="bg in (groupByBuyerInMonth ? group.buyerGroups : [{ buyer: '__ALL__', orders: group.orders, totalQty: 0, fabricQtyTotal: 0 }])"
                  :key="`${group.monthKey}__${bg.buyer}`">
                  <tr v-for="(po, idx) in bg.orders" :key="po.key" class="po-row">
                    <td class="col-sl">{{ idx + 1 }}</td>
                    <td class="text-center">
                      <input type="checkbox" class="ship-checkbox" :checked="po.isShipped"
                        :aria-label="`Mark PO ${po.poNo} as shipped`"
                        @change="togglePoShipped(po, $event.target.checked)" />
                    </td>
                    <td>
                      <button type="button" class="po-link-btn" @click="openStyleColorEntryForm(po)">
                        {{ po.poNo || '—' }}
                      </button>
                    </td>
                    <td>{{ po.buyer || '—' }}</td>
                    <td>({{ po.items.join(', ') || '—' }})</td>
                    <td>{{ po.factories.join(', ') || '—' }}</td>
                    <td class="col-date">{{ po.poReceivedDate || '—' }}</td>
                    <td class="col-date">{{ po.poShipDate || '—' }}</td>
                    <td class="text-right tabular">{{ Number(po.totalQty || 0).toLocaleString() }}</td>
                    <td class="text-center po-row-actions">
                      <button type="button" class="po-btn po-btn-green po-btn-xs" @click="openStyleColorEntryForm(po)">
                        Details
                      </button>
                    </td>
                  </tr>

                  <tr v-if="groupByBuyerInMonth" class="buyer-subtotal-row">
                    <td colspan="8" class="subtotal-label">{{ bg.buyer }} Sub Total</td>
                    <td class="subtotal-val tabular">{{ bg.totalQty.toLocaleString() }}</td>
                  </tr>
                </template>

                <tr class="month-subtotal-row">
                  <td colspan="8" class="subtotal-label">{{ group.label }} Monthly Grand Total</td>
                  <td class="subtotal-val tabular">{{ group.totalQty.toLocaleString() }}</td>
                </tr>
              </template>
            </template>

            <template v-else>
              <tr v-for="(po, idx) in filteredPoRecords" :key="po.key" class="po-row">
                <td class="col-sl">{{ idx + 1 }}</td>
                <td class="text-center">
                  <input type="checkbox" class="ship-checkbox" :checked="po.isShipped"
                    :aria-label="`Mark PO ${po.poNo} as shipped`"
                    @change="togglePoShipped(po, $event.target.checked)" />
                </td>
                <td>
                  <button type="button" class="po-link-btn" @click="openStyleColorEntryForm(po)">
                    {{ po.poNo || '—' }}
                  </button>
                </td>
                <td>{{ po.buyer || '—' }}</td>
                <td>{{ po.styleCount }} ({{ po.items.join(', ') || '—' }})</td>
                <td>{{ po.factories.join(', ') || '—' }}</td>
                <td class="col-date">{{ po.poReceivedDate || '—' }}</td>
                <td class="col-date">{{ po.poShipDate || '—' }}</td>
                <td class="text-right tabular">{{ Number(po.totalQty || 0).toLocaleString() }}</td>
                <td class="text-center po-row-actions">
                  <button type="button" class="po-btn po-btn-green po-btn-xs" @click="openStyleColorEntryForm(po)">
                    Entry Form
                  </button>
                </td>
              </tr>
            </template>
          </tbody>
          <tfoot v-if="filteredPoRecords.length > 0">
            <tr class="subtotal-row grand-total-row">
              <td colspan="8" class="subtotal-label">Filtered Grand Total</td>
              <td class="subtotal-val tabular">{{ filteredPoGrandTotal.toLocaleString() }}</td>
              <td class="subtotal-val tabular">{{ filteredPoFabricTotal.toFixed(2) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>

    <Teleport to="body">
      <div v-if="newOrderModalOpen" class="modal-backdrop" @click.self="closeNewOrderModal">
        <div class="modal-panel new-order-panel" role="dialog" aria-modal="true" aria-label="New Order">
          <div class="modal-head">
            <div>
              <h3>New Order</h3>
              <p>Enter Buyer, PO No, Received Date &amp; Ship Date</p>
            </div>
            <button type="button" class="modal-close" @click="closeNewOrderModal">×</button>
          </div>
          <form class="modal-body" @submit.prevent="saveNewOrderHeader">
            <div class="po-field">
              <label for="new-buyer">Buyer <span class="req">*</span></label>
              <select id="new-buyer" v-model="newOrderForm.buyer" class="po-control full-w" required>
                <option value="" disabled>{{ isLoadingBuyers ? 'Loading Buyers...' : 'Select Buyer' }}</option>
                <option v-for="b in buyerOptions" :key="b" :value="b">{{ b }}</option>
              </select>
            </div>
            <div class="po-field">
              <label for="new-po-no">PO No <span class="req">*</span></label>
              <input id="new-po-no" v-model="newOrderForm.poNo" type="text" class="po-control full-w"
                placeholder="e.g. PO-4410" required />
            </div>
            <div class="new-order-dates">
              <div class="po-field">
                <label for="new-received-date">Received Date</label>
                <input id="new-received-date" v-model="newOrderForm.poReceivedDate" type="date" class="po-control full-w" />
              </div>
              <div class="po-field">
                <label for="new-ship-date">Ship Date</label>
                <input id="new-ship-date" v-model="newOrderForm.poShipDate" type="date" class="po-control full-w" />
              </div>
            </div>
            <label class="po-check po-check-ship" for="new-is-shipped">
              <input id="new-is-shipped" v-model="newOrderForm.isShipped" type="checkbox" />
              <span>Create directly in Shipment Order</span>
            </label>
            <div v-if="newOrderError" class="modal-error">{{ newOrderError }}</div>
            <div class="modal-foot new-order-foot">
              <button type="button" class="po-btn po-btn-outline" @click="closeNewOrderModal">Cancel</button>
              <button type="submit" class="po-btn po-btn-green" :disabled="isSaving">
                {{ isSaving ? 'Saving...' : 'Create PO' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="entryFormOpen" class="entry-backdrop" @click.self="closeStyleColorEntryForm">
        <div class="entry-panel" role="dialog" aria-modal="true" aria-label="Style and Color Entry Form">
          <div class="entry-head">
            <div>
              <h3>Style &amp; Color Entry Form <span v-if="orderForm.poNo">— {{ orderForm.poNo }}</span></h3>
              <p>{{ orderForm.buyer || 'Order' }} · {{ orderForm.isShipped ? 'Shipment Order' : 'Running Order' }}</p>
            </div>
            <button type="button" class="modal-close" @click="closeStyleColorEntryForm">×</button>
          </div>

          <form class="po-sheet entry-body" @submit.prevent="submitOrder">
            <section class="po-card po-ribbon">
              <div class="po-fields-row">
                <div class="po-field">
                  <label for="buyer-select">Buyer <span class="req">*</span></label>
                  <select id="buyer-select" v-model="orderForm.buyer" class="po-control" required>
                    <option value="" disabled>{{ isLoadingBuyers ? 'Loading Buyers...' : 'Select Buyer' }}</option>
                    <option v-for="b in buyerOptions" :key="b" :value="b">{{ b }}</option>
                  </select>
                </div>
                <div class="po-field">
                  <label for="po-no">PO No <span class="req">*</span></label>
                  <input id="po-no" v-model="orderForm.poNo" type="text" class="po-control po-no-input" required />
                </div>
                <div class="po-field">
                  <label for="po-received-date">PO Received</label>
                  <input id="po-received-date" v-model="orderForm.poReceivedDate" type="date" class="po-control date-control" />
                </div>
                <div class="po-field">
                  <label for="po-ship-date">PO Ship Date</label>
                  <input id="po-ship-date" v-model="orderForm.poShipDate" type="date" class="po-control date-control" />
                </div>
                <label class="po-check" for="apply-dates-all">
                  <input id="apply-dates-all" v-model="orderForm.applyDatesToAllStyles" type="checkbox" />
                  <span>Apply to All Styles</span>
                </label>
                <label class="po-check po-check-ship" for="po-is-shipped">
                  <input id="po-is-shipped" v-model="orderForm.isShipped" type="checkbox" />
                  <span>Move to Shipment</span>
                </label>
              </div>
              <div class="po-actions-row">
                <button type="button" class="po-btn po-btn-outline" @click="addStyle">+ Add Style</button>
                <div class="po-total-badge">
                  <span>PO Total</span>
                  <strong>{{ getPoGrandTotal().toLocaleString() }}</strong>
                </div>
              </div>
            </section>

            <section v-for="(style, styleIdx) in orderForm.styles" :key="style.id" class="po-card style-card">
              <div class="style-toolbar">
                <div class="style-toolbar-left">
                  <span class="style-badge">Style #{{ styleIdx + 1 }}</span>
                  <div class="mini-date">
                    <span>Style No</span>
                    <input v-model="style.styleNo" type="text" class="po-control style-no-input" placeholder="e.g. ST-102" />
                  </div>
                  <select v-model="style.item" class="po-control item-select" required aria-label="Item">
                    <option value="" disabled>{{ isLoadingItems ? 'Loading Items...' : 'Select Item' }}</option>
                    <option v-for="item in itemOptions" :key="item" :value="item">{{ item }}</option>
                  </select>
                  <div class="mini-date">
                    <span>Recv</span>
                    <input v-model="style.poReceivedDate" type="date" class="po-control date-control"
                      :disabled="orderForm.applyDatesToAllStyles" />
                  </div>
                  <div class="mini-date">
                    <span>Ship</span>
                    <input v-model="style.poShipDate" type="date" class="po-control date-control"
                      :disabled="orderForm.applyDatesToAllStyles" />
                  </div>
                  <button type="button" class="po-btn po-btn-green" @click="openStyleColorModal(styleIdx)">
                    {{ style.colorsConfigured ? `Edit Colors (${style.colors.length})` : 'Assign Colors' }}
                  </button>
                </div>
                <div class="style-toolbar-right">
                  <span class="style-subtotal">Style Total: <strong>{{ getStyleTotal(style).toLocaleString() }}</strong></span>
                  <button v-if="orderForm.styles.length > 1" type="button" class="po-btn po-btn-danger"
                    @click="removeStyle(styleIdx)">Remove</button>
                </div>
              </div>

              <div v-if="itemFetchError" class="po-list-msg msg-err">Items debug: {{ itemFetchError }}</div>
              <div v-if="!style.colorsConfigured" class="style-empty">
                Click <strong>Assign Colors</strong> to set colors independently for Style #{{ styleIdx + 1 }}.
              </div>

              <div v-else class="grid-wrap" @keydown="handleGridKeydown">
                <table class="grid-table excel-entry-grid">
                  <thead>
                    <tr>
                      <th class="col-sl">#</th>
                      <th class="col-color">Color</th>
                      <th class="col-factory">Factory Name</th>
                      <th class="col-fabric">Fabric Type</th>
                      <th class="col-qty">Color Qty</th>
                      <th class="col-qty">Fabric Qty(gray)(Kg)</th>
                      <th class="col-qty">Fabric Qty(Finished)(Kg)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(colorRow, colorIdx) in style.colors" :key="colorRow.id">
                      <td class="col-sl">{{ colorIdx + 1 }}</td>
                      <td>
                        <select v-model="colorRow.colorName" class="cell-select" required>
                          <option value="" disabled>{{ isLoadingColors ? 'Loading Colors...' : 'Select Color' }}</option>
                          <option v-for="opt in colorOptions" :key="opt" :value="opt"
                            :disabled="isColorUsedInOtherRow(style, colorRow.id, opt)">{{ opt }}</option>
                        </select>
                      </td>
                      <td>
                        <select v-model="colorRow.factoryName" class="cell-select" required>
                          <option value="" disabled>Select Factory</option>
                          <option v-for="factory in factoryOptions" :key="factory" :value="factory">{{ factory }}</option>
                        </select>
                      </td>
                      <td>
                        <select v-model="colorRow.fabricType" class="cell-select">
                          <option value="">Select Fabric</option>
                          <option v-for="fabric in fabricTypeOptions" :key="fabric" :value="fabric">{{ fabric }}</option>
                        </select>
                      </td>
                      <td>
                        <input v-model.number="colorRow.qty" type="number" min="0" step="1"
                          class="cell-input no-spinner" @focus="$event.target.select()" />
                      </td>
                      <td>
                        <input v-model.number="colorRow.fabricQty" type="number" min="0" step="0.01"
                          class="cell-input" @focus="$event.target.select()" />
                      </td>
                      <td>
                        <input v-model.number="colorRow.fabricKnitting" type="number" min="0" step="0.01"
                          class="cell-input" @focus="$event.target.select()" />
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr class="subtotal-row">
                      <td colspan="4" class="subtotal-label">Style Total</td>
                      <td class="subtotal-val tabular">{{ getStyleTotal(style).toLocaleString() }}</td>
                      <td class="subtotal-val tabular">{{ getStyleFabricGrayTotal(style).toFixed(2) }}</td>
                      <td class="subtotal-val tabular">{{ getStyleFabricFinishedTotal(style).toFixed(2) }}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            <footer class="po-card po-footer">
              <div class="footer-meta">
                <span>Styles: <strong>{{ orderForm.styles.length }}</strong></span>
                <span>Grand Total: <strong>{{ getPoGrandTotal().toLocaleString() }}</strong></span>
                <span v-if="statusMessage" :class="statusError ? 'msg-err' : 'msg-ok'">{{ statusMessage }}</span>
              </div>
              <div class="po-actions-row">
                <button type="button" class="po-btn po-btn-outline" @click="closeStyleColorEntryForm">Close</button>
                <button type="submit" class="po-btn po-btn-green po-btn-lg" :disabled="isSaving">
                  {{ isSaving ? 'Saving...' : 'Save Order' }}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="modalState.isOpen" class="modal-backdrop" @click.self="closeColorAssignModal">
        <div class="modal-panel" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div>
              <h3>
                Assign Colors — {{ modalState.styleLabel }}
                <span v-if="modalState.styleNo">[{{ modalState.styleNo }}]</span>
                <span v-if="modalState.poNo">({{ modalState.poNo }})</span>
              </h3>
              <p>{{ modalState.buyer || 'No Buyer' }} · Independent per style</p>
            </div>
            <button type="button" class="modal-close" @click="closeColorAssignModal">×</button>
          </div>
          <div class="modal-body">
            <div v-if="colorSaveNotice" class="modal-notice">{{ colorSaveNotice }}</div>
            <div v-if="colorFetchError" class="modal-error">Colors debug: {{ colorFetchError }}</div>
            <div class="modal-step">
              <label for="modal-total-colors">1. Total Colors</label>
              <input id="modal-total-colors" :value="modalState.totalColorCount" type="number" min="1" max="50"
                class="po-control count-input" @input="syncColorDraftsCount($event.target.value)" />
            </div>
            <div class="modal-step">
              <span class="step-label">2. Assign Colors ({{ modalState.colorDrafts.length }})</span>
              <div class="draft-list">
                <div v-for="(draft, idx) in modalState.colorDrafts" :key="draft.id" class="draft-row">
                  <span class="draft-idx">{{ idx + 1 }}</span>
                  <select v-model="draft.colorName" class="po-control draft-select" @change="handleModalColorChange(draft)">
                    <option value="" disabled>{{ isLoadingColors ? 'Loading Colors...' : 'Select Color' }}</option>
                    <option v-for="opt in colorOptions" :key="opt" :value="opt"
                      :disabled="isColorTakenByOtherDraft(opt, draft.id)">{{ opt }}</option>
                    <option value="__CUSTOM__">+ Custom Color...</option>
                  </select>
                  <div v-if="draft.colorName === '__CUSTOM__'" class="custom-inline">
                    <input v-model="draft.customColorInput" type="text" class="po-control custom-input"
                      placeholder="Color name" @keydown.enter.prevent="saveModalCustomColor(draft)" />
                    <button type="button" class="po-btn po-btn-green" :disabled="addingColorDraftId === draft.id"
                      @click="saveModalCustomColor(draft)">
                      {{ addingColorDraftId === draft.id ? 'Saving...' : 'Add' }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div v-if="modalState.errorMsg" class="modal-error">{{ modalState.errorMsg }}</div>
          </div>
          <div class="modal-foot">
            <button type="button" class="po-btn po-btn-outline" @click="closeColorAssignModal">Cancel</button>
            <button type="button" class="po-btn po-btn-green" :disabled="Boolean(addingColorDraftId)"
              @click="applyColorsToStyle">Apply to {{ modalState.styleLabel }}</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.page-stack { display: flex; flex-direction: column; gap: 8px; }
.po-sheet { display: flex; flex-direction: column; gap: 6px; padding: 6px; background: #d9e2ec; color: #0f172a; font-family: 'Calibri', 'Segoe UI', Arial, sans-serif; font-size: 12px; }
.po-card { background: #ffffff; border: 1px solid #8fa3b8; border-radius: 0; }
.excel-sheet-bar { display: flex; align-items: center; justify-content: space-between; padding: 4px 10px; background: #217346; color: #ffffff; font-size: 11px; font-weight: 700; }
.sheet-meta-chip { font-weight: 500; color: #dcfce7; }
.po-ribbon, .po-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px; padding: 6px 8px; background: #f3f6f9; }
.po-ribbon, .po-footer { flex-shrink: 0; }
.po-fields-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px; }
.po-field { display: flex; flex-direction: column; gap: 2px; }
.po-field label { font-size: 10px; font-weight: 700; color: #334155; text-transform: uppercase; }
.req { color: #dc2626; }

.po-control { height: 25px; padding: 0 6px; border: 1px solid #8fa3b8; border-radius: 0; background: #ffffff; color: #0f172a; font-family: inherit; font-size: 11.5px; box-sizing: border-box; }
.po-control:focus { outline: 2px solid #217346; outline-offset: -1px; }
.po-control:disabled { background: #eef2f6; color: #64748b; cursor: not-allowed; }
.full-w { width: 100%; }
.po-no-input { width: 115px; }
.style-no-input { width: 110px; }
.date-control { width: 118px; }
.item-select { min-width: 124px; }
.count-input { width: 76px; }
.custom-input { width: 115px; }
.po-search-input { width: 215px; }
.new-order-panel { max-width: 420px; }
.new-order-dates { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.new-order-foot { padding-top: 8px; }

.po-check { display: inline-flex; align-items: center; gap: 4px; height: 25px; padding: 0 7px; border: 1px solid #8fa3b8; background: #e2efda; color: #14532d; font-size: 11px; font-weight: 600; cursor: pointer; user-select: none; }
.po-check-ship { background: #ddebf7; color: #1f4e78; }
.po-check-buyer { background: #f2f2f2; color: #334155; }
.po-check input { margin: 0; }

.po-actions-row { display: flex; align-items: center; gap: 6px; }
.po-total-badge { display: inline-flex; align-items: center; gap: 6px; height: 25px; padding: 0 9px; border: 1px solid #217346; background: #e2efda; color: #14532d; }
.po-total-badge span { font-size: 10px; font-weight: 700; text-transform: uppercase; }
.po-total-badge strong { font-size: 12px; font-variant-numeric: tabular-nums; }

.style-card { flex-shrink: 0; overflow: hidden; }
.style-toolbar { position: sticky; top: 0; z-index: 3; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px; padding: 5px 8px; background: #e9eef5; border-bottom: 1px solid #8fa3b8; }
.style-toolbar-left, .style-toolbar-right { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.style-badge { display: inline-flex; align-items: center; height: 22px; padding: 0 7px; background: #217346; color: #ffffff; font-size: 10.5px; font-weight: 700; }
.mini-date { display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; font-weight: 600; color: #334155; }
.style-subtotal { font-size: 11.5px; font-variant-numeric: tabular-nums; }
.style-empty { padding: 10px 8px; text-align: center; color: #475569; background: #ffffff; font-size: 11.5px; }

.grid-wrap { width: 100%; max-height: 460px; overflow: auto; scrollbar-gutter: stable; background: #ffffff; scrollbar-width: thin; scrollbar-color: #8fa3b8 #eef2f6; }
.style-card .grid-wrap { max-height: 240px; }
.grid-table { width: 100%; border-collapse: collapse; text-align: center; }
.grid-table thead th { position: sticky; top: 0; z-index: 2; padding: 5px 6px; background: #d9e1f2; color: #1e293b; font-size: 10.5px; font-weight: 700; text-transform: uppercase; border: 1px solid #9bb0c6; white-space: nowrap; }
.grid-table td { border: 1px solid #cbd5e1; padding: 0 6px; height: 26px; font-size: 11.5px; vertical-align: middle; }
.po-row:hover td { background: #f4f9f6; }

.col-sl { width: 38px; text-align: center !important; background: #e9eef5; color: #334155; font-weight: 700; font-size: 11px; padding: 0 !important; }
.col-check { width: 64px; }
.col-date { white-space: nowrap; }
.col-action { width: 78px; }
.col-color { width: 155px; }
.col-factory { width: 120px; }
.col-qty { width: 112px; text-align: right !important; }
.col-fabric { width: 145px; }

.ship-checkbox { width: 14px; height: 14px; cursor: pointer; accent-color: #217346; vertical-align: middle; }
.excel-entry-grid td { padding: 0; }
.cell-select, .cell-input { width: 100%; height: 26px; padding: 0 6px; border: none; background: transparent; color: #0f172a; font-family: inherit; font-size: 11.5px; box-sizing: border-box; display: block; }
.cell-select { font-weight: 500; cursor: pointer; }
.cell-input { text-align: right; font-variant-numeric: tabular-nums; }
.no-spinner::-webkit-outer-spin-button, .no-spinner::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.no-spinner { -moz-appearance: textfield; }
.cell-select:focus, .cell-input:focus { outline: 2px solid #217346; outline-offset: -2px; background: #f0fdf4; position: relative; z-index: 1; }

.grid-table tfoot { position: sticky; bottom: 0; z-index: 2; }
.subtotal-row td { background: #edf2f7; border-top: 1.5px solid #64748b; border-bottom: 1.5px solid #64748b; font-weight: 700; height: 26px; }
.grand-total-row td { border-top: 2px solid #217346; border-bottom: 3px double #217346; }
.subtotal-label { padding: 0 8px !important; text-align: right !important; color: #1e293b; font-size: 10.5px; text-transform: uppercase; }
.subtotal-val { padding: 0 6px !important; text-align: right !important; color: #14532d; background: #e2efda !important; }
.month-group-row td { background: #d9e1f2; font-size: 11px; padding: 4px 8px; border-top: 1.5px solid #64748b; border-bottom: 1px solid #9bb0c6; text-align: left; }
.buyer-subtotal-row td { background: #ddebf7; border-top: 1px solid #8fa3b8; border-bottom: 1px solid #8fa3b8; font-weight: 700; color: #1f4e78; }
.month-meta { margin-left: 6px; color: #334155; font-weight: 600; }
.month-subtotal-row td { background: #e2efda; border-top: 1px solid #217346; border-bottom: 1.5px solid #217346; font-weight: 700; color: #14532d; }

.footer-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: #334155; font-size: 11.5px; }
.msg-ok { color: #15803d; font-weight: 700; }
.msg-err { color: #dc2626; font-weight: 700; }

.po-btn { height: 25px; padding: 0 9px; font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer; white-space: nowrap; border: 1px solid transparent; }
.po-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.po-btn-outline { background: #ffffff; border-color: #8fa3b8; color: #0f172a; }
.po-btn-outline:hover:not(:disabled) { background: #e9eef5; }
.po-btn-green { background: #217346; border-color: #185734; color: #ffffff; }
.po-btn-green:hover:not(:disabled) { background: #185734; }
.po-btn-danger { background: #fef2f2; border-color: #fca5a5; color: #b91c1c; }
.po-btn-danger:hover:not(:disabled) { background: #fee2e2; }
.po-btn-lg { height: 28px; padding: 0 14px; }
.po-btn-xs { height: 21px; padding: 0 6px; font-size: 10.5px; }

.po-link-btn { border: none; background: transparent; padding: 0; color: #217346; font-size: 11.5px; font-weight: 700; text-decoration: underline; cursor: pointer; }
.po-list-card { margin: 4px; font-family: 'Calibri', 'Segoe UI', Arial, sans-serif; font-size: 11.5px; overflow: hidden; }
.po-list-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 8px; background: #f3f6f9; border-bottom: 1px solid #8fa3b8; }
.order-tabs { display: inline-flex; gap: 2px; }
.order-tab { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border: 1px solid #8fa3b8; background: #ffffff; color: #334155; font-size: 11.5px; font-weight: 700; cursor: pointer; }
.order-tab.active { background: #217346; border-color: #185734; color: #ffffff; }
.po-count-pill { padding: 1px 6px; border-radius: 2px; background: #e2efda; color: #14532d; font-size: 10.5px; font-weight: 700; }
.po-count-ship { background: #ddebf7; color: #1f4e78; }
.order-tab.active .po-count-pill { background: rgba(255, 255, 255, 0.22); color: #ffffff; }
.po-list-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.po-list-msg { padding: 5px 8px; background: #fffbeb; border-bottom: 1px solid #cbd5e1; }
.po-wise-table th.text-right, .po-wise-table td.text-right { text-align: right; }
.po-wise-table th.text-center, .po-wise-table td.text-center { text-align: center; }
.tabular { font-variant-numeric: tabular-nums; }
.po-row-actions { display: inline-flex; gap: 4px; align-items: center; height: 26px; }

.entry-backdrop, .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); display: flex; align-items: center; justify-content: center; padding: 12px; z-index: 2000; }
.modal-backdrop { z-index: 2100; padding: 10px; }
.entry-panel { width: 100%; max-width: 1180px; height: 90vh; max-height: 90vh; min-height: 0; display: flex; flex-direction: column; background: #d9e2ec; border: 1px solid #217346; overflow: hidden; box-shadow: 0 18px 40px rgba(0, 0, 0, 0.3); }
.modal-panel { width: 100%; max-width: 460px; max-height: 86vh; min-height: 0; display: flex; flex-direction: column; background: #ffffff; border: 1px solid #217346; overflow: hidden; box-shadow: 0 14px 30px rgba(0, 0, 0, 0.25); }
.entry-head, .modal-head { flex-shrink: 0; display: flex; justify-content: space-between; align-items: center; padding: 7px 12px; background: #217346; color: #ffffff; }
.entry-head h3, .modal-head h3 { margin: 0; font-size: 13px; }
.entry-head p, .modal-head p { margin: 1px 0 0; font-size: 10.5px; color: #dcfce7; }
.entry-body { flex: 1 1 auto; min-height: 0; overflow-y: scroll; overflow-x: auto; scrollbar-gutter: stable both-edges; scrollbar-width: thin; scrollbar-color: #217346 #cbd5e1; }
.modal-close { width: 22px; height: 22px; border: 1px solid rgba(255, 255, 255, 0.5); background: rgba(0, 0, 0, 0.18); color: #ffffff; font-size: 15px; line-height: 1; cursor: pointer; }
.modal-body { flex: 1 1 auto; min-height: 0; padding: 10px 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
.modal-step { display: flex; flex-direction: column; gap: 4px; }
.modal-step label, .step-label { font-size: 10.5px; font-weight: 700; color: #334155; }
.draft-list { display: flex; flex-direction: column; gap: 5px; }
.draft-row { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; padding: 5px 6px; background: #f8fafc; border: 1px solid #cbd5e1; }
.draft-idx { width: 16px; text-align: center; font-weight: 700; font-size: 11px; color: #475569; }
.draft-select { flex: 1 1 150px; }
.custom-inline { display: flex; align-items: center; gap: 4px; }
.modal-notice { padding: 5px 8px; background: #e2efda; border: 1px solid #217346; color: #14532d; font-size: 11px; font-weight: 600; }
.modal-error { padding: 5px 8px; background: #fef2f2; border: 1px solid #fca5a5; color: #b91c1c; font-size: 11px; font-weight: 600; }
.modal-foot { flex-shrink: 0; display: flex; justify-content: flex-end; gap: 6px; padding: 8px 12px; background: #f3f6f9; border-top: 1px solid #8fa3b8; }

.grid-wrap::-webkit-scrollbar,
.entry-body::-webkit-scrollbar,
.modal-body::-webkit-scrollbar { width: 12px; height: 12px; }
.grid-wrap::-webkit-scrollbar-track,
.entry-body::-webkit-scrollbar-track,
.modal-body::-webkit-scrollbar-track { background: #e2e8f0; border-left: 1px solid #94a3b8; border-top: 1px solid #cbd5e1; }
.grid-wrap::-webkit-scrollbar-thumb,
.entry-body::-webkit-scrollbar-thumb,
.modal-body::-webkit-scrollbar-thumb { background: #64748b; border: 2px solid #e2e8f0; border-radius: 0; }
.grid-wrap::-webkit-scrollbar-thumb:hover,
.entry-body::-webkit-scrollbar-thumb:hover,
.modal-body::-webkit-scrollbar-thumb:hover { background: #217346; }
</style>