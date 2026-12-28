"""ETL script to melt dataset.csv (wide -> long) and bulk-insert into Neon PostgreSQL."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pandas as pd
import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import execute_values

BATCH_SIZE = 5000
BASE_DIR = Path(__file__).resolve().parent

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS exchange_rates (
    id SERIAL PRIMARY KEY,
    rate_date DATE NOT NULL,
    base_currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    target_currency VARCHAR(10) NOT NULL,
    rate NUMERIC(20, 6) NOT NULL,
    CONSTRAINT uq_exchange_rate UNIQUE (rate_date, base_currency, target_currency)
);
CREATE INDEX IF NOT EXISTS idx_exchange_date_curr
    ON exchange_rates (rate_date, target_currency);
"""

INSERT_SQL = """
INSERT INTO exchange_rates (rate_date, base_currency, target_currency, rate)
VALUES %s
ON CONFLICT (rate_date, base_currency, target_currency) DO NOTHING;
"""


def resolve_csv_path() -> Path:
    """Locate dataset.csv inside backend/ or fallback to the parent directory."""
    candidates = [BASE_DIR / "dataset.csv", BASE_DIR.parent / "dataset.csv"]
    for path in candidates:
        if path.is_file():
            return path
    raise FileNotFoundError(
        f"File dataset.csv tidak ditemukan. Pastikan file berada di {BASE_DIR / 'dataset.csv'}."
    )


def load_and_transform(csv_path: Path) -> pd.DataFrame:
    """Read wide-format CSV, melt to long format, strip '=X', and drop NaNs."""
    df = pd.read_csv(csv_path)
    if "Date" not in df.columns:
        raise ValueError("Kolom 'Date' tidak ditemukan pada dataset.csv.")

    melted = df.melt(
        id_vars=["Date"],
        var_name="target_currency",
        value_name="rate",
    )

    melted["target_currency"] = (
        melted["target_currency"].astype(str).str.replace("=X", "", regex=False).str.strip()
    )
    melted["rate"] = pd.to_numeric(melted["rate"], errors="coerce")
    melted["rate_date"] = pd.to_datetime(melted["Date"], format="%m/%d/%Y", errors="coerce").dt.date

    cleaned = melted.dropna(subset=["rate_date", "target_currency", "rate"]).copy()
    cleaned = cleaned[cleaned["target_currency"] != ""]
    cleaned["base_currency"] = "USD"

    return cleaned[["rate_date", "base_currency", "target_currency", "rate"]]


def get_database_url() -> str:
    """Load and validate DATABASE_URL from environment."""
    load_dotenv(BASE_DIR / ".env")
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url or "username:password@ep-example" in database_url:
        raise RuntimeError(
            "DATABASE_URL belum diisi atau masih menggunakan placeholder. "
            "Salin .env.example menjadi .env lalu isi connection string Neon PostgreSQL Anda."
        )
    return database_url


def bulk_insert(database_url: str, df: pd.DataFrame) -> int:
    """Create table/index if needed and insert records in batches of 5,000 rows."""
    records = list(df.itertuples(index=False, name=None))
    total = len(records)

    with psycopg2.connect(database_url) as conn:
        with conn.cursor() as cur:
            cur.execute(CREATE_TABLE_SQL)
            for start in range(0, total, BATCH_SIZE):
                batch = records[start : start + BATCH_SIZE]
                execute_values(cur, INSERT_SQL, batch, page_size=BATCH_SIZE)
                inserted_so_far = min(start + BATCH_SIZE, total)
                print(f"Memproses {inserted_so_far:,} / {total:,} baris...")
        conn.commit()

    return total


def main() -> int:
    try:
        csv_path = resolve_csv_path()
        print(f"Membaca dataset dari: {csv_path}")
        df = load_and_transform(csv_path)
        print(f"Total baris valid setelah melt & pembersihan: {len(df):,}")

        database_url = get_database_url()
        print("Menghubungkan ke Neon PostgreSQL dan melakukan bulk insert...")
        total = bulk_insert(database_url, df)
        print(f"Selesai! {total:,} baris telah diproses ke tabel exchange_rates.")
        return 0
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
