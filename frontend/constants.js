export const STORAGE_KEY = "gestion-operativa.stock.v2";
export const API_URL = "/api/state";
export const STOCK_TYPES = [
  { value: "TIN", label: "Tintas" },
  { value: "PAP", label: "Papel" },
  { value: "MAQ", label: "Máquinas" }
];
export const MOVEMENT_TYPES = ["Ingreso", "Egreso", "Transferencia", "Préstamo", "Devolución"];
export const NEW_MOVEMENT_TYPES = ["Ingreso", "Egreso", "Préstamo", "Devolución"];
export const PAGE_META = {
  dashboard: ["Resumen", "Vista general del inventario y la actividad reciente."],
  inventory: ["Inventario", "Catálogo de artículos y existencias actuales."],
  movements: ["Movimientos", "Historial de ingresos, egresos, préstamos y devoluciones."],
  reports: ["Reportes", "Consulta y exportación de los datos de stock."]
};
