"use strict";

const STORAGE_KEY = "gestion-operativa.stock.v1";
const CATEGORIES = [
  { value: "ACT", label: "Activos propios" },
  { value: "STO", label: "Mercadería propia" },
  { value: "CLI", label: "Activos de clientes" },
  { value: "MCL", label: "Mercadería de clientes" }
];
const MOVEMENT_TYPES = ["Ingreso", "Egreso", "Transferencia", "Préstamo", "Devolución"];
const LOCATION_TYPES = ["Depósito", "Taller", "Vehículo", "Oficina"];
const PAGE_META = {
  dashboard: ["Resumen", "Vista general del inventario y la actividad reciente."],
  inventory: ["Inventario", "Catálogo de artículos y existencias actuales."],
  movements: ["Movimientos", "Historial de ingresos, egresos, transferencias y préstamos."],
  locations: ["Ubicaciones", "Depósitos, taller, vehículos y oficina."],
  reports: ["Reportes", "Consulta y exportación de los datos de stock."]
};

const appContent = document.querySelector("#app-content");
const dialogRoot = document.querySelector("#dialog-root");
const toast = document.querySelector("#toast");
let activeView = "dashboard";
let searchTerm = "";
let inventoryFilter = "all";
let movementFilter = "all";
let selectedLocationId = "";
let toastTimer;
let state;
let storageError = "";

function createInitialState() {
  return {
    products: [],
    locations: [
      { id: makeId(), code: "05", name: "Depósito", type: "Depósito" },
      { id: makeId(), code: "TAL-01", name: "Taller", type: "Taller" },
      { id: makeId(), code: "VEH-01", name: "Vehículos", type: "Vehículo" },
      { id: makeId(), code: "OFI-01", name: "Oficina", type: "Oficina" }
    ],
    openingBalances: [],
    movements: []
  };
}

function readState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const initial = createInitialState();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  const parsed = JSON.parse(raw);
  if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.locations)
    || !Array.isArray(parsed.openingBalances) || !Array.isArray(parsed.movements)) {
    throw new Error("Los datos guardados no tienen el formato esperado.");
  }
  const legacyWarehouse = parsed.locations.find(location =>
    location.code === "05" && location.name === "Oscar Paz" && location.type === "Depósito");
  if (legacyWarehouse) {
    legacyWarehouse.name = "Depósito";
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  }
  return parsed;
}

try {
  state = readState();
} catch (error) {
  storageError = `No se pudieron leer los datos guardados: ${error.message}`;
}

function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function saveState(nextState, message) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch (error) {
    showToast(`No se pudo guardar el cambio: ${error.message}`, true);
    return false;
  }
  state = nextState;
  render();
  if (message) showToast(message);
  return true;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function formatNumber(value) {
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(value || 0);
}

function localDateString(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("es-AR").format(date);
}

function categoryLabel(code) {
  const category = CATEGORIES.find(entry => entry.value === code);
  return category ? category.label : "Sin categoría";
}

function getProduct(productId) {
  return state.products.find(product => product.id === productId);
}

function getLocation(locationId) {
  return state.locations.find(location => location.id === locationId);
}

function getLocationStock(productId, locationId, sourceState = state) {
  const opening = sourceState.openingBalances
    .filter(balance => balance.productId === productId && balance.locationId === locationId)
    .reduce((total, balance) => total + balance.quantity, 0);
  return sourceState.movements.reduce((total, movement) => {
    if (movement.productId !== productId) return total;
    if (movement.type === "Ingreso" || movement.type === "Devolución") {
      return total + (movement.destinationLocationId === locationId ? movement.quantity : 0);
    }
    if (movement.type === "Egreso" || movement.type === "Préstamo") {
      return total - (movement.sourceLocationId === locationId ? movement.quantity : 0);
    }
    if (movement.type === "Transferencia") {
      if (movement.sourceLocationId === locationId) return total - movement.quantity;
      if (movement.destinationLocationId === locationId) return total + movement.quantity;
    }
    return total;
  }, opening);
}

function getProductStock(productId, sourceState = state) {
  return sourceState.locations.reduce((total, location) =>
    total + getLocationStock(productId, location.id, sourceState), 0);
}

function getMovementBalances(sourceState = state) {
  const balances = new Map();
  sourceState.products.forEach(product => {
    const opening = sourceState.openingBalances
      .filter(entry => entry.productId === product.id)
      .reduce((total, entry) => total + entry.quantity, 0);
    balances.set(product.id, opening);
  });
  const ledger = sourceState.movements
    .map((movement, index) => ({ movement, index }))
    .sort((a, b) => a.movement.date.localeCompare(b.movement.date) || a.index - b.index);
  const afterMovement = new Map();
  ledger.forEach(({ movement }) => {
    let balance = balances.get(movement.productId) || 0;
    if (movement.type === "Ingreso" || movement.type === "Devolución") balance += movement.quantity;
    if (movement.type === "Egreso" || movement.type === "Préstamo") balance -= movement.quantity;
    balances.set(movement.productId, balance);
    afterMovement.set(movement.id, balance);
  });
  return afterMovement;
}

