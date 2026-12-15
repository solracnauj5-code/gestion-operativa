import { store, saveState, showToast } from "./store.js";
import { STOCK_TYPES, NEW_MOVEMENT_TYPES } from "./constants.js";
import {
  escapeHtml, formatNumber, localDateString, makeId, downloadCsv, categoryLabel
} from "./utils.js";
import {
  getProduct,
  getProductStock,
  getProductLotStock,
  getProductLots,
  getMovementBalances,
  filterProductsByStockType,
  filterMovementsByStockType,
  filterMovementsByDateRange
} from "./stock.js";
import { render } from "./views.js";

const dialogRoot = document.querySelector("#dialog-root");

function openDialog(title, subtitle, content, onSubmit) {
  dialogRoot.innerHTML = `<div class="dialog-backdrop" data-action="close-dialog">
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <div class="dialog-header"><div><h2 id="dialog-title">${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div><button class="dialog-close" type="button" data-action="close-dialog" aria-label="Cerrar">×</button></div>
      <form class="dialog-form">${content}<p class="form-error" id="form-error" role="alert"></p><div class="dialog-footer"><button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button><button class="button button-primary" type="submit">Guardar</button></div></form>
    </section>
  </div>`;
  const form = dialogRoot.querySelector("form");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    await onSubmit(new FormData(form), form);
  });
  const firstInput = form.querySelector("input, select, textarea");
  if (firstInput) firstInput.focus();
}

function showFormError(form, message) {
  const error = form.querySelector("#form-error");
  error.textContent = message;
  error.classList.add("visible");
}

function paperFields(product = null) {
  const paper = product?.paper || {};
  return `<div class="form-grid paper-fields" data-paper-fields>
    <div class="field"><label for="paper-gramaje">Gramaje (g/m²)</label><input id="paper-gramaje" name="paperGramaje" type="number" min="0" step="any" value="${escapeHtml(paper.gramaje ?? "")}" placeholder="Ej. 80"></div>
    <div class="field"><label for="paper-metros">Metros (m)</label><input id="paper-metros" name="paperMeters" type="number" min="0" step="any" value="${escapeHtml(paper.metros ?? "")}" placeholder="Ej. 100"></div>
    <div class="field"><label for="paper-ancho">Ancho (cm)</label><input id="paper-ancho" name="paperWidth" type="number" min="0" step="any" value="${escapeHtml(paper.ancho ?? "")}" placeholder="Ej. 150"></div>
    </div>`;
}

function lotFields(product = null) {
  const isNew = !product;
  return `<div class="field full lot-fields" data-lot-fields>
    <div class="field"><label for="product-color">Color</label><input id="product-color" name="color" maxlength="60" value="${escapeHtml(product?.color || "")}" placeholder="Ej. Magenta"></div>
    <label class="checkbox-field"><input type="checkbox" name="requiresLot" ${product?.requiresLot ? "checked" : ""}> Requiere número de lote</label>
    ${isNew ? `<div class="field initial-lot-field" data-initial-lot-field><label for="initial-lot">Lote del stock inicial</label><input id="initial-lot" name="initialLot" maxlength="100" value="" placeholder="Número de lote"></div>` : ""}
    </div>`;
}

