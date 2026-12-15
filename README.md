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

### Desplegar en Vercel

La aplicación se puede desplegar como una función Flask de Vercel. El frontend
se sirve desde `frontend/` y la API continúa usando `/api/state`.

1. Creá una base PostgreSQL externa, por ejemplo con Neon.
2. Configurá `DATABASE_URL` en las variables de entorno de Vercel.
3. Instalá la CLI de Vercel y desplegá desde la raíz:

```powershell
npx vercel
```

Para migrar los datos locales actuales:

```powershell
$env:DATABASE_URL = "postgresql://usuario:contraseña@host/base"
python scripts/migrate_sqlite_to_postgres.py
```

El archivo `database/gestion_operativa.db` no se sube a Git. En Vercel,
`DATABASE_URL` debe apuntar a PostgreSQL; SQLite solo se usa para ejecución
local.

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