<script setup>
import { onMounted, reactive, ref, watch } from 'vue';

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec';

const DEFAULT_BUYERS = [
  'H&M',
  'Zara / Inditex',
  'Primark',
  'Target',
  'Walmart',
  'Next',
  'C&A'
];

const DEFAULT_ITEMS = [
  'T-Shirt',
  'Polo Shirt',
  'Hoodie',
  'Sweatshirt',
  'Tank Top',
  'Joggers',
  'Shorts'
];

const DEFAULT_FACTORIES = [
  'ACL',
  'AKL',
];

const DEFAULT_FABRIC_TYPES = [
  'Single Jersey',
  'Pique',
  'French Terry',
  'Fleece',
  'Rib 1x1',
  'Interlock'
];

const DEFAULT_COLOR_OPTIONS = [
  'Black',
  'White',
  'Navy',
  'Red',
  'Royal Blue',
  'Olive',
  'Charcoal',
  'Maroon'
];

const buyerOptions = ref([...DEFAULT_BUYERS]);
const itemOptions = ref([...DEFAULT_ITEMS]);
const factoryOptions = ref([...DEFAULT_FACTORIES]);
const fabricTypeOptions = ref([...DEFAULT_FABRIC_TYPES]);
const colorOptions = ref([...DEFAULT_COLOR_OPTIONS]);

const isSaving = ref(false);
const statusMessage = ref('');
const statusError = ref(false);

onMounted(async () => {
  // Optional: load buyers, items, factories, fabric types, and colors from your backend/library API
});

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
  styleNo: '',
  buyer: '',
  isLoadingPo: false,
  totalColorCount: 3,
  colorDrafts: [],
  errorMsg: ''
});

const buildStyleColors = (colorsList = [], existingColors = [], defaultFactory = '') => {
  const existingByColor = new Map(existingColors.map((c) => [c.colorName, c]));

  return colorsList.map((colorName, idx) => {
    const prev = existingByColor.get(colorName) || existingColors[idx];
    return {
      id: prev?.id || createUid(),
      colorName,
      factoryName: prev?.factoryName || defaultFactory || '',
      qty: prev ? Number(prev.qty) || 0 : 0,
      fabricType: prev?.fabricType || '',
      fabricQty: prev ? Number(prev.fabricQty) || 0 : 0,
      fabricKnitting: prev ? Number(prev.fabricKnitting) || 0 : 0,
      fabricBalance: prev ? Number(prev.fabricBalance) || 0 : 0,
      fabricDyeing: prev ? Number(prev.fabricDyeing) || 0 : 0
    };
  });
};

const orderForm = reactive({
  buyer: '',
  poNo: '',
  poReceivedDate: '',
  poShipDate: '',
  applyDatesToAllStyles: false,
  styles: []
});

const applyPoDatesToAllStyles = () => {
  orderForm.styles.forEach((style) => {
    style.poReceivedDate = orderForm.poReceivedDate;
    style.poShipDate = orderForm.poShipDate;
  });
};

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
    if (checked) {
      applyPoDatesToAllStyles();
    }
  }
);

const syncColorDraftsCount = (count) => {
  const safeCount = Math.max(1, Math.min(50, Number(count) || 1));
  modalState.totalColorCount = safeCount;

  if (modalState.colorDrafts.length < safeCount) {
    const needed = safeCount - modalState.colorDrafts.length;
    for (let i = 0; i < needed; i++) {
      modalState.colorDrafts.push(createColorDraft());
    }
  } else if (modalState.colorDrafts.length > safeCount) {
    modalState.colorDrafts.splice(safeCount);
  }
};

const fetchStyleColorsFromBackend = async (poNo, styleNo) => {
  return null;
};

