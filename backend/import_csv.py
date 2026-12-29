"""Import the e-commerce CSV datasets into Neon PostgreSQL."""

from __future__ import annotations

import os
import sys
from decimal import Decimal
from pathlib import Path

import pandas as pd
import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import execute_values

BASE_DIR = Path(__file__).resolve().parent
DATASETS_DIR = BASE_DIR.parent / "datasets"
BATCH_SIZE = 1000

TABLES = {
    "pelanggan": {
        "filename": "pelanggan.csv",
        "columns": [
            "pelanggan_id",
            "nama",
            "email",
            "alamat",
            "kota",
            "provinsi",
            "no_hp",
        ],
        "integer_columns": ["pelanggan_id"],
        "decimal_columns": [],
    },
    "produk": {
        "filename": "produk.csv",
        "columns": ["produk_id", "nama_produk", "kategori", "harga", "stok"],
        "integer_columns": ["produk_id", "stok"],
        "decimal_columns": ["harga"],
    },
    "orders": {
        "filename": "orders.csv",
        "columns": ["order_id", "pelanggan_id", "tanggal", "total", "status"],
        "integer_columns": ["order_id", "pelanggan_id"],
        "decimal_columns": ["total"],
    },
    "detil_order": {
        "filename": "detil_order.csv",
        "columns": ["detil_id", "order_id", "produk_id", "jumlah", "subtotal"],
        "integer_columns": ["detil_id", "order_id", "produk_id", "jumlah"],
        "decimal_columns": ["subtotal"],
    },
}

CREATE_TABLE_SQL = (
    """
    CREATE TABLE IF NOT EXISTS pelanggan (
        pelanggan_id INTEGER PRIMARY KEY,
        nama TEXT NOT NULL,
        email TEXT NOT NULL,
        alamat TEXT NOT NULL,
        kota TEXT NOT NULL,
        provinsi TEXT NOT NULL,
        no_hp TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS produk (
        produk_id INTEGER PRIMARY KEY,
        nama_produk TEXT NOT NULL,
        kategori TEXT NOT NULL,
        harga NUMERIC(14, 2) NOT NULL,
        stok INTEGER NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS orders (
        order_id INTEGER PRIMARY KEY,
        pelanggan_id INTEGER NOT NULL REFERENCES pelanggan (pelanggan_id),
        tanggal DATE NOT NULL,
        total NUMERIC(14, 2) NOT NULL,
        status TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS detil_order (
        detil_id INTEGER PRIMARY KEY,
        order_id INTEGER NOT NULL REFERENCES orders (order_id),
        produk_id INTEGER NOT NULL REFERENCES produk (produk_id),
        jumlah INTEGER NOT NULL,
        subtotal NUMERIC(14, 2) NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_orders_tanggal ON orders (tanggal)",
    "CREATE INDEX IF NOT EXISTS idx_orders_pelanggan_id ON orders (pelanggan_id)",
    "CREATE INDEX IF NOT EXISTS idx_detil_order_order_id ON detil_order (order_id)",
    "CREATE INDEX IF NOT EXISTS idx_detil_order_produk_id ON detil_order (produk_id)",
)


def get_csv_path(filename: str) -> Path:
    """Prefer CSVs beside this script, with the repository dataset folder as fallback."""
    for directory in (BASE_DIR, DATASETS_DIR):
        path = directory / filename
        if path.is_file():
            return path
    raise FileNotFoundError(
        f"Dataset {filename} tidak ditemukan di {BASE_DIR} maupun {DATASETS_DIR}."
    )


def load_dataset(table_name: str) -> list[tuple[object, ...]]:
    """Read and validate one CSV, converting values to PostgreSQL-friendly types."""
    config = TABLES[table_name]
    csv_path = get_csv_path(config["filename"])
    dtype = {"no_hp": str} if table_name == "pelanggan" else {}
    dtype.update({column: str for column in config["decimal_columns"]})
    frame = pd.read_csv(csv_path, dtype=dtype)

    missing_columns = set(config["columns"]) - set(frame.columns)
    if missing_columns:
        raise ValueError(
            f"Kolom wajib tidak ditemukan pada {csv_path.name}: "
            f"{', '.join(sorted(missing_columns))}."
        )
    if frame.empty:
        raise ValueError(f"Dataset {csv_path.name} tidak berisi data.")
    if frame[config["columns"]].isna().any().any():
        raise ValueError(f"Dataset {csv_path.name} berisi nilai kosong.")

    frame = frame[config["columns"]].copy()
    for column in config["integer_columns"]:
        values = pd.to_numeric(frame[column], errors="raise")
        if (values % 1 != 0).any():
            raise ValueError(f"Kolom {column} pada {csv_path.name} harus berupa bilangan bulat.")
        frame[column] = values.astype("int64")
    for column in config["decimal_columns"]:
        frame[column] = frame[column].map(Decimal)
    if "tanggal" in frame:
        frame["tanggal"] = pd.to_datetime(
            frame["tanggal"], format="%Y-%m-%d", errors="raise"
        ).dt.date

    return [
        tuple(value.item() if hasattr(value, "item") else value for value in row)
        for row in frame.itertuples(index=False, name=None)
    ]


def get_database_url() -> str:
    """Load DATABASE_URL from backend/.env."""
    load_dotenv(BASE_DIR / ".env")
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url or "username:password@ep-example" in database_url:
        raise RuntimeError(
            "DATABASE_URL belum diisi atau masih menggunakan placeholder "
            "pada backend/.env."
        )
    return database_url


def import_datasets(database_url: str) -> dict[str, int]:
    """Create relational tables and insert CSV rows in foreign-key order."""
    rows_by_table = {table_name: load_dataset(table_name) for table_name in TABLES}
    inserted: dict[str, int] = {}

    with psycopg2.connect(database_url) as connection:
        with connection.cursor() as cursor:
            for statement in CREATE_TABLE_SQL:
                cursor.execute(statement)

            for table_name, config in TABLES.items():
                columns = ", ".join(config["columns"])
                insert_sql = (
                    f"INSERT INTO {table_name} ({columns}) VALUES %s "
                    "ON CONFLICT DO NOTHING"
                )
                records = rows_by_table[table_name]
                inserted_count = 0
                for start in range(0, len(records), BATCH_SIZE):
                    execute_values(
                        cursor,
                        insert_sql,
                        records[start : start + BATCH_SIZE],
                        page_size=BATCH_SIZE,
                    )
                    inserted_count += cursor.rowcount
                inserted[table_name] = inserted_count
        connection.commit()

    return inserted


def main() -> int:
    try:
        for table_name, config in TABLES.items():
            print(f"Membaca {get_csv_path(config['filename'])}...")
        imported = import_datasets(get_database_url())
        for table_name in TABLES:
            print(f"{table_name}: {imported[table_name]:,} baris berhasil dimasukkan.")
        return 0
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
