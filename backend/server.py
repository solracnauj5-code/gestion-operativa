"""Servidor de Gestion Operativa con persistencia SQLite o PostgreSQL."""

from __future__ import annotations

import argparse
import copy
import json
import os
import sqlite3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import psycopg
from flask import Flask, jsonify, request, send_from_directory


ROOT = Path(__file__).resolve().parents[1]
FRONTEND_DIR = ROOT / "frontend"
DATABASE_DIR = ROOT / "database"
DATABASE_PATH = DATABASE_DIR / "gestion_operativa.db"
STOCK_TYPES = {"TIN", "PAP", "MAQ"}


def database_url() -> str:
    return (
        os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or os.environ.get("POSTGRES_PRISMA_URL")
        or ""
    )


def valid_paper(value: object) -> bool:
    if value is None:
        return True
    if not isinstance(value, dict):
        return False
    return all(
        field_value is None
        or (
            isinstance(field_value, (int, float))
            and not isinstance(field_value, bool)
            and field_value >= 0
        )
        for field_value in (
            value.get("gramaje"),
            value.get("metros"),
            value.get("ancho"),
        )
    )


def initial_state() -> dict:
    return {
        "products": [],
        "openingBalances": [],
        "movements": [],
    }


def valid_state(value: object) -> bool:
    products = value.get("products", []) if isinstance(value, dict) else []
    products_by_id = {
        product.get("id"): product
        for product in products
        if isinstance(product, dict)
    }
    return (
        isinstance(value, dict)
        and isinstance(value.get("products"), list)
        and isinstance(value.get("openingBalances"), list)
        and isinstance(value.get("movements"), list)
        and all(
            isinstance(product, dict)
            and product.get("category") in STOCK_TYPES
            and (
                product.get("category") != "PAP"
                or valid_paper(product.get("paper"))
            )
            for product in value.get("products", [])
        )
        and all(
            isinstance(product, dict)
            and (
                "requiresLot" not in product
                or isinstance(product.get("requiresLot"), bool)
            )
            and (
                "color" not in product
                or isinstance(product.get("color"), str)
            )
            for product in products
        )
        and all(
            not products_by_id.get(balance.get("productId"), {}).get("requiresLot")
            or (
                isinstance(balance.get("lot"), str)
                and bool(balance.get("lot").strip())
            )
            for balance in value.get("openingBalances", [])
            if isinstance(balance, dict)
        )
        and all(
            not products_by_id.get(movement.get("productId"), {}).get("requiresLot")
            or (
                isinstance(movement.get("lot"), str)
                and bool(movement.get("lot").strip())
            )
            for movement in value.get("movements", [])
            if isinstance(movement, dict)
        )
    )


def normalize_state(value: dict) -> dict:
    if not valid_state(value):
        raise ValueError("El estado no tiene el formato esperado.")

    balances = {}
    for balance in value["openingBalances"]:
        key = (balance["productId"], balance.get("lot", ""))
        current = balances.get(key, {
            "productId": balance["productId"],
            "quantity": 0,
        })
        current["quantity"] += balance["quantity"]
        if balance.get("lot"):
            current["lot"] = balance["lot"]
        balances[key] = current

    movements = []
    for movement in value["movements"]:
        normalized_movement = copy.deepcopy(movement)
        normalized_movement.pop("sourceLocationId", None)
        normalized_movement.pop("destinationLocationId", None)
        normalized_movement.pop("locationId", None)
        movements.append(normalized_movement)

    return {
        "products": copy.deepcopy(value["products"]),
        "openingBalances": list(balances.values()),
        "movements": movements,
    }


def initialize_database() -> None:
    if database_url():
        initialize_postgres_database()
        return

    DATABASE_DIR.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DATABASE_PATH) as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS app_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                data TEXT NOT NULL
            )
            """
        )
        existing = connection.execute(
            "SELECT data FROM app_state WHERE id = 1"
        ).fetchone()
        if existing is None:
            connection.execute(
                "INSERT INTO app_state (id, data) VALUES (1, ?)",
                (json.dumps(initial_state(), ensure_ascii=False),),
            )


def initialize_postgres_database() -> None:
    with psycopg.connect(database_url()) as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS app_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                data JSONB NOT NULL
            )
            """
        )
        existing = connection.execute(
            "SELECT data FROM app_state WHERE id = 1"
        ).fetchone()
        if existing is None:
            connection.execute(
                """
                INSERT INTO app_state (id, data)
                VALUES (1, %s::jsonb)
                ON CONFLICT (id) DO NOTHING
                """,
                (json.dumps(initial_state(), ensure_ascii=False),),
            )


