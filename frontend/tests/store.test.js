import test from "node:test";
import assert from "node:assert/strict";

import {
  store,
  validateState,
  normalizeState,
  readState,
  saveState
} from "../store.js";

const emptyState = {
  products: [],
  openingBalances: [],
  movements: []
};

test("validateState rechaza estructuras incompletas", () => {
  assert.throws(() => validateState({ products: [] }), /formato esperado/);
  assert.equal(validateState(emptyState), emptyState);
});

test("validateState rechaza tipos de stock no válidos", () => {
  assert.throws(
    () => validateState({
      products: [{ id: "p1", category: "ACT" }],
      openingBalances: [],
      movements: []
    }),
    /tipo de stock no válido/
  );
});

test("validateState rechaza medidas de papel no válidas", () => {
  assert.throws(
    () => validateState({
      products: [{ id: "p1", category: "PAP", paper: { gramaje: -1 } }],
      openingBalances: [],
      movements: []
    }),
    /medidas de papel no válidas/
  );
});

test("validateState acepta artículos de tinta que requieren lote", () => {
  assert.doesNotThrow(() => validateState({
    products: [{ id: "p1", category: "TIN", requiresLot: true }],
    openingBalances: [{ productId: "p1", quantity: 5, lot: "LOTE-A" }],
    movements: [{ id: "m1", productId: "p1", type: "Ingreso", quantity: 2, lot: "LOTE-A" }]
  }));
});

test("normalizeState consolida ubicaciones antiguas en stock directo", () => {
  const normalized = normalizeState({
    products: [{ id: "p1", category: "TIN" }],
    locations: [
      { id: "dep", code: "05", name: "Depósito", type: "Depósito" },
      { id: "other", code: "TAL-01", name: "Taller", type: "Taller" }
    ],
    openingBalances: [
      { productId: "p1", locationId: "dep", quantity: 5 },
      { productId: "p1", locationId: "other", quantity: 3 }
    ],
    movements: [{
      id: "m1",
      productId: "p1",
      type: "Ingreso",
      quantity: 2,
      destinationLocationId: "other"
    }]
  });

  assert.deepEqual(normalized, {
    products: [{ id: "p1", category: "TIN" }],
    openingBalances: [{ productId: "p1", quantity: 8 }],
    movements: [{
      id: "m1",
      productId: "p1",
      type: "Ingreso",
      quantity: 2
    }]
  });
});

test("readState migra datos locales cuando el servidor está vacío", async () => {
  const local = {
    products: [{ id: "p1", category: "TIN" }],
    openingBalances: [],
    movements: []
  };
  let putBody;
  globalThis.localStorage = {
    getItem: () => JSON.stringify(local),
    setItem: () => {}
  };
  globalThis.fetch = async (url, options) => {
    if (options?.method === "PUT") {
      putBody = JSON.parse(options.body);
      return { ok: true, json: async () => putBody };
    }
    return { ok: true, json: async () => emptyState };
  };

  const result = await readState();
  assert.equal(result.products[0].id, "p1");
  assert.equal(putBody.products[0].id, "p1");
});

test("saveState guarda, actualiza el store y renderiza", async () => {
  const nextState = {
    products: [{ id: "p1", category: "MAQ" }],
    openingBalances: [],
    movements: []
  };
  let rendered = false;
  globalThis.localStorage = { setItem: () => {} };
  globalThis.fetch = async () => ({ ok: true, json: async () => nextState });
  globalThis.document = {
    querySelector: () => ({
      textContent: "",
      classList: { toggle() {}, add() {}, remove() {} }
    })
  };
  globalThis.window = {
    clearTimeout() {},
    setTimeout() { return 1; }
  };
  store.services.render = () => { rendered = true; };

  assert.equal(await saveState(nextState, ""), true);
  assert.equal(store.state, nextState);
  assert.equal(rendered, true);
});
