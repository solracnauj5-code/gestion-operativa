import { store } from "./store.js";
import { PAGE_META, MOVEMENT_TYPES, STOCK_TYPES } from "./constants.js";
import {
  escapeHtml, formatNumber, formatDate, localDateString, categoryLabel
} from "./utils.js";
import {
  getProduct,
  getProductStock,
  getProductLots,
  getMovementBalances,
  filterProductsByStockType,
  filterMovementsByStockType,
  filterMovementsByDateRange
} from "./stock.js";

const appContent = document.querySelector("#app-content");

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
  if (!store.state) {
    appContent.innerHTML = store.storageError
      ? `<div class="storage-error">${escapeHtml(store.storageError)} Cerrá y volvé a abrir la aplicación; no se sobrescribieron los datos.</div>`
      : '<div class="storage-loading">Cargando datos guardados...</div>';
    return;
  }
  document.querySelectorAll("[data-view]").forEach(button => {
    button.classList.toggle("active", button.dataset.view === store.activeView);
  });
  if (store.storageError) {
    appContent.innerHTML = `<div class="storage-error">${escapeHtml(store.storageError)} No se sobrescribieron los datos guardados.</div>`;
    return;
  }
  const views = {
    dashboard: renderDashboard,
    inventory: renderInventory,
    movements: renderMovements,
    reports: renderReports
  };
  appContent.innerHTML = views[store.activeView]();
}