const openStyleColorModal = async (styleIndex) => {
  const style = orderForm.styles[styleIndex];
  if (!style) return;

  const currentPoNo = orderForm.poNo.trim();
  const currentStyleNo = style.styleNo.trim();

  modalState.targetStyleIndex = styleIndex;
  modalState.poNo = currentPoNo;
  modalState.styleNo = currentStyleNo || `Style #${styleIndex + 1}`;
  modalState.buyer = orderForm.buyer;
  modalState.errorMsg = '';
  modalState.isLoadingPo = true;
  modalState.isOpen = true;

  try {
    const backendColors =
      currentPoNo && currentStyleNo
        ? await fetchStyleColorsFromBackend(currentPoNo, currentStyleNo)
        : null;

    const existingColors = style.colors.map((c) => c.colorName).filter(Boolean);
    const sourceColors =
      Array.isArray(backendColors) && backendColors.length > 0
        ? backendColors
        : existingColors;

    const targetCount = sourceColors.length > 0 ? sourceColors.length : 3;
    modalState.totalColorCount = targetCount;

    modalState.colorDrafts = Array.from({ length: targetCount }, (_, idx) => {
      const existingColor = sourceColors[idx];
      if (!existingColor) return createColorDraft();
      const isKnown = colorOptions.value.includes(existingColor);
      return isKnown
        ? createColorDraft(existingColor, '')
        : createColorDraft('__CUSTOM__', existingColor);
    });
  } finally {
    modalState.isLoadingPo = false;
  }
};

const closeColorAssignModal = () => {
  modalState.isOpen = false;
  modalState.errorMsg = '';
};

const isColorTakenByOtherDraft = (colorName, currentDraftId) => {
  return modalState.colorDrafts.some(
    (d) => d.id !== currentDraftId && d.colorName === colorName
  );
};

const handleModalColorChange = (draft) => {
  if (draft.colorName !== '__CUSTOM__') {
    draft.customColorInput = '';
  }
};

const saveModalCustomColor = (draft) => {
  const clean = draft.customColorInput.trim();
  if (!clean) return;
  if (!colorOptions.value.includes(clean)) {
    colorOptions.value.push(clean);
  }
  draft.colorName = clean;
  draft.customColorInput = '';
};

const resolveDraftColor = (draft) => {
  if (draft.colorName === '__CUSTOM__') {
    return draft.customColorInput.trim();
  }
  return draft.colorName.trim();
};

const applyColorsToStyle = () => {
  const resolvedColors = modalState.colorDrafts.map((d) => resolveDraftColor(d));
  if (resolvedColors.some((name) => !name)) {
    modalState.errorMsg = 'Please select or enter a color for every row.';
    return;
  }

  const uniqueColors = new Set(resolvedColors);
  if (uniqueColors.size !== resolvedColors.length) {
    modalState.errorMsg = 'Duplicate colors are not allowed in the same style.';
    return;
  }

  resolvedColors.forEach((name) => {
    if (!colorOptions.value.includes(name)) {
      colorOptions.value.push(name);
    }
  });

  const targetStyle = orderForm.styles[modalState.targetStyleIndex];
  if (targetStyle) {
    targetStyle.colors = buildStyleColors(resolvedColors, targetStyle.colors);
    targetStyle.colorsConfigured = true;
  }

  closeColorAssignModal();
};

const isColorUsedInOtherRow = (style, currentRowId, option) => {
  return style.colors.some((r) => r.id !== currentRowId && r.colorName === option);
};

const addStyle = () => {
  orderForm.styles.push(createEmptyStyle());
};

const removeStyle = (styleIndex) => {
  if (orderForm.styles.length > 1) {
    orderForm.styles.splice(styleIndex, 1);
  }
};

const getStyleTotal = (style) => {
  return style.colors.reduce((sum, row) => sum + (Number(row.qty) || 0), 0);
};

const getPoGrandTotal = () => {
  return orderForm.styles.reduce((sum, style) => sum + getStyleTotal(style), 0);
};

