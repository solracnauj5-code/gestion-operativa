import test from "node:test";
import assert from "node:assert/strict";

const appContent = { innerHTML: "" };
globalThis.document = {
  querySelector: selector => selector === "#app-content" ? appContent : null,
  querySelectorAll: () => []
};

const { render } = await import("../views.js");
const { store } = await import("../store.js");

test("render muestra el dashboard con datos actuales", () => {
  store.state = {
    products: [{
      id: "p1",
      code: "A",
      description: "Artículo",
      unit: "UNI",
      category: "MAQ"
    }],
    openingBalances: [{
      productId: "p1",
      quantity: 3
    }],
    movements: []
  };
  store.activeView = "dashboard";
  store.storageError = "";

  render();

  assert.match(appContent.innerHTML, /Resumen/);
  assert.match(appContent.innerHTML, /Artículo/);
  assert.match(appContent.innerHTML, /3/);
});

test("reportes no muestra una tabla por ubicación", () => {
  store.activeView = "reports";
  store.storageError = "";

  render();

  assert.doesNotMatch(appContent.innerHTML, /Existencias por ubicación|Ubicaciones activas/);
});

test("inventario muestra las medidas de papel", () => {
  store.state = {
    products: [{
      id: "p2",
      code: "PAP-01",
      description: "Papel ilustración",
      unit: "ROL",
      category: "PAP",
      paper: { gramaje: 80, metros: 100, ancho: 150 }
    }],
    openingBalances: [],
    movements: []
  };
  store.activeView = "inventory";
  store.searchTerm = "";
  store.inventoryFilter = "all";
  store.storageError = "";

  render();

  assert.match(appContent.innerHTML, /80 g\/m²/);
  assert.match(appContent.innerHTML, /100 m/);
  assert.match(appContent.innerHTML, /150 cm/);
});

test("inventario filtra por tipo de stock", () => {
  store.state = {
    products: [
      { id: "p1", code: "TIN-01", description: "Tinta", unit: "LTS", category: "TIN" },
      { id: "p2", code: "PAP-01", description: "Papel", unit: "ROL", category: "PAP" }
    ],
    openingBalances: [],
    movements: []
  };
  store.activeView = "inventory";
  store.searchTerm = "";
  store.inventoryFilter = "all";
  store.inventoryStockTypeFilter = "PAP";
  store.storageError = "";

  render();

  assert.match(appContent.innerHTML, /Papel/);
  assert.doesNotMatch(appContent.innerHTML, /table-primary">Tinta</);
});

test("reportes filtra por tipo de stock", () => {
  store.state = {
    products: [
      { id: "p1", code: "TIN-01", description: "Tinta", unit: "LTS", category: "TIN" },
      { id: "p2", code: "PAP-01", description: "Papel", unit: "ROL", category: "PAP" }
    ],
    openingBalances: [],
    movements: []
  };
  store.activeView = "reports";
  store.reportStockTypeFilter = "PAP";
  store.storageError = "";

  render();

  assert.match(appContent.innerHTML, /Papel/);
  assert.doesNotMatch(appContent.innerHTML, /table-primary">Tinta</);
});

test("reportes ofrece rango de fechas y no muestra cantidades por unidad", () => {
  store.state = {
    products: [],
    openingBalances: [],
    movements: []
  };
  store.activeView = "reports";
  store.reportStockTypeFilter = "all";
  store.reportDateFrom = "2026-01-01";
  store.reportDateTo = "2026-01-31";
  store.storageError = "";

  render();

  assert.match(appContent.innerHTML, /id="report-date-from"/);
  assert.match(appContent.innerHTML, /id="report-date-to"/);
  assert.doesNotMatch(appContent.innerHTML, /Cantidades por unidad/);
});
