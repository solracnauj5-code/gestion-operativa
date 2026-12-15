import { store } from "./store.js";

function getProduct(productId) {
  return store.state.products.find(product => product.id === productId);
}

function filterProductsByStockType(products, stockType = "all") {
  return stockType === "all"
    ? products
    : products.filter(product => product.category === stockType);
}

function filterMovementsByStockType(movements, stockType = "all", sourceState = store.state) {
  if (stockType === "all") return movements;
  return movements.filter(movement => {
    const product = sourceState.products.find(entry => entry.id === movement.productId);
    return product?.category === stockType;
  });
}

function filterMovementsByDateRange(movements, fromDate = "", toDate = "") {
  return movements.filter(movement =>
    (!fromDate || movement.date >= fromDate)
    && (!toDate || movement.date <= toDate)
  );
}

function getProductStock(productId, sourceState = store.state) {
  const opening = sourceState.openingBalances
    .filter(balance => balance.productId === productId)
    .reduce((total, balance) => total + balance.quantity, 0);
  return sourceState.movements.reduce((total, movement) => {
    if (movement.productId !== productId) return total;
    if (movement.type === "Ingreso" || movement.type === "Devolución") {
      return total + movement.quantity;
    }

    if (movement.type === "Egreso" || movement.type === "Préstamo") {
      return total - movement.quantity;
    }
    return total;
  }, opening);
}

function getProductLotStock(productId, lot, sourceState = store.state) {
  const opening = sourceState.openingBalances
    .filter(balance => balance.productId === productId && balance.lot === lot)
    .reduce((total, balance) => total + balance.quantity, 0);
  return sourceState.movements.reduce((total, movement) => {
    if (movement.productId !== productId || movement.lot !== lot) return total;
    if (movement.type === "Ingreso" || movement.type === "Devolución") {
      return total + movement.quantity;
    }
    if (movement.type === "Egreso" || movement.type === "Préstamo") {
      return total - movement.quantity;
    }
    return total;
  }, opening);
}

function getProductLots(productId, sourceState = store.state) {
  const lots = new Set();
  sourceState.openingBalances.forEach(balance => {
    if (balance.productId === productId && balance.lot) lots.add(balance.lot);
  });
  sourceState.movements.forEach(movement => {
    if (movement.productId === productId && movement.lot) lots.add(movement.lot);
  });
  return [...lots].map(lot => ({
    lot,
    quantity: getProductLotStock(productId, lot, sourceState)
  }));
}

function getMovementBalances(sourceState = store.state) {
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

export {
  getProduct,
  getProductStock,
  getProductLotStock,
  getProductLots,
  getMovementBalances,
  filterProductsByStockType,
  filterMovementsByStockType,
  filterMovementsByDateRange
};