const submitOrder = async () => {
  statusMessage.value = '';
  statusError.value = false;

  const missingColors = orderForm.styles.some(
    (style) => !style.colorsConfigured || style.colors.length === 0
  );
  if (missingColors) {
    statusError.value = true;
    statusMessage.value = 'Please assign colors for every style before saving.';
    return;
  }

  const missingFactory = orderForm.styles.some((style) =>
    style.colors.some((row) => !row.factoryName)
  );
  if (missingFactory) {
    statusError.value = true;
    statusMessage.value = 'Please select a Factory Name for every color row.';
    return;
  }

  const payload = {
    buyer: orderForm.buyer,
    poNo: orderForm.poNo.trim(),
    poReceivedDate: orderForm.poReceivedDate,
    poShipDate: orderForm.poShipDate,
    applyDatesToAllStyles: orderForm.applyDatesToAllStyles,
    grandTotal: getPoGrandTotal(),
    styles: orderForm.styles.map((style) => ({
      styleNo: style.styleNo.trim(),
      item: style.item,
      poReceivedDate: orderForm.applyDatesToAllStyles
        ? orderForm.poReceivedDate
        : style.poReceivedDate,
      poShipDate: orderForm.applyDatesToAllStyles
        ? orderForm.poShipDate
        : style.poShipDate,
      colors: style.colors.map((r) => r.colorName),
      styleTotal: getStyleTotal(style),
      colorRows: style.colors.map((row) => ({
        colorName: row.colorName,
        factoryName: row.factoryName,
        qty: Number(row.qty) || 0,
        fabricType: row.fabricType || '',
        fabricQty: Number(row.fabricQty) || 0,
        fabricKnitting: Number(row.fabricKnitting) || 0,
        fabricBalance: Number(row.fabricBalance) || 0,
        fabricDyeing: Number(row.fabricDyeing) || 0
      }))
    }))
  };

  try {
    isSaving.value = true;

    const response = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok || !result.ok) {
      throw new Error(result.error || 'Failed to save order.');
    }

    statusMessage.value = `Saved PO "${result.poNo}" (${result.rowsInserted} rows).`;
  } catch (err) {
    statusError.value = true;
    statusMessage.value = err.message || 'Error saving order.';
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <form class="po-sheet" @submit.prevent="submitOrder">
    <!-- PO Header Ribbon -->
    <section class="po-card po-ribbon">
      <div class="po-fields-row">
        <div class="po-field">
          <label for="buyer-select">Buyer <span class="req">*</span></label>
          <select id="buyer-select" v-model="orderForm.buyer" class="po-control" required>
            <option value="" disabled>Select Buyer</option>
            <option v-for="b in buyerOptions" :key="b" :value="b">{{ b }}</option>
          </select>
        </div>

        <div class="po-field">
          <label for="po-no">PO No <span class="req">*</span></label>
          <input id="po-no" v-model="orderForm.poNo" type="text" class="po-control po-no-input"
            placeholder="e.g. PO-4410" required />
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
      </div>

      <div class="po-actions-row">
        <button type="button" class="po-btn po-btn-outline" @click="addStyle">+ Add Style</button>
        <div class="po-total-badge">
          <span>PO Total</span>
          <strong>{{ getPoGrandTotal().toLocaleString() }}</strong>
        </div>
      </div>
    </section>

    <!-- Style Grids -->
    <section v-for="(style, styleIdx) in orderForm.styles" :key="style.id" class="po-card style-card">
      <div class="style-toolbar">
        <div class="style-toolbar-left">
          <span class="style-badge">Style #{{ styleIdx + 1 }}</span>

          <input :id="`style-no-${style.id}`" v-model="style.styleNo" type="text" class="po-control style-no-input"
            placeholder="Style Number" required />

          <select :id="`item-select-${style.id}`" v-model="style.item" class="po-control item-select" required
            aria-label="Item">
            <option value="" disabled>Select Item</option>
            <option v-for="item in itemOptions" :key="item" :value="item">
              {{ item }}
            </option>
          </select>

          <div class="mini-date">
            <span>Recv</span>
            <input :id="`style-recv-${style.id}`" v-model="style.poReceivedDate" type="date"
              class="po-control date-control" :disabled="orderForm.applyDatesToAllStyles" />
          </div>

          <div class="mini-date">
            <span>Ship</span>
            <input :id="`style-ship-${style.id}`" v-model="style.poShipDate" type="date" class="po-control date-control"
              :disabled="orderForm.applyDatesToAllStyles" />
          </div>

          <button type="button" class="po-btn po-btn-green" @click="openStyleColorModal(styleIdx)">
            {{ style.colorsConfigured ? `Edit Colors (${style.colors.length})` : 'Assign Colors' }}
          </button>
        </div>

        <div class="style-toolbar-right">
          <span class="style-subtotal">
            Style Total: <strong>{{ getStyleTotal(style).toLocaleString() }}</strong>
          </span>
          <button v-if="orderForm.styles.length > 1" type="button" class="po-btn po-btn-danger"
            @click="removeStyle(styleIdx)">
            Remove
          </button>
        </div>
      </div>

      <div v-if="!style.colorsConfigured" class="style-empty">
        Click <strong>Assign Colors</strong> to set colors independently for Style #{{ styleIdx + 1 }}.
      </div>

      <div v-else class="grid-wrap">
        <table class="grid-table">
          <thead>
            <tr>
              <th class="col-sl">#</th>
              <th class="col-color">Color</th>
              <th class="col-factory">Factory Name</th>
              <th class="col-qty">Color Qty</th>
              <th class="col-fabric">Fabric Type</th>
              <th class="col-qty">Fabric Qty(Kg) Gray</th>
              <th class="col-qty">Fabric Qty(Kg) Finish</th>
              <th class="col-qty">Ttl Knitting(Kg)</th>
              <th class="col-qty">Ttl Knitting Bal(Kg)</th>
              <th class="col-qty">Ttl Dyeing(Kg)</th>
              <th class="col-qty">Ttl Dyeing Bal(Kg)</th>
              <th class="col-qty">Ttl Fabric Delivery(Kg)</th>
              <th class="col-qty">Ttl Cutting Qty</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(colorRow, colorIdx) in style.colors" :key="colorRow.id">
              <td class="col-sl">{{ colorIdx + 1 }}</td>
              <td>
                <select v-model="colorRow.colorName" class="cell-select" required>
                  <option value="" disabled>Select Color</option>
                  <option v-for="opt in colorOptions" :key="opt" :value="opt"
                    :disabled="isColorUsedInOtherRow(style, colorRow.id, opt)">
                    {{ opt }}
                  </option>
                </select>
              </td>
              <td>
                <select v-model="colorRow.factoryName" class="cell-select" required>
                  <option value="" disabled>Select Factory</option>
                  <option v-for="factory in factoryOptions" :key="factory" :value="factory">
                    {{ factory }}
                  </option>
                </select>
              </td>
              <td>
                <input v-model.number="colorRow.qty" type="number" min="0" step="1" class="cell-input no-spinner"
                  @focus="$event.target.select()" />
              </td>
              <td>
                <select v-model="colorRow.fabricType" class="cell-select">
                  <option value="">Select Fabric</option>
                  <option v-for="fabric in fabricTypeOptions" :key="fabric" :value="fabric">
                    {{ fabric }}
                  </option>
                </select>
              </td>
              <td>
                <input v-model.number="colorRow.fabricQty" type="number" min="0" step="0.01" class="cell-input"
                  @focus="$event.target.select()" />
              </td>
              <td>
                <input v-model.number="colorRow.fabricKnitting" type="number" min="0" step="0.01" class="cell-input"
                  @focus="$event.target.select()" />
              </td>
              <td>
                <input v-model.number="colorRow.fabricBalance" type="number" min="0" step="0.01" class="cell-input"
                  @focus="$event.target.select()" />
              </td>
              <td>
                <input v-model.number="colorRow.fabricDyeing" type="number" min="0" step="0.01" class="cell-input"
                  @focus="$event.target.select()" />
              </td>
              <td>
                <input v-model.number="colorRow.fabricCutting" type="number" min="0" step="0.01" class="cell-input"
                  @focus="$event.target.select()" />
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="subtotal-row">
              <td colspan="3" class="subtotal-label">Style Total</td>
              <td class="subtotal-val">{{ getStyleTotal(style).toLocaleString() }}</td>
              <td colspan="5" class="subtotal-filler"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>

    <!-- Bottom Save Bar -->
    <footer class="po-card po-footer">
      <div class="footer-meta">
        <span>Styles: <strong>{{ orderForm.styles.length }}</strong></span>
        <span>Grand Total: <strong>{{ getPoGrandTotal().toLocaleString() }}</strong></span>
        <span v-if="statusMessage" :class="statusError ? 'msg-err' : 'msg-ok'">
          {{ statusMessage }}
        </span>
      </div>
      <button type="submit" class="po-btn po-btn-green po-btn-lg" :disabled="isSaving">
        {{ isSaving ? 'Saving...' : 'Save Order' }}
      </button>
    </footer>

    <!-- Modal: Assign Style Colors -->
    <div v-if="modalState.isOpen" class="modal-backdrop" @click.self="closeColorAssignModal">
      <div class="modal-panel" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <h3>
              Assign Colors — {{ modalState.styleNo }}
              <span v-if="modalState.poNo">({{ modalState.poNo }})</span>
            </h3>
            <p v-if="modalState.isLoadingPo">Fetching style colors...</p>
            <p v-else>{{ modalState.buyer || 'No Buyer' }} · Independent per style</p>
          </div>
          <button type="button" class="modal-close" @click="closeColorAssignModal">×</button>
        </div>

        <div class="modal-body">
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
                <select v-model="draft.colorName" class="po-control draft-select"
                  @change="handleModalColorChange(draft)">
                  <option value="" disabled>Select Color</option>
                  <option v-for="opt in colorOptions" :key="opt" :value="opt"
                    :disabled="isColorTakenByOtherDraft(opt, draft.id)">
                    {{ opt }}
                  </option>
                  <option value="__CUSTOM__">+ Custom Color...</option>
                </select>

                <div v-if="draft.colorName === '__CUSTOM__'" class="custom-inline">
                  <input v-model="draft.customColorInput" type="text" class="po-control custom-input"
                    placeholder="Color name" />
                  <button type="button" class="po-btn po-btn-green" @click="saveModalCustomColor(draft)">
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-if="modalState.errorMsg" class="modal-error">{{ modalState.errorMsg }}</div>
        </div>

        <div class="modal-foot">
          <button type="button" class="po-btn po-btn-outline" @click="closeColorAssignModal">Cancel</button>
          <button type="button" class="po-btn po-btn-green" @click="applyColorsToStyle">
            Apply to {{ modalState.styleNo }}
          </button>
        </div>
      </div>
    </div>
  </form>
</template>

<style scoped>
.po-sheet {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  background: #f1f5f9;
  color: #0f172a;
  font-family: 'Segoe UI', Calibri, Arial, sans-serif;
  font-size: 11.5px;
}

.po-card {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  box-shadow: 0 1px 1px rgba(15, 23, 42, 0.03);
}

.po-ribbon {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 6px;
  padding: 6px 8px;
}

.po-fields-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 6px;
}