function parseOptionalNumber(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

export function closeDialog() {
  dialogRoot.innerHTML = "";
}

export function productFields(product = null) {
  const isNew = !product;
  return `<div class="form-grid">
    <div class="field"><label for="product-code">Código <span class="required">*</span></label><input id="product-code" name="code" required maxlength="60" value="${escapeHtml(product ? product.code : "")}" placeholder="Ej. D350.2013"></div>
    <div class="field"><label for="product-unit">Unidad <span class="required">*</span></label><input id="product-unit" name="unit" list="units" required maxlength="15" value="${escapeHtml(product ? product.unit : "")}" placeholder="UNI, LTS"><datalist id="units"><option value="UNI"><option value="LTS"></datalist></div>
    <div class="field full"><label for="product-description">Descripción <span class="required">*</span></label><input id="product-description" name="description" required maxlength="140" value="${escapeHtml(product ? product.description : "")}" placeholder="Descripción del artículo"></div>
    <div class="field"><label for="product-category">Tipo de stock <span class="required">*</span></label><select id="product-category" name="category" required>${STOCK_TYPES.map(stockType => `<option value="${stockType.value}" ${product && product.category === stockType.value ? "selected" : ""}>${stockType.value} · ${stockType.label}</option>`).join("")}</select></div>
    ${isNew ? `<div class="field"><label for="product-initial">Stock inicial</label><input id="product-initial" name="initialQty" type="number" min="0" step="any" value="0"><p class="field-hint">Este stock se agrega directamente al inventario.</p></div>` : ""}
    ${lotFields(product)}
    ${paperFields(product)}
    <div class="field full"><label for="product-observations">Observaciones</label><textarea id="product-observations" name="observations" maxlength="500" placeholder="Notas sobre el artículo">${escapeHtml(product ? product.observations : "")}</textarea></div>
    </div>`;
}

export function openProductDialog(productId = "") {
  const product = productId ? getProduct(productId) : null;
  if (productId && !product) {
    showToast("No se encontró el artículo para editar.", true);
    return;
  }
  const isNew = !product;
  const content = productFields(product);
  openDialog(isNew ? "Nuevo artículo" : "Editar artículo", isNew ? "Completá los datos del catálogo y, si corresponde, su saldo inicial." : "Actualizá los datos descriptivos del artículo.", content, async (data, form) => {
    const code = String(data.get("code") || "").trim();
    const description = String(data.get("description") || "").trim();
    const unit = String(data.get("unit") || "").trim();
    const category = String(data.get("category") || "");
    const color = category === "TIN" ? String(data.get("color") || "").trim() : "";
    const paperGramaje = parseOptionalNumber(data.get("paperGramaje"));
    const paperMeters = parseOptionalNumber(data.get("paperMeters"));
    const paperWidth = parseOptionalNumber(data.get("paperWidth"));
    const requiresLot = category === "TIN" && data.get("requiresLot") === "on";
    const initialLot = String(data.get("initialLot") || "").trim();
    const duplicate = store.state.products.some(entry => entry.code.toLocaleLowerCase("es") === code.toLocaleLowerCase("es") && entry.id !== productId);
    if (duplicate) return showFormError(form, "Ya existe un artículo con ese código.");
    if (!STOCK_TYPES.some(entry => entry.value === category)) return showFormError(form, "Seleccioná un tipo de stock válido.");
    if (category === "PAP" && [paperGramaje, paperMeters, paperWidth].includes(undefined)) {
      return showFormError(form, "Las medidas de papel deben ser números iguales o mayores que cero.");
    }
    if (requiresLot && initialQty > 0 && !initialLot) {
      return showFormError(form, "Ingresá el número de lote del stock inicial.");
    }
    if (!isNew && !product.requiresLot && requiresLot) {
      const hasHistory = store.state.openingBalances.some(entry => entry.productId === productId)
        || store.state.movements.some(entry => entry.productId === productId);
      if (hasHistory) {
        return showFormError(form, "No se puede activar el lote en un artículo con stock o movimientos existentes. Creá un artículo nuevo para iniciar la trazabilidad por lote.");
      }
    }
    const paper = category === "PAP"
      ? { gramaje: paperGramaje, metros: paperMeters, ancho: paperWidth }
      : undefined;
    const next = JSON.parse(JSON.stringify(store.state));
    if (isNew) {
      const initialQty = Number(data.get("initialQty") || 0);
      if (!Number.isFinite(initialQty) || initialQty < 0) return showFormError(form, "El stock inicial debe ser un número igual o mayor que cero.");
      const newProduct = {
        id: makeId(), code, description, unit, category, initialQty,
        requiresLot,
        observations: String(data.get("observations") || "").trim(),
        ...(color ? { color } : {}),
        ...(paper ? { paper } : {})
      };
      next.products.push(newProduct);
      if (initialQty > 0) {
        next.openingBalances.push({
          productId: newProduct.id,
          quantity: initialQty,
          ...(requiresLot ? { lot: initialLot } : {})
        });
      }
    } else {
      const changed = next.products.find(entry => entry.id === productId);
      changed.code = code;
      changed.description = description;
      changed.unit = unit;
      changed.category = category;
      changed.requiresLot = requiresLot;
      changed.observations = String(data.get("observations") || "").trim();
      if (color) changed.color = color;
      else delete changed.color;
      if (paper) changed.paper = paper;
      else delete changed.paper;
    }
    if (await saveState(next, isNew ? "Artículo creado." : "Artículo actualizado.")) closeDialog();
  });
  const categorySelect = dialogRoot.querySelector("#product-category");
  const paperFieldsContainer = dialogRoot.querySelector("[data-paper-fields]");
  const lotFieldsContainer = dialogRoot.querySelector("[data-lot-fields]");
  const requiresLotCheckbox = dialogRoot.querySelector('[name="requiresLot"]');
  const initialLotField = dialogRoot.querySelector("[data-initial-lot-field]");
  const togglePaperFields = () => {
    paperFieldsContainer.classList.toggle("hidden", categorySelect.value !== "PAP");
  };
  const toggleLotFields = () => {
    const isInk = categorySelect.value === "TIN";
    lotFieldsContainer.classList.toggle("hidden", !isInk);
    if (initialLotField) {
      initialLotField.classList.toggle("hidden", !isInk || !requiresLotCheckbox.checked);
    }
  };
  categorySelect.addEventListener("change", togglePaperFields);
  categorySelect.addEventListener("change", toggleLotFields);
  requiresLotCheckbox.addEventListener("change", toggleLotFields);
  togglePaperFields();
  toggleLotFields();
}

export function movementFields(type = "Ingreso", selectedProduct = null) {
  const productOptions = store.state.products.map(product =>
    `<option value="${escapeHtml(product.id)}">${escapeHtml(product.code)} · ${escapeHtml(product.description)}</option>`
  ).join("");
  return `<div class="form-grid">
    <div class="field full"><label for="movement-product">Artículo <span class="required">*</span></label><select id="movement-product" name="productId" required><option value="">Seleccionar artículo</option>${productOptions}</select></div>
    <div class="field"><label for="movement-type">Tipo <span class="required">*</span></label><select id="movement-type" name="type" required>${NEW_MOVEMENT_TYPES.map(value => `<option value="${value}" ${type === value ? "selected" : ""}>${value}</option>`).join("")}</select></div>
    <div class="field"><label for="movement-date">Fecha <span class="required">*</span></label><input id="movement-date" name="date" type="date" required value="${localDateString()}"></div>
    <div class="field"><label for="movement-quantity">Cantidad <span class="required">*</span></label><input id="movement-quantity" name="quantity" type="number" min="0.01" step="any" required placeholder="0"></div>
    <div class="field"><label for="movement-reference">Comprobante</label><input id="movement-reference" name="reference" maxlength="100" placeholder="Remito, factura o referencia"></div>
    ${selectedProduct?.requiresLot ? `<div class="field full"><label for="movement-lot">Número de lote <span class="required">*</span></label><input id="movement-lot" name="lot" required maxlength="100" placeholder="Número de lote"></div>` : ""}
    <div class="field full"><label for="movement-note">Observaciones</label><textarea id="movement-note" name="note" maxlength="500" placeholder="Detalle adicional del movimiento"></textarea></div>
    </div>`;
}

export function openMovementDialog() {
  if (!store.state.products.length) {
    showToast("Primero agregá un artículo al inventario.", true);
    store.activeView = "inventory";
    render();
    openProductDialog();
    return;
  }
  const subtitle = "El saldo se actualiza al guardar y no se permiten egresos mayores a las existencias.";
  openDialog("Registrar movimiento", subtitle, movementFields(), async (data, form) => {
    const productId = String(data.get("productId") || "");
    const type = String(data.get("type") || "");
    const date = String(data.get("date") || "");
    const quantity = Number(data.get("quantity"));
    const lot = String(data.get("lot") || "").trim();
    if (!getProduct(productId)) return showFormError(form, "Seleccioná un artículo válido.");
    if (!NEW_MOVEMENT_TYPES.includes(type)) return showFormError(form, "Seleccioná un tipo de movimiento válido.");
    if (!date || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return showFormError(form, "Ingresá una fecha válida.");
    if (!Number.isFinite(quantity) || quantity <= 0) return showFormError(form, "La cantidad debe ser mayor que cero.");
    const product = getProduct(productId);
    if (product.requiresLot && !lot) return showFormError(form, "Ingresá el número de lote.");
    if (["Egreso", "Préstamo"].includes(type)) {
      const available = product.requiresLot
        ? getProductLotStock(productId, lot)
        : getProductStock(productId);
      if (quantity > available) return showFormError(form, `Stock insuficiente. Disponible: ${formatNumber(available)} ${getProduct(productId).unit}.`);
    }
    const next = JSON.parse(JSON.stringify(store.state));
    next.movements.push({
      id: makeId(), productId, type, date, quantity,
      reference: String(data.get("reference") || "").trim(),
      note: String(data.get("note") || "").trim(),
      ...(product.requiresLot ? { lot } : {})
    });
    if (await saveState(next, "Movimiento registrado y saldo actualizado.")) closeDialog();
  });
  const productSelect = dialogRoot.querySelector("#movement-product");
  productSelect.addEventListener("change", () => {
    const form = dialogRoot.querySelector("form");
    const selectedProduct = getProduct(productSelect.value);
    const currentLotField = form.querySelector('[name="lot"]');
    const nextFields = movementFields("Ingreso", selectedProduct);
    const temp = document.createElement("div");
    temp.innerHTML = nextFields;
    const nextLotField = temp.querySelector('[name="lot"]');
    if (currentLotField) currentLotField.closest(".field").remove();
    if (nextLotField) {
      const referenceField = form.querySelector('[name="reference"]').closest(".field");
      referenceField.insertAdjacentElement("afterend", nextLotField.closest(".field"));
    }
  });
}

function exportInventory() {
  const products = filterProductsByStockType(
    store.state.products,
    store.reportStockTypeFilter
  );
  const rows = products.map(product => [
    product.code, product.description, categoryLabel(product.category),
    product.paper?.gramaje ?? "", product.paper?.metros ?? "", product.paper?.ancho ?? "",
    product.requiresLot
      ? getProductLots(product.id).map(entry => `${entry.lot}: ${formatNumber(entry.quantity)}`).join(" · ")
      : "",
    product.unit,
    store.state.openingBalances.filter(balance => balance.productId === product.id).reduce((sum, balance) => sum + balance.quantity, 0),
    getProductStock(product.id), product.observations
  ]);
  downloadCsv("inventario.csv", ["CODIGO", "DESCRIPCION", "TIPO_STOCK", "GRAMAJE", "METROS", "ANCHO_CM", "LOTES", "UNIDAD", "INICIAL", "ACTUAL", "OBSERVACIONES"], rows);
}

function exportMovements() {
  const ledgerBalances = getMovementBalances();
  const movements = filterMovementsByDateRange(
    filterMovementsByStockType(
      store.state.movements,
      store.reportStockTypeFilter
    ),
    store.reportDateFrom,
    store.reportDateTo
  );
  const rows = [...movements].sort((a, b) => a.date.localeCompare(b.date)).map(movement => {
    const product = getProduct(movement.productId);
    return [
      movement.date, product ? product.code : "", product ? product.description : "", movement.type,
      movement.reference, movement.lot || "",
      movement.type === "Ingreso" || movement.type === "Devolución" ? movement.quantity : "",
      movement.type === "Egreso" || movement.type === "Préstamo" ? movement.quantity : "",
      ledgerBalances.get(movement.id), movement.note
    ];
  });
  downloadCsv("movimientos.csv", ["FECHA", "COD_ART", "DES_ART", "TIPO", "COMPROBANTE", "LOTE", "INGRESO", "SALIDA", "SALDO", "OBSERVACIONES"], rows);
}

export { exportInventory, exportMovements };