def load_state() -> dict:
    if database_url():
        return load_postgres_state()

    with sqlite3.connect(DATABASE_PATH) as connection:
        row = connection.execute(
            "SELECT data FROM app_state WHERE id = 1"
        ).fetchone()
    if row is None:
        raise RuntimeError("No se encontró el estado persistido.")
    value = json.loads(row[0])
    if not valid_state(value):
        raise RuntimeError("El estado persistido no tiene el formato esperado.")
    normalized = normalize_state(value)
    if normalized != value:
        save_state(normalized)
    return normalized


def load_postgres_state() -> dict:
    with psycopg.connect(database_url()) as connection:
        row = connection.execute(
            "SELECT data FROM app_state WHERE id = 1"
        ).fetchone()
    if row is None:
        raise RuntimeError("No se encontró el estado persistido.")
    value = row[0] if isinstance(row[0], dict) else json.loads(row[0])
    if not valid_state(value):
        raise RuntimeError("El estado persistido no tiene el formato esperado.")
    normalized = normalize_state(value)
    if normalized != value:
        save_state(normalized)
    return normalized


def save_state(value: dict) -> None:
    normalized = normalize_state(value)
    if database_url():
        with psycopg.connect(database_url()) as connection:
            connection.execute(
                "UPDATE app_state SET data = %s::jsonb WHERE id = 1",
                (json.dumps(normalized, ensure_ascii=False, separators=(",", ":")),),
            )
        return

    with sqlite3.connect(DATABASE_PATH) as connection:
        connection.execute(
            "UPDATE app_state SET data = ? WHERE id = 1",
            (json.dumps(normalized, ensure_ascii=False, separators=(",", ":")),),
        )


class GestionOperativaHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND_DIR), **kwargs)

    def do_GET(self) -> None:
        if urlsplit(self.path).path == "/api/state":
            try:
                self.send_json(200, load_state())
            except (json.JSONDecodeError, RuntimeError, sqlite3.Error, psycopg.Error) as error:
                self.send_json(500, {"error": str(error)})
            return
        super().do_GET()

    def do_PUT(self) -> None:
        if urlsplit(self.path).path != "/api/state":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            value = json.loads(self.rfile.read(length))
            save_state(value)
            self.send_json(200, load_state())
        except (ValueError, json.JSONDecodeError, RuntimeError, sqlite3.Error, psycopg.Error) as error:
            self.send_json(400, {"error": str(error)})

    def send_json(self, status: int, value: object) -> None:
        payload = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


app = Flask(__name__)


@app.before_request
def ensure_database() -> None:
    if request.path == "/api/state":
        initialize_database()


@app.get("/api/state")
def get_api_state():
    try:
        return jsonify(load_state())
    except (json.JSONDecodeError, RuntimeError, ValueError, sqlite3.Error, psycopg.Error) as error:
        return jsonify({"error": str(error)}), 500


@app.put("/api/state")
def put_api_state():
    try:
        value = request.get_json(silent=True)
        if value is None:
            raise ValueError("El cuerpo de la solicitud debe ser JSON.")
        save_state(value)
        return jsonify(load_state())
    except (json.JSONDecodeError, RuntimeError, ValueError, sqlite3.Error, psycopg.Error) as error:
        return jsonify({"error": str(error)}), 400


@app.get("/")
def frontend_index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.get("/<path:path>")
def frontend_file(path: str):
    return send_from_directory(FRONTEND_DIR, path)


def main() -> None:
    parser = argparse.ArgumentParser(description="Servidor local de Gestion Operativa")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    arguments = parser.parse_args()

    initialize_database()
    server = ThreadingHTTPServer((arguments.host, arguments.port), GestionOperativaHandler)
    print(f"Gestion Operativa: http://{arguments.host}:{arguments.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