.po-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.po-field label {
  font-size: 10px;
  font-weight: 700;
  color: #334155;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

.req {
  color: #dc2626;
}

.po-control {
  height: 26px;
  padding: 0 6px;
  border: 1px solid #94a3b8;
  border-radius: 3px;
  background: #ffffff;
  color: #0f172a;
  font-family: inherit;
  font-size: 11.5px;
  box-sizing: border-box;
}

.po-control:focus {
  outline: none;
  border-color: #15803d;
  box-shadow: 0 0 0 1.5px rgba(21, 128, 61, 0.18);
}

.po-control:disabled {
  background: #f1f5f9;
  color: #64748b;
  cursor: not-allowed;
}

.po-no-input {
  width: 115px;
}

.date-control {
  width: 118px;
}

.style-no-input {
  width: 132px;
}

.item-select {
  min-width: 112px;
}

.count-input {
  width: 76px;
}

.custom-input {
  width: 115px;
}

.po-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 7px;
  border: 1px solid #86efac;
  border-radius: 3px;
  background: #f0fdf4;
  color: #14532d;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
}

.po-check input {
  margin: 0;
}

.po-actions-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.po-total-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid #15803d;
  border-radius: 3px;
  background: #ecfdf5;
  color: #14532d;
}

.po-total-badge span {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
}

