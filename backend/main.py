"""FastAPI backend for Dollar Exchange Rates Text-to-SQL chatbot."""

from __future__ import annotations

import datetime as dt
import json
import os
import re
from decimal import Decimal
from pathlib import Path
from typing import Any

import psycopg2
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from psycopg2.extras import RealDictCursor
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
DEFAULT_ROW_LIMIT = 100
SUMMARY_PREVIEW_ROWS = 50

AVAILABLE_CURRENCIES = (
    "CNY, OMR, IRR, THB, SYP, EUR, MYR, YER, VND, ILS, JPY, LKR, IQD, PKR, "
    "KWD, KHR, UZS, SGD, INR, BDT, PHP, JOD, LAK, IDR, KRW, KZT, AED, BHD, "
    "LBP, TRY, TMT, SAR, MVR, QAR, MMK, NPR, BND, AFN"
)

SCHEMA_CONTEXT = f"""
Tabel PostgreSQL: exchange_rates
Kolom:
- id (SERIAL PRIMARY KEY)
- rate_date (DATE, rentang data: 2004-01-01 s.d. 2022-12-30)
- base_currency (VARCHAR(10), selalu bernilai 'USD')
- target_currency (VARCHAR(10), kode mata uang 3 huruf uppercase tanpa '=X')
- rate (NUMERIC(20, 6), nilai tukar 1 USD terhadap target_currency)

Daftar kode target_currency yang tersedia:
{AVAILABLE_CURRENCIES}
""".strip()

FORBIDDEN_SQL_KEYWORDS = re.compile(
    r"\b(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|"
    r"EXEC|EXECUTE|COPY|PG_SLEEP|INTO|REPLACE|MERGE|CALL|DO)\b",
    re.IGNORECASE,
)
AGGREGATION_PATTERN = re.compile(
    r"\b(COUNT|SUM|AVG|MIN|MAX|GROUP\s+BY)\b", re.IGNORECASE
)
LIMIT_PATTERN = re.compile(r"\bLIMIT\s+\d+\b", re.IGNORECASE)

app = FastAPI(
    title="Dollar Exchange Rates Chatbot API",
    description="Backend FastAPI + Text-to-SQL (Neon PostgreSQL & Gemini API)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_origin_regex=(
        r"^https?://(?:"
        r"10(?:\.\d{1,3}){3}|"
        r"192\.168(?:\.\d{1,3}){2}|"
        r"172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}"
        r")(?::5173)$"
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, description="Pertanyaan pengguna dalam bahasa natural.")


class ChatResponse(BaseModel):
    answer: str
    sql: str
    data: list[dict[str, Any]]


def get_database_url() -> str:
    """Return configured DATABASE_URL or raise HTTP 503."""
    load_dotenv(BASE_DIR / ".env", override=False)
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url or "username:password@ep-example" in database_url:
        raise HTTPException(
            status_code=503,
            detail="DATABASE_URL belum dikonfigurasi pada file backend/.env.",
        )
    return database_url


def get_gemini_client() -> tuple[genai.Client, str]:
    """Return configured Gemini client and model name or raise HTTP 503."""
    load_dotenv(BASE_DIR / ".env", override=False)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY belum dikonfigurasi pada file backend/.env.",
        )
    model = os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    return genai.Client(api_key=api_key), model


def strip_code_fences(text: str) -> str:
    """Remove optional markdown SQL code fences from model output."""
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:sql|postgresql)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def validate_and_prepare_sql(raw_sql: str) -> str:
    """Validate that SQL is a single read-only SELECT statement and enforce LIMIT."""
    sql = strip_code_fences(raw_sql)
    if sql.endswith(";"):
        sql = sql[:-1].strip()

    if not sql:
        raise ValueError("Gemini tidak menghasilkan query SQL.")
    if ";" in sql:
        raise ValueError("Query ditolak: multiple statements (';') tidak diizinkan.")
    if "--" in sql or "/*" in sql or "*/" in sql:
        raise ValueError("Query ditolak: komentar SQL tidak diizinkan.")
    if not re.match(r"^\s*SELECT\b", sql, re.IGNORECASE):
        raise ValueError("Query ditolak: hanya query SELECT yang diizinkan.")

    # Strip single-quoted string literals before checking forbidden keywords.
    sql_without_literals = re.sub(r"'(?:''|[^'])*'", "''", sql)
    match = FORBIDDEN_SQL_KEYWORDS.search(sql_without_literals)
    if match:
        raise ValueError(f"Query ditolak: kata kunci '{match.group(1).upper()}' tidak diizinkan.")

    if not LIMIT_PATTERN.search(sql) and not AGGREGATION_PATTERN.search(sql):
        sql = f"{sql} LIMIT {DEFAULT_ROW_LIMIT}"

    return sql


