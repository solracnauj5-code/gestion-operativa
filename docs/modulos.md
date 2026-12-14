# Módulos V1

## Inventario

- Tintas
- Papel
- Máquinas

## Movimientos

- Ingreso
- Egreso
- Préstamo
- Devolución
- Transferencia (solo historial)
- Taller
- Vehículos
- Oficina

## Usuarios

- Administrador
- Operador
- Consulta

## Aplicación de stock (MVP)

- El catálogo registra código, descripción, tipo de stock, unidad, saldo inicial,
  saldo actual calculado y observaciones.
- Los únicos tipos de stock admitidos son TIN (Tintas), PAP (Papel) y MAQ
  (Máquinas).
- Los movimientos registran fecha, tipo, artículo, cantidad, comprobante
  y observaciones. Todo el stock pertenece al depósito único.
- El saldo actual se calcula desde el saldo inicial y los movimientos. Los
  egresos, préstamos y transferencias no pueden exceder el stock disponible.
- El inventario puede consultarse y exportarse por artículo.
- Esta primera versión guarda datos en SQLite local; todavía no hay
  sincronización multiusuario ni importación directa de la planilla Excel.