.po-total-badge strong {
  font-size: 12px;
}

.style-card {
  overflow: hidden;
}

.style-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  background: #f8fafc;
  border-bottom: 1px solid #cbd5e1;
}

.style-toolbar-left,
.style-toolbar-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.style-badge {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 7px;
  border-radius: 3px;
  background: #15803d;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 700;
}

.mini-date {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 600;
  color: #475569;
}

.style-subtotal {
  font-size: 11.5px;
  color: #0f172a;
}

.style-empty {
  padding: 10px 8px;
  text-align: center;
  color: #64748b;
  background: #ffffff;
  font-size: 11.5px;
}

.grid-wrap {
  width: 100%;
  overflow-x: auto;
}

.grid-table {
  width: 100%;
  border-collapse: collapse;
}

.grid-table th {
  padding: 4px 7px;
  background: #eef2f6;
  color: #1e293b;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  border-bottom: 1px solid #cbd5e1;
  border-right: 1px solid #cbd5e1;
  white-space: nowrap;
}

.grid-table td {
  border-bottom: 1px solid #e2e8f0;
  border-right: 1px solid #e2e8f0;
  padding: 0;
  height: 28px;
}

.col-sl {
  width: 38px;
  text-align: center;
  background: #f8fafc;
  color: #475569;
  font-weight: 600;
  font-size: 11px;
}

