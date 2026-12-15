import { STORAGE_KEY, API_URL, STOCK_TYPES } from "./constants.js";

export const store = {
  state: null,
  activeView: "dashboard",
  searchTerm: "",
  inventoryFilter: "all",
  inventoryStockTypeFilter: "all",
  movementFilter: "all",
  reportStockTypeFilter: "all",
  reportDateFrom: "",
  reportDateTo: "",
  storageError: "",
  toastTimer: null,
  services: {}
};

function validateState(parsed) {
  if (!parsed || !Array.isArray(parsed.products)
    || !Array.isArray(parsed.openingBalances) || !Array.isArray(parsed.movements)) {
    throw new Error("Los datos guardados no tienen el formato esperado.");
  }
  if (parsed.products.some(product =>
    !STOCK_TYPES.some(stockType => stockType.value === product.category))) {
    throw new Error("Los datos guardados contienen un tipo de stock no válido.");
  }
  if (parsed.products.some(product =>
    product.requiresLot !== undefined && typeof product.requiresLot !== "boolean")) {
    throw new Error("Los datos guardados contienen una configuración de lote no válida.");
  }
  if (parsed.products.some(product =>
    product.color !== undefined && typeof product.color !== "string")) {
    throw new Error("Los datos guardados contienen un color no válido.");
  }
  const productsById = new Map(parsed.products.map(product => [product.id, product]));
  if (parsed.openingBalances.some(balance =>
    productsById.get(balance.productId)?.requiresLot
    && (typeof balance.lot !== "string" || !balance.lot.trim()))) {
    throw new Error("Los datos guardados contienen un saldo sin número de lote.");
  }
  if (parsed.movements.some(movement =>
    productsById.get(movement.productId)?.requiresLot
    && (typeof movement.lot !== "string" || !movement.lot.trim()))) {
    throw new Error("Los datos guardados contienen un movimiento sin número de lote.");
  }
  if (parsed.products.some(product => product.category === "PAP" && product.paper
    && (typeof product.paper !== "object" || Array.isArray(product.paper)
      || !["gramaje", "metros", "ancho"].every(field => {
      const value = product.paper[field] ?? null;
      return value === null
        || (typeof value === "number" && Number.isFinite(value) && value >= 0);
      })))) {
    throw new Error("Los datos guardados contienen medidas de papel no válidas.");
  }
  return parsed;
}

function normalizeState(parsed) {
  validateState(parsed);
  const balances = new Map();
  parsed.openingBalances.forEach(balance => {
    const key = `${balance.productId}\u0000${balance.lot || ""}`;
    const quantity = balances.get(key)?.quantity || 0;
    balances.set(key, {
      productId: balance.productId,
      quantity: quantity + balance.quantity,
      ...(balance.lot ? { lot: balance.lot } : {})
    });
  });
  const movements = parsed.movements.map(movement => {
    const normalized = { ...movement };
    delete normalized.sourceLocationId;
    delete normalized.destinationLocationId;
    delete normalized.locationId;
    return normalized;
  });
  return {
    products: parsed.products.map(product => ({ ...product })),
    openingBalances: [...balances.values()],
    movements
  };
}

function readLocalState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  return normalizeState(JSON.parse(raw));
}

function hasInventoryData(parsed) {
  return parsed.products.length > 0 || parsed.openingBalances.length > 0
    || parsed.movements.length > 0;
}

async function persistState(nextState) {
  const normalized = normalizeState(nextState);
  const response = await fetch(API_URL, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(normalized)
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || `El servidor respondió con código ${response.status}.`);
  }
  return validateState(await response.json());
}

async function readState() {
  const response = await fetch(API_URL);
  if (!response.ok) throw new Error(`El servidor respondió con código ${response.status}.`);
  const serverState = validateState(await response.json());
  const localState = readLocalState();
  const persisted = !hasInventoryData(serverState) && localState && hasInventoryData(localState)
    ? await persistState(localState)
    : serverState;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  return persisted;
}

export async function saveState(nextState, message) {
  try {
    const persisted = await persistState(nextState);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    store.state = persisted;
  } catch (error) {
    showToast(`No se pudo guardar el cambio: ${error.message}`, true);
    return false;
  }
  store.services.render();
  if (message) showToast(message);
  return true;
}

export function showToast(message, isError = false) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  window.clearTimeout(store.toastTimer);
  store.toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3200);
}

export {
  validateState,
  normalizeState,
  readLocalState,
  hasInventoryData,
  persistState,
  readState
};