def generate_sql_from_question(client: genai.Client, model: str, question: str) -> str:
    """Ask Gemini to translate a natural-language question into a PostgreSQL SELECT query."""
    system_instruction = (
        "Anda adalah asisten Text-to-SQL ahli PostgreSQL. "
        "Tugas Anda adalah mengubah pertanyaan pengguna menjadi SATU query PostgreSQL SELECT yang valid.\n"
        "Aturan ketat:\n"
        "1. Gunakan HANYA tabel dan kolom dari skema berikut.\n"
        "2. Kembalikan HANYA raw SQL query tanpa penjelasan, tanpa markdown, tanpa titik koma di akhir.\n"
        "3. Hanya boleh menggunakan SELECT. Dilarang keras INSERT, UPDATE, DELETE, DROP, ALTER, TRUNCATE.\n"
        "4. Untuk kode mata uang, gunakan huruf kapital tanpa akhiran '=X' (misal: 'IDR', 'EUR', 'JPY').\n"
        "5. Jika pertanyaan di luar cakupan data kurs USD (2004-2022), tetap buat query SELECT sederhana "
        "atau gunakan filter yang sesuai agar aman.\n\n"
        f"{SCHEMA_CONTEXT}"
    )

    response = client.models.generate_content(
        model=model,
        contents=f"Pertanyaan pengguna: {question}",
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=0.0,
        ),
    )
    return (response.text or "").strip()


def serialize_value(value: Any) -> Any:
    """Convert PostgreSQL types (Decimal, date, datetime) to JSON-serializable types."""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (dt.date, dt.datetime)):
        return value.isoformat()
    return value


def execute_readonly_query(database_url: str, sql: str) -> list[dict[str, Any]]:
    """Execute a validated SELECT query in read-only mode."""
    conn = psycopg2.connect(database_url)
    try:
        conn.set_session(readonly=True, autocommit=False)
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(sql)
            rows = cur.fetchall()
        return [{key: serialize_value(val) for key, val in row.items()} for row in rows]
    finally:
        conn.close()


def summarize_results(
    client: genai.Client,
    model: str,
    question: str,
    sql: str,
    rows: list[dict[str, Any]],
) -> str:
    """Generate a friendly, informative Indonesian summary of the query results."""
    if not rows:
        return (
            "Maaf, tidak ditemukan data kurs yang cocok dengan pertanyaan Anda. "
            "Pastikan kode mata uang tersedia dan tanggal berada pada rentang 2004-01-01 hingga 2022-12-30."
        )

    preview = rows[:SUMMARY_PREVIEW_ROWS]
    prompt = (
        f"Pertanyaan pengguna: {question}\n"
        f"Query SQL yang dijalankan: {sql}\n"
        f"Jumlah total baris hasil: {len(rows)}\n"
        f"Data hasil (maksimal {SUMMARY_PREVIEW_ROWS} baris pertama):\n"
        f"{json.dumps(preview, ensure_ascii=False)}\n\n"
        "Jawab pertanyaan di atas dalam bahasa Indonesia yang natural, santai tapi tetap rapi, dan langsung ke inti.\n"
        "Aturan gaya bahasa:\n"
        "- Jangan pakai salam pembuka ('Halo!') atau penutup basa-basi ('Semoga membantu!', 'Jika ada pertanyaan lain...').\n"
        "- Hindari kalimat template seperti 'Berdasarkan data yang tersedia'. Langsung sebutkan hasilnya dengan jelas.\n"
        "- Gunakan **bold** hanya pada angka/poin penting agar mudah dibaca sekilas.\n"
        "- Jika datanya berupa tren/banyak baris, sebutkan ringkasan singkat (misal nilai terendah, tertinggi, atau arah pergerakannya) karena grafik/tabelnya sudah tampil di bawah jawaban.\n"
        "- Jangan mengarang angka di luar data hasil."
    )

    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(temperature=0.4),
    )
    return (response.text or "").strip() or "Berikut hasil data kurs yang ditemukan."


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Check Neon PostgreSQL connectivity."""
    database_url = get_database_url()
    try:
        with psycopg2.connect(database_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1;")
                cur.fetchone()
        return {"status": "ok", "database": "connected"}
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Koneksi ke database Neon PostgreSQL gagal: {exc}",
        ) from exc


@app.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    """Translate natural-language question to SQL, execute read-only, and summarize."""
    question = request.query.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Field 'query' tidak boleh kosong.")

    database_url = get_database_url()
    client, model = get_gemini_client()

    try:
        raw_sql = generate_sql_from_question(client, model, question)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal menghasilkan query SQL dari Gemini API: {exc}",
        ) from exc

    try:
        safe_sql = validate_and_prepare_sql(raw_sql)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        data = execute_readonly_query(database_url, safe_sql)
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Eksekusi query SQL gagal: {exc}",
        ) from exc

    try:
        answer = summarize_results(client, model, question, safe_sql, data)
    except Exception:
        # Fallback jika summarization gagal namun data berhasil diambil
        answer = f"Berhasil mengambil {len(data)} baris data dari database."

    return ChatResponse(answer=answer, sql=safe_sql, data=data)