function getLocationProductCount(locationId) {
  return state.products.filter(product => getLocationStock(product.id, locationId) > 0).length;
}

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3200);
}

function pageHeading(view, action = "") {
  const [title, subtitle] = PAGE_META[view];
  return `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Control de stock</p>
        <h1>${title}</h1>
        <p class="page-subtitle">${subtitle}</p>
      </div>
      ${action}
    </div>`;
}

function render() {
  if (!state) {
    appContent.innerHTML = `<div class="storage-error">${escapeHtml(storageError)} Cerrá y volvé a abrir la aplicación; no se sobrescribieron los datos.</div>`;
    return;
  }
  document.querySelectorAll("[data-view]").forEach(button => {
    button.classList.toggle("active", button.dataset.view === activeView);
  });
  if (storageError) {
    appContent.innerHTML = `<div class="storage-error">${escapeHtml(storageError)} No se sobrescribieron los datos guardados.</div>`;
    return;
  }
  const views = {
    dashboard: renderDashboard,
    inventory: renderInventory,
    movements: renderMovements,
    locations: renderLocations,
    reports: renderReports
  };
  appContent.innerHTML = views[activeView]();
}

function renderDashboard() {
  const productsWithStock = state.products.filter(product => getProductStock(product.id) > 0).length;
  const outOfStock = state.products.length - productsWithStock;
  const thisMonth = localDateString().slice(0, 7);
  const monthMovements = state.movements.filter(movement => movement.date.startsWith(thisMonth)).length;
  const recent = [...state.movements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const stockRows = [...state.products]
    .sort((a, b) => getProductStock(a.id) - getProductStock(b.id))
    .slice(0, 5);
  return `${pageHeading("dashboard", '<button class="button button-primary" type="button" data-action="new-product"><span aria-hidden="true">＋</span> Nuevo artículo</button>')}
    <div class="stats-grid">
      ${statCard("Artículos registrados", state.products.length, "En el catálogo", "▦")}
      ${statCard("Con existencias", productsWithStock, "Artículos con stock disponible", "◉")}
      ${statCard("Sin existencias", outOfStock, "Artículos con saldo cero", "◌")}
      ${statCard("Movimientos del mes", monthMovements, "Registrados este mes", "⇄")}
    </div>
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-header">
          <div><h2>Existencias por artículo</h2><p>Los saldos se calculan a partir de los movimientos.</p></div>
          <button class="button button-quiet button-small" type="button" data-view="inventory">Ver inventario →</button>
        </div>
        ${stockRows.length ? `<div class="panel-body">${stockRows.map(product => `
          <div class="stock-row">
            <div class="item-main"><div class="item-name">${escapeHtml(product.description)}</div><div class="item-code">${escapeHtml(product.code)} · ${escapeHtml(categoryLabel(product.category))}</div></div>
            <div class="stock-meta"><span class="stock-number">${formatNumber(getProductStock(product.id))}</span><span class="stock-unit">${escapeHtml(product.unit)}</span></div>
          </div>`).join("")}</div>` : emptyState("Todavía no hay artículos", "Agregá el catálogo inicial para empezar a controlar las existencias.", "new-product")}
      </section>
      <section class="panel">
        <div class="panel-header">
          <div><h2>Actividad reciente</h2><p>Últimos movimientos registrados.</p></div>
          <button class="button button-quiet button-small" type="button" data-view="movements">Ver todos →</button>
        </div>
        ${recent.length ? `<div class="recent-list">${recent.map(renderRecentMovement).join("")}</div>` : emptyState("Sin movimientos", "Cuando registres ingresos, salidas o transferencias, aparecerán aquí.", "new-movement")}
      </section>
    </div>`;
}

function statCard(label, value, hint, icon) {
  return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${formatNumber(value)}</div><div class="stat-hint">${hint}</div></article>`;
}

function emptyState(title, message, action) {
  const button = action
    ? `<button class="button button-secondary button-small" type="button" data-action="${action}">Crear registro</button>`
    : "";
  return `<div class="empty-state"><div class="empty-mark">＋</div><h3>${title}</h3><p>${message}</p>${button}</div>`;
}

function renderRecentMovement(movement) {
  const product = getProduct(movement.productId);
  const isOut = movement.type === "Egreso" || movement.type === "Préstamo";
  const sign = isOut ? "−" : movement.type === "Transferencia" ? "⇄" : "+";
  const amount = movement.type === "Transferencia" ? "" : sign;
  return `<div class="recent-item">
    <span class="movement-mark ${isOut ? "out" : ""}">${sign}</span>
    <div class="movement-copy"><strong>${escapeHtml(product ? product.description : "Artículo eliminado")}</strong><span>${escapeHtml(movement.type)} · ${formatDate(movement.date)}</span></div>
    <span class="movement-qty">${amount}${formatNumber(movement.quantity)} ${escapeHtml(product ? product.unit : "")}</span>
  </div>`;
}

function renderInventory() {
  const query = searchTerm.trim().toLocaleLowerCase("es");
  const products = state.products.filter(product => {
    const matchesText = !query || [product.code, product.description, categoryLabel(product.category)]
      .some(value => value.toLocaleLowerCase("es").includes(query));
    const stock = getProductStock(product.id);
    return matchesText && (inventoryFilter === "all" || (inventoryFilter === "available" ? stock > 0 : stock === 0));
  });
  const rows = products.map(product => {
    const stock = getProductStock(product.id);
    return `<tr>
      <td><div class="table-primary">${escapeHtml(product.description)}</div><div class="table-secondary">${escapeHtml(product.code)}</div></td>
      <td><span class="badge neutral">${escapeHtml(product.category)}</span></td>
      <td>${escapeHtml(product.unit)}</td>
      <td class="table-number">${formatNumber(product.initialQty)}</td>
      <td><span class="table-number">${formatNumber(stock)}</span></td>
      <td><span class="badge ${stock > 0 ? "" : "danger"}">${stock > 0 ? "Disponible" : "Agotado"}</span></td>
      <td><button class="row-action" type="button" data-action="edit-product" data-id="${escapeHtml(product.id)}" aria-label="Editar ${escapeHtml(product.description)}" title="Editar">✎</button></td>
    </tr>`;
  }).join("");
  return `${pageHeading("inventory", '<button class="button button-primary" type="button" data-action="new-product"><span aria-hidden="true">＋</span> Nuevo artículo</button>')}
    <div class="toolbar">
      <div class="toolbar-left"><label class="search-box"><span class="search-icon">⌕</span><input id="inventory-search" type="search" placeholder="Buscar por artículo o código" value="${escapeHtml(searchTerm)}" aria-label="Buscar artículos"></label></div>
      <div class="toolbar-right"><select id="inventory-filter" class="filter-select" aria-label="Filtrar por existencia">
        <option value="all" ${inventoryFilter === "all" ? "selected" : ""}>Todas las existencias</option>
        <option value="available" ${inventoryFilter === "available" ? "selected" : ""}>Con stock</option>
        <option value="empty" ${inventoryFilter === "empty" ? "selected" : ""}>Sin stock</option>
      </select></div>
    </div>
    <section class="table-card">
      ${products.length ? `<div class="table-wrap"><table><thead><tr><th>ARTÍCULO</th><th>CATEGORÍA</th><th>UNIDAD</th><th>INICIAL</th><th>ACTUAL</th><th>ESTADO</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState(state.products.length ? "No encontramos artículos" : "El inventario está vacío", state.products.length ? "Probá con otro código o cambiá los filtros." : "Agregá el primer artículo. Vas a poder registrar su saldo inicial y ubicarlo en un depósito.", state.products.length ? "" : "new-product")}
      <div class="table-footer"><span>${products.length} de ${state.products.length} artículos</span><span>Saldo actual calculado por movimientos</span></div>
    </section>`;
}

function renderMovements() {
  const query = searchTerm.trim().toLocaleLowerCase("es");
  const ledgerBalances = getMovementBalances();
  const movements = [...state.movements]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter(movement => {
      const product = getProduct(movement.productId);
      const matchesText = !query || [
        movement.reference, movement.note, movement.type,
        product ? product.code : "", product ? product.description : ""
      ].some(value => String(value || "").toLocaleLowerCase("es").includes(query));
      return matchesText && (movementFilter === "all" || movement.type === movementFilter);
    });
  const rows = movements.map(movement => {
    const product = getProduct(movement.productId);
    const source = getLocation(movement.sourceLocationId);
    const destination = getLocation(movement.destinationLocationId);
    const fromTo = movement.type === "Transferencia"
      ? `${source ? escapeHtml(source.name) : "—"} → ${destination ? escapeHtml(destination.name) : "—"}`
      : movement.type === "Egreso" || movement.type === "Préstamo"
        ? (source ? escapeHtml(source.name) : "—")
        : (destination ? escapeHtml(destination.name) : "—");
    return `<tr>
      <td>${formatDate(movement.date)}</td>
      <td><span class="badge ${movement.type === "Egreso" ? "danger" : movement.type === "Transferencia" ? "warning" : ""}">${escapeHtml(movement.type)}</span></td>
      <td><div class="table-primary">${escapeHtml(product ? product.description : "Artículo eliminado")}</div><div class="table-secondary">${escapeHtml(product ? product.code : "")}</div></td>
      <td>${escapeHtml(movement.reference || "—")}</td>
      <td>${fromTo}</td>
      <td class="table-number">${movement.type === "Ingreso" || movement.type === "Devolución" ? formatNumber(movement.quantity) : "—"}</td>
      <td class="table-number">${movement.type === "Egreso" || movement.type === "Préstamo" ? formatNumber(movement.quantity) : "—"}</td>
      <td class="table-number">${formatNumber(ledgerBalances.get(movement.id))} ${escapeHtml(product ? product.unit : "")}</td>
      <td>${escapeHtml(movement.note || "—")}</td>
    </tr>`;
  }).join("");
  return `${pageHeading("movements", '<button class="button button-primary" type="button" data-action="new-movement"><span aria-hidden="true">＋</span> Registrar movimiento</button>')}
    <div class="toolbar">
      <div class="toolbar-left"><label class="search-box"><span class="search-icon">⌕</span><input id="movement-search" type="search" placeholder="Buscar artículo o comprobante" value="${escapeHtml(searchTerm)}" aria-label="Buscar movimientos"></label></div>
      <div class="toolbar-right"><select id="movement-filter" class="filter-select" aria-label="Filtrar por tipo">
        <option value="all" ${movementFilter === "all" ? "selected" : ""}>Todos los tipos</option>
        ${MOVEMENT_TYPES.map(type => `<option value="${type}" ${movementFilter === type ? "selected" : ""}>${type}</option>`).join("")}
      </select></div>
    </div>
    <section class="table-card">
      ${movements.length ? `<div class="table-wrap"><table><thead><tr><th>FECHA</th><th>TIPO</th><th>ARTÍCULO</th><th>COMPROBANTE</th><th>UBICACIÓN</th><th>INGRESO</th><th>SALIDA</th><th>SALDO</th><th>OBSERVACIONES</th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState(state.movements.length ? "No hay resultados" : "Aún no hay movimientos", state.movements.length ? "Probá con otro término o tipo de movimiento." : "Registrá un ingreso, egreso, transferencia, préstamo o devolución.", state.movements.length ? "" : "new-movement")}
      <div class="table-footer"><span>${movements.length} movimientos</span><span>Saldo actualizado automáticamente</span></div>
    </section>`;
}

function renderLocations() {
  if (selectedLocationId) return renderLocationDetail(selectedLocationId);
  const cards = state.locations.map(location => {
    const products = getLocationProductCount(location.id);
    return `<article class="location-card">
      <div class="location-top"><span class="location-symbol">${location.type === "Vehículo" ? "⌑" : location.type === "Oficina" ? "⌂" : location.type === "Taller" ? "⚒" : "▤"}</span><button class="row-action" type="button" data-action="edit-location" data-id="${escapeHtml(location.id)}" aria-label="Editar ${escapeHtml(location.name)}" title="Editar">✎</button></div>
      <button class="location-open" type="button" data-action="view-location" data-id="${escapeHtml(location.id)}" aria-label="Ver artículos con stock en ${escapeHtml(location.name)}">
        <span class="location-code">CÓDIGO ${escapeHtml(location.code)}</span>
        <span class="location-name">${escapeHtml(location.name)}</span>
        <span class="location-meta"><span>Artículos con stock</span><strong>${products}</strong></span>
        <span class="location-open-hint">Ver artículos →</span>
      </button>
    </article>`;
  }).join("");
  return `${pageHeading("locations", '<button class="button button-primary" type="button" data-action="new-location"><span aria-hidden="true">＋</span> Nueva ubicación</button>')}
    ${state.locations.length ? `<div class="location-grid">${cards}</div>` : emptyState("Sin ubicaciones", "Creá una ubicación antes de cargar el saldo inicial o registrar movimientos.", "new-location")}`;
}

function renderLocationDetail(locationId) {
  const location = getLocation(locationId);
  if (!location) {
    selectedLocationId = "";
    return renderLocations();
  }
  const products = state.products
    .map(product => ({ product, quantity: getLocationStock(product.id, locationId) }))
    .filter(entry => entry.quantity > 0)
    .sort((a, b) => a.product.description.localeCompare(b.product.description, "es"));
  const rows = products.map(({ product, quantity }) => `<tr>
    <td><div class="table-primary">${escapeHtml(product.description)}</div><div class="table-secondary">${escapeHtml(product.code)}</div></td>
    <td><span class="badge neutral">${escapeHtml(product.category)}</span></td>
    <td>${escapeHtml(product.unit)}</td>
    <td class="table-number">${formatNumber(quantity)}</td>
  </tr>`).join("");
  return `<div class="page-heading">
      <div>
        <p class="eyebrow">Ubicaciones</p>
        <h1>${escapeHtml(location.name)}</h1>
        <p class="page-subtitle">Artículos y cantidades disponibles en esta ubicación.</p>
      </div>
      <button class="button button-secondary" type="button" data-action="back-locations">← Todas las ubicaciones</button>
    </div>
    <section class="table-card">
      ${products.length ? `<div class="table-wrap"><table><thead><tr><th>ARTÍCULO</th><th>CATEGORÍA</th><th>UNIDAD</th><th>CANTIDAD</th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState("Sin artículos con stock", "Esta ubicación no tiene existencias disponibles.")}
      <div class="table-footer"><span>${products.length} artículos con stock</span><span>Saldo actual calculado por movimientos</span></div>
    </section>`;
}

function renderReports() {
  const quantityByUnit = new Map();
  state.products.forEach(product => {
    const current = quantityByUnit.get(product.unit) || 0;
    quantityByUnit.set(product.unit, current + getProductStock(product.id));
  });
  const quantities = [...quantityByUnit.entries()].map(([unit, quantity]) => `${formatNumber(quantity)} ${unit}`).join(" · ") || "0";
  return `${pageHeading("reports")}
    <section class="report-intro">
      <div><h2>Datos listos para exportar</h2><p>Descargá el inventario actual o el historial de movimientos en formato CSV.</p></div>
      <div class="report-actions"><button class="button button-secondary" type="button" data-action="export-inventory">↓ Inventario CSV</button><button class="button button-secondary" type="button" data-action="export-movements">↓ Movimientos CSV</button></div>
    </section>
    <div class="report-summary">
      <div class="report-stat"><span>Artículos en catálogo</span><strong>${state.products.length}</strong></div>
      <div class="report-stat"><span>Ubicaciones activas</span><strong>${state.locations.length}</strong></div>
      <div class="report-stat"><span>Cantidades por unidad</span><strong>${escapeHtml(quantities)}</strong></div>
    </div>
    <section class="table-card">
      <div class="panel-header"><div><h2>Existencias por ubicación</h2><p>El saldo combina stock inicial y movimientos registrados.</p></div></div>
      ${state.products.length && state.locations.length ? `<div class="table-wrap"><table><thead><tr><th>ARTÍCULO</th><th>UBICACIÓN</th><th>UNIDAD</th><th>INICIAL</th><th>ACTUAL</th></tr></thead><tbody>${state.products.flatMap(product => state.locations.map(location => {
        const opening = state.openingBalances.filter(balance => balance.productId === product.id && balance.locationId === location.id).reduce((sum, entry) => sum + entry.quantity, 0);
        const current = getLocationStock(product.id, location.id);
        return `<tr><td><div class="table-primary">${escapeHtml(product.description)}</div><div class="table-secondary">${escapeHtml(product.code)}</div></td><td>${escapeHtml(location.name)}</td><td>${escapeHtml(product.unit)}</td><td>${formatNumber(opening)}</td><td class="table-number">${formatNumber(current)}</td></tr>`;
      })).join("")}</tbody></table></div>` : emptyState("Sin datos para mostrar", "Cargá artículos y sus saldos iniciales para consultar las existencias.")}
    </section>`;
}

function openDialog(title, subtitle, content, onSubmit) {
  dialogRoot.innerHTML = `<div class="dialog-backdrop" data-action="close-dialog">
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <div class="dialog-header"><div><h2 id="dialog-title">${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div><button class="dialog-close" type="button" data-action="close-dialog" aria-label="Cerrar">×</button></div>
      <form class="dialog-form">${content}<p class="form-error" id="form-error" role="alert"></p><div class="dialog-footer"><button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button><button class="button button-primary" type="submit">Guardar</button></div></form>
    </section>
  </div>`;
  const form = dialogRoot.querySelector("form");
  form.addEventListener("submit", event => {
    event.preventDefault();
    onSubmit(new FormData(form), form);
  });
  const firstInput = form.querySelector("input, select, textarea");
  if (firstInput) firstInput.focus();
}

function showFormError(form, message) {
  const error = form.querySelector("#form-error");
  error.textContent = message;
  error.classList.add("visible");
}

function closeDialog() {
  dialogRoot.innerHTML = "";
}

function openProductDialog(productId = "") {
  const product = productId ? getProduct(productId) : null;
  if (productId && !product) {
    showToast("No se encontró el artículo para editar.", true);
    return;
  }
  const isNew = !product;
  const locationOptions = state.locations.map(location =>
    `<option value="${escapeHtml(location.id)}">${escapeHtml(location.code)} · ${escapeHtml(location.name)}</option>`
  ).join("");
  const content = `<div class="form-grid">
    <div class="field"><label for="product-code">Código <span class="required">*</span></label><input id="product-code" name="code" required maxlength="60" value="${escapeHtml(product ? product.code : "")}" placeholder="Ej. D350.2013"></div>
    <div class="field"><label for="product-unit">Unidad <span class="required">*</span></label><input id="product-unit" name="unit" list="units" required maxlength="15" value="${escapeHtml(product ? product.unit : "")}" placeholder="UNI, LTS"><datalist id="units"><option value="UNI"><option value="LTS"></datalist></div>
    <div class="field full"><label for="product-description">Descripción <span class="required">*</span></label><input id="product-description" name="description" required maxlength="140" value="${escapeHtml(product ? product.description : "")}" placeholder="Descripción del artículo"></div>
    <div class="field"><label for="product-category">Categoría <span class="required">*</span></label><select id="product-category" name="category" required>${CATEGORIES.map(category => `<option value="${category.value}" ${product && product.category === category.value ? "selected" : ""}>${category.value} · ${category.label}</option>`).join("")}</select></div>
    ${isNew ? `<div class="field"><label for="product-initial">Stock inicial</label><input id="product-initial" name="initialQty" type="number" min="0" step="any" value="0"><p class="field-hint">Si cargás una cantidad, elegí dónde queda almacenada.</p></div>
    <div class="field full"><label for="product-location">Ubicación del saldo inicial</label><select id="product-location" name="locationId"><option value="">Sin saldo inicial</option>${locationOptions}</select></div>` : ""}
    <div class="field full"><label for="product-observations">Observaciones</label><textarea id="product-observations" name="observations" maxlength="500" placeholder="Notas sobre el artículo">${escapeHtml(product ? product.observations : "")}</textarea></div>
    </div>`;
  openDialog(isNew ? "Nuevo artículo" : "Editar artículo", isNew ? "Completá los datos del catálogo y, si corresponde, su saldo inicial." : "Actualizá los datos descriptivos del artículo.", content, (data, form) => {
    const code = String(data.get("code") || "").trim();
    const description = String(data.get("description") || "").trim();
    const unit = String(data.get("unit") || "").trim();
    const category = String(data.get("category") || "");
    const duplicate = state.products.some(entry => entry.code.toLocaleLowerCase("es") === code.toLocaleLowerCase("es") && entry.id !== productId);
    if (duplicate) return showFormError(form, "Ya existe un artículo con ese código.");
    if (!CATEGORIES.some(entry => entry.value === category)) return showFormError(form, "Seleccioná una categoría válida.");
    const next = JSON.parse(JSON.stringify(state));
    if (isNew) {
      const initialQty = Number(data.get("initialQty") || 0);
      const locationId = String(data.get("locationId") || "");
      if (!Number.isFinite(initialQty) || initialQty < 0) return showFormError(form, "El stock inicial debe ser un número igual o mayor que cero.");
      if (initialQty > 0 && !getLocation(locationId)) return showFormError(form, "Elegí la ubicación donde se guardará el saldo inicial.");
      const newProduct = { id: makeId(), code, description, unit, category, initialQty, observations: String(data.get("observations") || "").trim() };
      next.products.push(newProduct);
      if (initialQty > 0) next.openingBalances.push({ productId: newProduct.id, locationId, quantity: initialQty });
    } else {
      const changed = next.products.find(entry => entry.id === productId);
      changed.code = code;
      changed.description = description;
      changed.unit = unit;
      changed.category = category;
      changed.observations = String(data.get("observations") || "").trim();
    }
    if (saveState(next, isNew ? "Artículo creado." : "Artículo actualizado.")) closeDialog();
  });
}

function movementFields(type = "Ingreso") {
  const needsSource = ["Egreso", "Préstamo", "Transferencia"].includes(type);
  const needsDestination = ["Ingreso", "Devolución", "Transferencia"].includes(type);
  const productOptions = state.products.map(product =>
    `<option value="${escapeHtml(product.id)}">${escapeHtml(product.code)} · ${escapeHtml(product.description)}</option>`
  ).join("");
  const locationOptions = state.locations.map(location =>
    `<option value="${escapeHtml(location.id)}">${escapeHtml(location.code)} · ${escapeHtml(location.name)}</option>`
  ).join("");
  return `<div class="form-grid">
    <div class="field full"><label for="movement-product">Artículo <span class="required">*</span></label><select id="movement-product" name="productId" required><option value="">Seleccionar artículo</option>${productOptions}</select></div>
    <div class="field"><label for="movement-type">Tipo <span class="required">*</span></label><select id="movement-type" name="type" required>${MOVEMENT_TYPES.map(value => `<option value="${value}" ${type === value ? "selected" : ""}>${value}</option>`).join("")}</select></div>
    <div class="field"><label for="movement-date">Fecha <span class="required">*</span></label><input id="movement-date" name="date" type="date" required value="${localDateString()}"></div>
    <div class="field"><label for="movement-quantity">Cantidad <span class="required">*</span></label><input id="movement-quantity" name="quantity" type="number" min="0.01" step="any" required placeholder="0"></div>
    <div class="field"><label for="movement-reference">Comprobante</label><input id="movement-reference" name="reference" maxlength="100" placeholder="Remito, factura o referencia"></div>
    <div class="field ${needsSource ? "" : "hidden"}" data-location-field="source"><label for="movement-source">Desde <span class="required">*</span></label><select id="movement-source" name="sourceLocationId"><option value="">Seleccionar ubicación</option>${locationOptions}</select></div>
    <div class="field ${needsDestination ? "" : "hidden"}" data-location-field="destination"><label for="movement-destination">Hacia <span class="required">*</span></label><select id="movement-destination" name="destinationLocationId"><option value="">Seleccionar ubicación</option>${locationOptions}</select></div>
    <div class="field full"><label for="movement-note">Observaciones</label><textarea id="movement-note" name="note" maxlength="500" placeholder="Detalle adicional del movimiento"></textarea></div>
    </div>`;
}

function openMovementDialog() {
  if (!state.products.length) {
    showToast("Primero agregá un artículo al inventario.", true);
    activeView = "inventory";
    render();
    openProductDialog();
    return;
  }
  if (!state.locations.length) {
    showToast("Primero agregá una ubicación.", true);
    activeView = "locations";
    render();
    openLocationDialog();
    return;
  }
  const subtitle = "El saldo se actualiza al guardar y no se permiten egresos mayores a las existencias.";
  openDialog("Registrar movimiento", subtitle, movementFields(), (data, form) => {
    const productId = String(data.get("productId") || "");
    const type = String(data.get("type") || "");
    const date = String(data.get("date") || "");
    const quantity = Number(data.get("quantity"));
    const sourceLocationId = String(data.get("sourceLocationId") || "");
    const destinationLocationId = String(data.get("destinationLocationId") || "");
    if (!getProduct(productId)) return showFormError(form, "Seleccioná un artículo válido.");
    if (!MOVEMENT_TYPES.includes(type)) return showFormError(form, "Seleccioná un tipo de movimiento válido.");
    if (!date || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return showFormError(form, "Ingresá una fecha válida.");
    if (!Number.isFinite(quantity) || quantity <= 0) return showFormError(form, "La cantidad debe ser mayor que cero.");
    if (["Egreso", "Préstamo", "Transferencia"].includes(type) && !getLocation(sourceLocationId)) return showFormError(form, "Seleccioná la ubicación de origen.");
    if (["Ingreso", "Devolución", "Transferencia"].includes(type) && !getLocation(destinationLocationId)) return showFormError(form, "Seleccioná la ubicación de destino.");
    if (type === "Transferencia" && sourceLocationId === destinationLocationId) return showFormError(form, "El origen y el destino deben ser distintos.");
    if (["Egreso", "Préstamo", "Transferencia"].includes(type)) {
      const available = getLocationStock(productId, sourceLocationId);
      if (quantity > available) return showFormError(form, `Stock insuficiente en esa ubicación. Disponible: ${formatNumber(available)} ${getProduct(productId).unit}.`);
    }
    const next = JSON.parse(JSON.stringify(state));
    next.movements.push({
      id: makeId(), productId, type, date, quantity,
      reference: String(data.get("reference") || "").trim(),
      sourceLocationId: ["Egreso", "Préstamo", "Transferencia"].includes(type) ? sourceLocationId : "",
      destinationLocationId: ["Ingreso", "Devolución", "Transferencia"].includes(type) ? destinationLocationId : "",
      note: String(data.get("note") || "").trim()
    });
    if (saveState(next, "Movimiento registrado y saldo actualizado.")) closeDialog();
  });
  const typeSelect = dialogRoot.querySelector("#movement-type");
  typeSelect.addEventListener("change", () => {
    const form = dialogRoot.querySelector("form");
    updateMovementFields(typeSelect, form);
  });
}

function updateMovementFields(typeSelect, form) {
  const nextFields = movementFields(typeSelect.value);
  const temp = document.createElement("div");
  temp.innerHTML = nextFields;
  const updatedGrid = temp.firstElementChild;
  const currentGrid = form.querySelector(".form-grid");
  const preserved = ["productId", "date", "quantity", "reference", "sourceLocationId", "destinationLocationId", "note"];
  preserved.forEach(name => {
    const current = form.elements.namedItem(name);
    const replacement = updatedGrid.querySelector(`[name="${name}"]`);
    if (current && replacement) replacement.value = current.value;
  });
  currentGrid.replaceWith(updatedGrid);
  const refreshedTypeSelect = form.querySelector("#movement-type");
  refreshedTypeSelect.addEventListener("change", () => updateMovementFields(refreshedTypeSelect, form));
  refreshedTypeSelect.focus();
}

function openLocationDialog(locationId = "") {
  const location = locationId ? getLocation(locationId) : null;
  if (locationId && !location) {
    showToast("No se encontró la ubicación para editar.", true);
    return;
  }
  const content = `<div class="form-grid">
    <div class="field"><label for="location-code">Código <span class="required">*</span></label><input id="location-code" name="code" required maxlength="30" value="${escapeHtml(location ? location.code : "")}" placeholder="Ej. DEP-01"></div>
    <div class="field"><label for="location-type">Tipo <span class="required">*</span></label><select id="location-type" name="type" required>${LOCATION_TYPES.map(type => `<option value="${type}" ${location && location.type === type ? "selected" : ""}>${type}</option>`).join("")}</select></div>
    <div class="field full"><label for="location-name">Nombre <span class="required">*</span></label><input id="location-name" name="name" required maxlength="80" value="${escapeHtml(location ? location.name : "")}" placeholder="Nombre de la ubicación"></div>
    </div>`;
  openDialog(location ? "Editar ubicación" : "Nueva ubicación", "Identificá dónde se almacena el stock.", content, (data, form) => {
    const code = String(data.get("code") || "").trim();
    const name = String(data.get("name") || "").trim();
    const type = String(data.get("type") || "");
    const duplicate = state.locations.some(entry => entry.code.toLocaleLowerCase("es") === code.toLocaleLowerCase("es") && entry.id !== locationId);
    if (duplicate) return showFormError(form, "Ya existe una ubicación con ese código.");
    if (!LOCATION_TYPES.includes(type)) return showFormError(form, "Seleccioná un tipo de ubicación válido.");
    const next = JSON.parse(JSON.stringify(state));
    if (location) {
      const changed = next.locations.find(entry => entry.id === locationId);
      changed.code = code;
      changed.name = name;
      changed.type = type;
    } else {
      next.locations.push({ id: makeId(), code, name, type });
    }
    if (saveState(next, location ? "Ubicación actualizada." : "Ubicación creada.")) closeDialog();
  });
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(filename, headers, rows) {
  const content = [headers, ...rows].map(row => row.map(csvCell).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("Archivo CSV descargado.");
}

function exportInventory() {
  const rows = state.products.flatMap(product => state.locations.map(location => [
    product.code, product.description, product.category, product.unit,
    state.openingBalances.filter(balance => balance.productId === product.id && balance.locationId === location.id).reduce((sum, balance) => sum + balance.quantity, 0),
    getLocationStock(product.id, location.id), product.observations, location.code, location.name
  ]));
  downloadCsv("inventario.csv", ["CODIGO", "DESCRIPCION", "CATEGORIA", "UNIDAD", "INICIAL", "ACTUAL", "OBSERVACIONES", "COD_DEP", "DES_DEP"], rows);
}

function exportMovements() {
  const ledgerBalances = getMovementBalances();
  const rows = [...state.movements].sort((a, b) => a.date.localeCompare(b.date)).map(movement => {
    const product = getProduct(movement.productId);
    const source = getLocation(movement.sourceLocationId);
    const destination = getLocation(movement.destinationLocationId);
    return [
      movement.date, product ? product.code : "", product ? product.description : "", movement.type,
      movement.reference,
      movement.type === "Ingreso" || movement.type === "Devolución" ? movement.quantity : "",
      movement.type === "Egreso" || movement.type === "Préstamo" ? movement.quantity : "",
      ledgerBalances.get(movement.id), source ? source.code : "", destination ? destination.code : "", movement.note
    ];
  });
  downloadCsv("movimientos.csv", ["FECHA", "COD_ART", "DES_ART", "TIPO", "COMPROBANTE", "INGRESO", "SALIDA", "SALDO", "COD_DEP_ORIGEN", "COD_DEP_DESTINO", "OBSERVACIONES"], rows);
}

document.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    activeView = viewButton.dataset.view;
    selectedLocationId = "";
    searchTerm = "";
    render();
    return;
  }
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const action = actionButton.dataset.action;
  if (action === "new-product") openProductDialog();
  if (action === "edit-product") openProductDialog(actionButton.dataset.id);
  if (action === "new-movement") openMovementDialog();
  if (action === "new-location") openLocationDialog();
  if (action === "edit-location") openLocationDialog(actionButton.dataset.id);
  if (action === "view-location") {
    selectedLocationId = actionButton.dataset.id;
    activeView = "locations";
    render();
  }
  if (action === "back-locations") {
    selectedLocationId = "";
    render();
  }
  if (action === "close-dialog" && (event.target === actionButton || actionButton.classList.contains("dialog-close"))) closeDialog();
  if (action === "export-inventory") exportInventory();
  if (action === "export-movements") exportMovements();
});

document.addEventListener("input", event => {
  if (event.target.id === "inventory-search" || event.target.id === "movement-search") {
    searchTerm = event.target.value;
    const selectionStart = event.target.selectionStart;
    const selectionEnd = event.target.selectionEnd;
    render();
    const replacement = document.querySelector(`#${event.target.id}`);
    replacement.focus();
    replacement.setSelectionRange(selectionStart, selectionEnd);
  }
});

document.addEventListener("change", event => {
  if (event.target.id === "inventory-filter") {
    inventoryFilter = event.target.value;
    render();
  }
  if (event.target.id === "movement-filter") {
    movementFilter = event.target.value;
    render();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && dialogRoot.firstElementChild) closeDialog();
});

render();