.col-color {
  width: 155px;
  text-align: left;
}

.col-factory {
  width: 120px;
  text-align: left;
}

.col-qty {
  width: 105px;
  text-align: right;
}

.col-fabric {
  width: 145px;
  text-align: left;
}

.cell-select,
.cell-input {
  width: 100%;
  height: 28px;
  padding: 0 7px;
  border: none;
  background: transparent;
  color: #0f172a;
  font-family: inherit;
  font-size: 11.5px;
  box-sizing: border-box;
}

.cell-select {
  font-weight: 500;
  cursor: pointer;
}

.cell-input {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.no-spinner::-webkit-outer-spin-button,
.no-spinner::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.no-spinner {
  -moz-appearance: textfield;
}

.cell-select:focus,
.cell-input:focus {
  outline: 1.5px solid #15803d;
  outline-offset: -1.5px;
  background: #f0fdf4;
}

.subtotal-row td {
  background: #f1f5f9;
  border-top: 1.5px solid #94a3b8;
  font-weight: 700;
  height: 28px;
}

.subtotal-label {
  padding: 0 8px !important;
  text-align: right;
  color: #334155;
  font-size: 10.5px;
  text-transform: uppercase;
}

.subtotal-val {
  padding: 0 7px !important;
  text-align: right;
  color: #14532d;
  background: #dcfce7 !important;
}

.subtotal-filler {
  background: #f1f5f9;
}

.po-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
}

.footer-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  color: #334155;
  font-size: 11.5px;
}

.msg-ok {
  color: #15803d;
  font-weight: 700;
}

.msg-err {
  color: #dc2626;
  font-weight: 700;
}

.po-btn {
  height: 26px;
  padding: 0 9px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  border: 1px solid transparent;
}

.po-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.po-btn-outline {
  background: #ffffff;
  border-color: #94a3b8;
  color: #0f172a;
}

.po-btn-outline:hover:not(:disabled) {
  background: #f1f5f9;
}

.po-btn-green {
  background: #15803d;
  color: #ffffff;
}

.po-btn-green:hover:not(:disabled) {
  background: #166534;
}

.po-btn-danger {
  background: #fef2f2;
  border-color: #fca5a5;
  color: #b91c1c;
}

.po-btn-danger:hover:not(:disabled) {
  background: #fee2e2;
}

.po-btn-lg {
  height: 28px;
  padding: 0 14px;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  z-index: 1000;
}

.modal-panel {
  width: 100%;
  max-width: 460px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.25);
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: #15803d;
  color: #ffffff;
}

.modal-head h3 {
  margin: 0;
  font-size: 13px;
}

.modal-head p {
  margin: 1px 0 0;
  font-size: 10.5px;
  color: #dcfce7;
}

.modal-close {
  width: 22px;
  height: 22px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.18);
  color: #ffffff;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.modal-body {
  padding: 10px 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.modal-step {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.modal-step label,
.step-label {
  font-size: 10.5px;
  font-weight: 700;
  color: #334155;
}

.draft-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.draft-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  padding: 5px 6px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
}

.draft-idx {
  width: 16px;
  text-align: center;
  font-weight: 700;
  font-size: 11px;
  color: #475569;
}

.draft-select {
  flex: 1 1 150px;
}

.custom-inline {
  display: flex;
  align-items: center;
  gap: 4px;
}

.modal-error {
  padding: 5px 8px;
  border-radius: 3px;
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #b91c1c;
  font-size: 11px;
  font-weight: 600;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  padding: 8px 12px;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
}
</style>