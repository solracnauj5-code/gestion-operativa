import { store, readState } from "./store.js";
import { render } from "./views.js";
import {
  openProductDialog,
  openMovementDialog,
  closeDialog,
  exportInventory,
  exportMovements
} from "./dialogs.js";

store.services.render = render;

document.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    store.activeView = viewButton.dataset.view;
    store.searchTerm = "";
    render();
    return;
  }
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const action = actionButton.dataset.action;
  if (action === "new-product") openProductDialog();
  if (action === "edit-product") openProductDialog(actionButton.dataset.id);
  if (action === "new-movement") openMovementDialog();
  if (action === "close-dialog" && (event.target === actionButton || actionButton.classList.contains("dialog-close"))) closeDialog();
  if (action === "export-inventory") exportInventory();
  if (action === "export-movements") exportMovements();
});

document.addEventListener("input", event => {
  if (event.target.id === "inventory-search" || event.target.id === "movement-search") {
    store.searchTerm = event.target.value;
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
    store.inventoryFilter = event.target.value;
    render();
  }
  if (event.target.id === "movement-filter") {
    store.movementFilter = event.target.value;
    render();
  }
  if (event.target.id === "inventory-stock-type-filter") {
    store.inventoryStockTypeFilter = event.target.value;
    render();
  }
  if (event.target.id === "report-stock-type-filter") {
    store.reportStockTypeFilter = event.target.value;
    render();
  }
  if (event.target.id === "report-date-from") {
    store.reportDateFrom = event.target.value;
    render();
  }
  if (event.target.id === "report-date-to") {
    store.reportDateTo = event.target.value;
    render();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && document.querySelector("#dialog-root").firstElementChild) {
    closeDialog();
  }
});

async function initializeApp() {
  try {
    store.state = await readState();
  } catch (error) {
    store.storageError = `No se pudieron leer los datos guardados: ${error.message}`;
  }
  render();
}

initializeApp();
