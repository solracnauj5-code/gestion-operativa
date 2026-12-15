"""Migra el estado actual de SQLite a la base PostgreSQL de Vercel."""

from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path

from backend.server import (
    DATABASE_PATH,
    initialize_database,
    normalize_state,
    save_state,
)


def main() -> None:
    database_url = (
        os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or os.environ.get("POSTGRES_PRISMA_URL")
    )
    if not database_url:
        raise SystemExit("Configurá DATABASE_URL antes de ejecutar la migración.")

    sqlite_path = Path(DATABASE_PATH)
    if not sqlite_path.exists():
        raise SystemExit(f"No existe la base SQLite: {sqlite_path}")

    with sqlite3.connect(sqlite_path) as connection:
        row = connection.execute(
            "SELECT data FROM app_state WHERE id = 1"
        ).fetchone()
    if row is None:
        raise SystemExit("No se encontró el estado en la base SQLite.")

    state = normalize_state(json.loads(row[0]))
    initialize_database()
    save_state(state)
    print("Estado migrado correctamente a PostgreSQL.")


if __name__ == "__main__":
    main()
