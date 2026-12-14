# Gestión Operativa

Aplicación para el control de stock, activos propios y bienes de clientes,
con trazabilidad de movimientos.

## Control de stock

El MVP disponible en `frontend/` permite:

- Administrar artículos con código, descripción, tipo de stock, unidad, saldo
  inicial y observaciones.
- Consultar existencias actuales y registrar ingresos, egresos, préstamos
  y devoluciones.
- Buscar y filtrar artículos, consultar el historial y exportar inventario
  o movimientos a CSV.
- Filtrar inventario y reportes por Tintas, Papel o Máquinas. Los CSV
  descargados respetan el filtro seleccionado en Reportes.
- Registrar número de lote opcionalmente en artículos de tinta que lo
  requieran; ingresos y salidas controlan el stock por lote.

Todo el stock se administra en un único depósito. Las transferencias antiguas
se conservan en el historial, pero ya no se pueden registrar.

Los datos se guardan en una base SQLite local. Esta versión no sincroniza
información entre dispositivos ni tiene usuarios autenticados.

### Ejecutar localmente

Con Python instalado, desde la raíz del proyecto ejecutar:

```powershell
python backend/server.py
```

Luego abrir `http://127.0.0.1:8765`. Los datos permanecen en
`database/gestion_operativa.db`.

La app usa los tipos de stock definidos en `docs/modelo_negocio.md` y los módulos
descritos en `docs/modulos.md`. El archivo de stock se usó como referencia de
campos; sus datos no se cargan automáticamente.