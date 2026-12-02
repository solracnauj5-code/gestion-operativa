# Módulos V1

## Inventario

- Activos propios
- Mercadería propia
- Activos de clientes
- Mercadería de clientes

## Movimientos

- Ingreso
- Egreso
- Transferencia
- Préstamo
- Devolución

## Ubicaciones

- Depósitos
- Taller
- Vehículos
- Oficina

## Usuarios

- Administrador
- Operador
- Consulta

## Aplicación de stock (MVP)

- El catálogo registra código, descripción, categoría, unidad, saldo inicial,
  saldo actual calculado y observaciones.
- Las categorías son ACT (activos propios), STO (mercadería propia), CLI
  (activos de clientes) y MCL (mercadería de clientes).
- Los movimientos registran fecha, tipo, artículo, cantidad, comprobante,
  ubicación de origen/destino y observaciones.
- El saldo actual se calcula desde el saldo inicial y los movimientos. Los
  egresos, préstamos y transferencias no pueden exceder el stock disponible.
- El inventario puede consultarse y exportarse por artículo y ubicación.
- Esta primera versión guarda datos en el navegador; todavía no hay
  sincronización multiusuario ni importación directa de la planilla Excel.