function renderDashboard() {
  const productsWithStock = store.state.products.filter(product => getProductStock(product.id) > 0).length;
  const outOfStock = store.state.products.length - productsWithStock;
  const thisMonth = localDateString().slice(0, 7);
  const monthMovements = store.state.movements.filter(movement => movement.date.startsWith(thisMonth)).length;
  const recent = [...store.state.movements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const stockRows = [...store.state.products]
    .sort((a, b) => getProductStock(a.id) - getProductStock(b.id))
    .slice(0, 5);
  return `${pageHeading("dashboard", '<button class="button button-primary" type="button" data-action="new-product"><span aria-hidden="true">＋</span> Nuevo artículo</button>')}
    <div class="stats-grid">
      ${statCard("Artículos registrados", store.state.products.length, "En el catálogo", "▦")}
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
        ${recent.length ? `<div class="recent-list">${recent.map(renderRecentMovement).join("")}</div>` : emptyState("Sin movimientos", "Cuando registres ingresos, egresos, préstamos o devoluciones, aparecerán aquí.", "new-movement")}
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

function paperSummary(product) {
  if (product.category !== "PAP" || !product.paper) return "—";
  const measurements = [];
  if (product.paper.gramaje !== null && product.paper.gramaje !== undefined) {
    measurements.push(`${formatNumber(product.paper.gramaje)} g/m²`);
  }

  if (product.paper.metros !== null && product.paper.metros !== undefined) {
    measurements.push(`${formatNumber(product.paper.metros)} m`);
  }
  if (product.paper.ancho !== null && product.paper.ancho !== undefined) {
    measurements.push(`${formatNumber(product.paper.ancho)} cm`);
  }
  return measurements.join(" · ") || "—";
}

function lotSummary(product) {
  if (!product.requiresLot) return "—";
  const lots = getProductLots(product.id);
  return lots.length
    ? lots.map(entry => `${escapeHtml(entry.lot)}: ${formatNumber(entry.quantity)}`).join(" · ")
    : "—";
}

function renderInventory() {
  const query = store.searchTerm.trim().toLocaleLowerCase("es");
  const products = filterProductsByStockType(
    store.state.products,
    store.inventoryStockTypeFilter
  ).filter(product => {
    const matchesText = !query || [product.code, product.description, categoryLabel(product.category)]
      .some(value => value.toLocaleLowerCase("es").includes(query));
    const stock = getProductStock(product.id);
    return matchesText && (store.inventoryFilter === "all" || (store.inventoryFilter === "available" ? stock > 0 : stock === 0));
  });
  const rows = products.map(product => {
    const stock = getProductStock(product.id);
    return `<tr>
      <td><div class="table-primary">${escapeHtml(product.description)}</div><div class="table-secondary">${escapeHtml(product.code)}</div></td>
      <td><span class="badge neutral">${escapeHtml(categoryLabel(product.category))}</span></td>
      <td>${escapeHtml(paperSummary(product))}</td>
      <td>${lotSummary(product)}</td>
      <td>${escapeHtml(product.unit)}</td>
      <td class="table-number">${formatNumber(product.initialQty)}</td>
      <td><span class="table-number">${formatNumber(stock)}</span></td>
      <td><span class="badge ${stock > 0 ? "" : "danger"}">${stock > 0 ? "Disponible" : "Agotado"}</span></td>
      <td><button class="row-action" type="button" data-action="edit-product" data-id="${escapeHtml(product.id)}" aria-label="Editar ${escapeHtml(product.description)}" title="Editar">✎</button></td>
    </tr>`;
  }).join("");
  return `${pageHeading("inventory", '<button class="button button-primary" type="button" data-action="new-product"><span aria-hidden="true">＋</span> Nuevo artículo</button>')}
    <div class="toolbar">
      <div class="toolbar-left"><label class="search-box"><span class="search-icon">⌕</span><input id="inventory-search" type="search" placeholder="Buscar por artículo o código" value="${escapeHtml(store.searchTerm)}" aria-label="Buscar artículos"></label></div>
      <div class="toolbar-right"><select id="inventory-filter" class="filter-select" aria-label="Filtrar por existencia">
        <option value="all" ${store.inventoryFilter === "all" ? "selected" : ""}>Todas las existencias</option>
        <option value="available" ${store.inventoryFilter === "available" ? "selected" : ""}>Con stock</option>
        <option value="empty" ${store.inventoryFilter === "empty" ? "selected" : ""}>Sin stock</option>
      </select></div>
      <div class="toolbar-right"><select id="inventory-stock-type-filter" class="filter-select" aria-label="Filtrar por tipo de stock">
        <option value="all" ${store.inventoryStockTypeFilter === "all" ? "selected" : ""}>Todos los tipos</option>
        ${STOCK_TYPES.map(stockType => `<option value="${stockType.value}" ${store.inventoryStockTypeFilter === stockType.value ? "selected" : ""}>${stockType.label}</option>`).join("")}
      </select></div>
    </div>
    <section class="table-card">
      ${products.length ? `<div class="table-wrap"><table><thead><tr><th>ARTÍCULO</th><th>TIPO DE STOCK</th><th>MEDIDAS DE PAPEL</th><th>LOTES</th><th>UNIDAD</th><th>INICIAL</th><th>ACTUAL</th><th>ESTADO</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState(store.state.products.length ? "No encontramos artículos" : "El inventario está vacío", store.state.products.length ? "Probá con otro código o cambiá los filtros." : "Agregá el primer artículo y registrá su stock inicial.", store.state.products.length ? "" : "new-product")}
      <div class="table-footer"><span>${products.length} de ${store.state.products.length} artículos</span><span>Saldo actual calculado por movimientos</span></div>
    </section>`;
}

function renderMovements() {
  const query = store.searchTerm.trim().toLocaleLowerCase("es");
  const ledgerBalances = getMovementBalances();
  const movements = [...store.state.movements]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter(movement => {
      const product = getProduct(movement.productId);
      const matchesText = !query || [
        movement.reference, movement.note, movement.type,
        movement.lot,
        product ? product.code : "", product ? product.description : ""
      ].some(value => String(value || "").toLocaleLowerCase("es").includes(query));
      return matchesText && (store.movementFilter === "all" || movement.type === store.movementFilter);
    });
  const rows = movements.map(movement => {
    const product = getProduct(movement.productId);
    return `<tr>
      <td>${formatDate(movement.date)}</td>
      <td><span class="badge ${movement.type === "Egreso" ? "danger" : movement.type === "Transferencia" ? "warning" : ""}">${escapeHtml(movement.type)}</span></td>
      <td><div class="table-primary">${escapeHtml(product ? product.description : "Artículo eliminado")}</div><div class="table-secondary">${escapeHtml(product ? product.code : "")}</div></td>
      <td>${escapeHtml(movement.reference || "—")}</td>
      <td>${escapeHtml(movement.lot || "—")}</td>
      <td class="table-number">${movement.type === "Ingreso" || movement.type === "Devolución" ? formatNumber(movement.quantity) : "—"}</td>
      <td class="table-number">${movement.type === "Egreso" || movement.type === "Préstamo" ? formatNumber(movement.quantity) : "—"}</td>
      <td class="table-number">${formatNumber(ledgerBalances.get(movement.id))} ${escapeHtml(product ? product.unit : "")}</td>
      <td>${escapeHtml(movement.note || "—")}</td>
    </tr>`;
  }).join("");
  return `${pageHeading("movements", '<button class="button button-primary" type="button" data-action="new-movement"><span aria-hidden="true">＋</span> Registrar movimiento</button>')}
    <div class="toolbar">
      <div class="toolbar-left"><label class="search-box"><span class="search-icon">⌕</span><input id="movement-search" type="search" placeholder="Buscar artículo o comprobante" value="${escapeHtml(store.searchTerm)}" aria-label="Buscar movimientos"></label></div>
      <div class="toolbar-right"><select id="movement-filter" class="filter-select" aria-label="Filtrar por tipo">
        <option value="all" ${store.movementFilter === "all" ? "selected" : ""}>Todos los tipos</option>
        ${MOVEMENT_TYPES.map(type => `<option value="${type}" ${store.movementFilter === type ? "selected" : ""}>${type}</option>`).join("")}
      </select></div>
    </div>
    <section class="table-card">
      ${movements.length ? `<div class="table-wrap"><table><thead><tr><th>FECHA</th><th>TIPO</th><th>ARTÍCULO</th><th>COMPROBANTE</th><th>LOTE</th><th>INGRESO</th><th>SALIDA</th><th>SALDO</th><th>OBSERVACIONES</th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState(store.state.movements.length ? "No hay resultados" : "Aún no hay movimientos", store.state.movements.length ? "Probá con otro término o tipo de movimiento." : "Registrá un ingreso, egreso, préstamo o devolución.", store.state.movements.length ? "" : "new-movement")}
      <div class="table-footer"><span>${movements.length} movimientos</span><span>Saldo actualizado automáticamente</span></div>
    </section>`;
}

function renderReports() {
  const filteredProducts = filterProductsByStockType(
    store.state.products,
    store.reportStockTypeFilter
  );
  const filteredMovements = filterMovementsByDateRange(
    filterMovementsByStockType(
      store.state.movements,
      store.reportStockTypeFilter
    ),
    store.reportDateFrom,
    store.reportDateTo
  );
  return `${pageHeading("reports")}
    <section class="report-intro">
      <div><h2>Datos listos para exportar</h2><p>Descargá el inventario actual o el historial de movimientos en formato CSV.</p></div>
      <div class="report-actions"><label class="report-filter"><span>Tipo de stock</span><select id="report-stock-type-filter" class="filter-select" aria-label="Filtrar reporte por tipo de stock">
        <option value="all" ${store.reportStockTypeFilter === "all" ? "selected" : ""}>Todos los tipos</option>
        ${STOCK_TYPES.map(stockType => `<option value="${stockType.value}" ${store.reportStockTypeFilter === stockType.value ? "selected" : ""}>${stockType.label}</option>`).join("")}
      </select></label><label class="report-filter"><span>Desde</span><input id="report-date-from" class="filter-select" type="date" value="${store.reportDateFrom}" aria-label="Fecha desde"></label><label class="report-filter"><span>Hasta</span><input id="report-date-to" class="filter-select" type="date" value="${store.reportDateTo}" aria-label="Fecha hasta"></label><button class="button button-secondary" type="button" data-action="export-inventory">↓ Inventario CSV</button><button class="button button-secondary" type="button" data-action="export-movements">↓ Movimientos CSV</button></div>
    </section>
    <div class="report-summary">
      <div class="report-stat"><span>Artículos en catálogo</span><strong>${filteredProducts.length}</strong></div>
      <div class="report-stat"><span>Movimientos registrados</span><strong>${filteredMovements.length}</strong></div>
    </div>
    <section class="table-card">
      <div class="panel-header"><div><h2>Existencias actuales</h2><p>El saldo combina stock inicial y movimientos registrados.</p></div></div>
      ${filteredProducts.length ? `<div class="table-wrap"><table><thead><tr><th>ARTÍCULO</th><th>TIPO DE STOCK</th><th>MEDIDAS DE PAPEL</th><th>LOTES</th><th>UNIDAD</th><th>INICIAL</th><th>ACTUAL</th></tr></thead><tbody>${filteredProducts.map(product => {
        const opening = store.state.openingBalances.filter(balance => balance.productId === product.id).reduce((sum, entry) => sum + entry.quantity, 0);
        const current = getProductStock(product.id);
        return `<tr><td><div class="table-primary">${escapeHtml(product.description)}</div><div class="table-secondary">${escapeHtml(product.code)}</div></td><td><span class="badge neutral">${escapeHtml(categoryLabel(product.category))}</span></td><td>${escapeHtml(paperSummary(product))}</td><td>${lotSummary(product)}</td><td>${escapeHtml(product.unit)}</td><td>${formatNumber(opening)}</td><td class="table-number">${formatNumber(current)}</td></tr>`;
      }).join("")}</tbody></table></div>` : emptyState("Sin datos para mostrar", "Cargá artículos y sus saldos iniciales para consultar las existencias.")}
    </section>`;
}

export { render };
