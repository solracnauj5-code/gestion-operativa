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
