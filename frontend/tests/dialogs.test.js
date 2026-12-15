import test from "node:test";
import assert from "node:assert/strict";

globalThis.document = {
  querySelector: () => ({
    innerHTML: "",
    querySelector: () => null
  }),
  createElement: () => ({
    innerHTML: "",
    firstElementChild: null
  })
};

const { movementFields, productFields } = await import("../dialogs.js");
const { store } = await import("../store.js");

test("movementFields no solicita ubicaciones ni ofrece transferencias", () => {
  store.state = {
    products: [{ id: "p1", code: "A", description: "Artículo" }],
    openingBalances: [],
    movements: []
  };

  const html = movementFields("Ingreso");

  assert.doesNotMatch(html, /sourceLocationId|destinationLocationId/);
  assert.doesNotMatch(html, /Transferencia/);
});

test("productFields incluye medidas métricas para papel", () => {
  const html = productFields({
    code: "PAP-01",
    category: "PAP",
    paper: { gramaje: 80, metros: 100, ancho: 150 }
  });

  assert.match(html, /Gramaje \(g\/m²\)/);
  assert.match(html, /Metros \(m\)/);
  assert.match(html, /Ancho \(cm\)/);
  assert.match(html, /value="80"/);
  assert.match(html, /value="100"/);
  assert.match(html, /value="150"/);
});

test("productFields permite marcar una tinta como requiere lote", () => {
  const html = productFields({
    code: "TIN-01",
    category: "TIN",
    requiresLot: true
  });

  assert.match(html, /name="requiresLot"/);
  assert.match(html, /checked/);
});

test("productFields incluye color opcional para tintas", () => {
  const html = productFields({
    code: "TIN-01",
    category: "TIN",
    color: "Magenta"
  });

  assert.match(html, /name="color"/);
  assert.match(html, /value="Magenta"/);
  assert.doesNotMatch(html, /name="color" required/);
});

test("movementFields muestra el lote solo para tintas que lo requieren", () => {
  store.state = {
    products: [
      { id: "p1", code: "TIN-01", description: "Tinta con lote", category: "TIN", requiresLot: true },
      { id: "p2", code: "TIN-02", description: "Tinta sin lote", category: "TIN", requiresLot: false }
    ],
    openingBalances: [],
    movements: []
  };

  assert.match(movementFields("Ingreso", store.state.products[0]), /name="lot"/);
  assert.doesNotMatch(movementFields("Ingreso", store.state.products[1]), /name="lot"/);
});
