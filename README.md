# Gestión Operativa

Aplicación para el control de stock, activos propios y bienes de clientes,
con trazabilidad de movimientos y ubicaciones.

## Control de stock

El MVP disponible en `frontend/` permite:

- Administrar artículos con código, descripción, categoría, unidad, saldo
  inicial y observaciones.
- Consultar existencias por ubicación y registrar ingresos, egresos,
  transferencias, préstamos y devoluciones.
- Buscar y filtrar artículos, consultar el historial y exportar inventario
  o movimientos a CSV.

Los datos se guardan en el almacenamiento local del navegador. Esta versión
no sincroniza información entre dispositivos ni tiene usuarios autenticados.

### Ejecutar localmente

Con Python instalado, desde la carpeta `frontend/` ejecutar:

```powershell
python -m http.server 8000
```

Luego abrir `http://localhost:8000`. Los datos permanecen en ese navegador.

La app usa las categorías definidas en `docs/modelo_negocio.md` y los módulos
descritos en `docs/modulos.md`. El archivo de stock se usó como referencia de
campos; sus datos no se cargan automáticamente.