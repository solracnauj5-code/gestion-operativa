import test from "node:test";
import assert from "node:assert/strict";

import { store } from "../store.js";
import {
  getProductStock,
  getMovementBalances,
  filterProductsByStockType,
  filterMovementsByStockType
} from "../stock.js";

const state = {
  products: [
    { id: "p1", code: "A", description: "Artículo", unit: "UNI" },
    { id: "p2", code: "B", description: "Otro", unit: "UNI" }
  ],
  openingBalances: [
    { productId: "p1", quantity: 10 },
    { productId: "p2", quantity: 5 }
  ],
  movements: [
    { id: "m1", productId: "p1", type: "Ingreso", date: "2026-01-02", quantity: 4 },
    { id: "m2", productId: "p1", type: "Transferencia", date: "2026-01-03", quantity: 6 },
    { id: "m3", productId: "p1", type: "Egreso", date: "2026-01-04", quantity: 3 },
    { id: "m4", productId: "p1", type: "Devolución", date: "2026-01-05", quantity: 1 }
  ]
};

test("calcula stock total sin ubicaciones", () => {
  assert.equal(getProductStock("p1", state), 12);
});

test("calcula saldos históricos respetando fecha y orden", () => {
  const balances = getMovementBalances(state);
  assert.equal(balances.get("m1"), 14);
  assert.equal(balances.get("m2"), 14);
  assert.equal(balances.get("m3"), 11);
  assert.equal(balances.get("m4"), 12);
});

test("filtra productos y movimientos por tipo de stock", () => {
  const products = [
    { id: "p1", category: "TIN" },
    { id: "p2", category: "PAP" },
    { id: "p3", category: "MAQ" }
  ];
  const movements = [
    { id: "m1", productId: "p1" },
    { id: "m2", productId: "p2" }
  ];
  const sourceState = { products, movements: [] };

  assert.deepEqual(
    filterProductsByStockType(products, "PAP").map(product => product.id),
    ["p2"]
  );
  assert.deepEqual(
    filterMovementsByStockType(movements, "PAP", sourceState).map(movement => movement.id),
    ["m2"]
  );
});

