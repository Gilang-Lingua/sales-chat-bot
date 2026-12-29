# Chatbot Analisis Penjualan

Chatbot analitik berbahasa Indonesia untuk data penjualan e-commerce. Aplikasi ini menggunakan React/Vite di frontend dan FastAPI di backend dengan Neon PostgreSQL. Respons dapat berasal dari:

- SQL read-only terhadap tabel penjualan.
- Dokumen PDF, TXT, atau DOCX yang disimpan sebagai knowledge base.
- Pencarian web DuckDuckGo yang dirangkum oleh Gemini.

## Fitur

- Analisis penjualan, produk, pelanggan, dan pesanan.
- SQL generation dengan validasi agar query tidak mengubah database.
- Upload, daftar, dan hapus dokumen knowledge base.
- Embedding dokumen menggunakan Gemini dan pgvector.
- Pemilihan mode otomatis, SQL, knowledge, atau web.
- Visualisasi data dan respons dalam bahasa Indonesia.
- Frontend dapat diakses dari perangkat lain pada jaringan lokal.

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Backend | FastAPI, Python, psycopg2 |
| Database | Neon PostgreSQL, pgvector |
| AI | Google Gemini |
| Knowledge base | PDF/DOCX/TXT parser |
| Web search | DuckDuckGo |
| Frontend | React 19, Vite 6, Tailwind CSS, Recharts |

## Persyaratan

- Python 3.10 atau lebih baru
- Node.js 18 atau lebih baru
- Database Neon PostgreSQL
- Gemini API key

## Struktur proyek

```text
backend/
  main.py          API FastAPI dan AI agent
  import_csv.py    Import CSV ke PostgreSQL
  requirements.txt Dependensi Python
  .env             Kredensial lokal (jangan di-commit)
datasets/
  pelanggan.csv
  produk.csv
  orders.csv
  detil_order.csv
frontend/
  src/
  package.json
  vite.config.js
```

## Konfigurasi environment

Salin atau buat `backend/.env`, lalu isi:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-2.5-flash
```

`GEMINI_MODEL` bersifat opsional. Jika tidak diisi, backend menggunakan `gemini-2.5-flash`.

Untuk frontend yang berbeda host dari backend, buat `frontend/.env`:

```env
VITE_API_URL=http://IP-BACKEND:8000
```

Jika tidak diisi, frontend memakai hostname halaman saat ini dan port `8000`.

Jangan meng-commit `.env` atau kredensial apa pun. File `.env.example` aman dijadikan template.

## Menyiapkan dataset

Script pencarian dataset terlebih dahulu memeriksa `backend/`, lalu menggunakan `datasets/` sebagai fallback.

- `pelanggan.csv`: profil pelanggan, kontak, kota, dan provinsi.
- `produk.csv`: nama, kategori, harga, dan stok.
- `orders.csv`: tanggal, pelanggan, total, dan status pesanan.
- `detil_order.csv`: detail produk, jumlah, dan subtotal.

Nomor telepon diimpor sebagai teks agar nol di depannya tetap terjaga. Script membuat tabel, foreign key, dan indeks, kemudian memakai `ON CONFLICT DO NOTHING` agar impor ulang tidak menggandakan data.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python import_csv.py
```

## Menjalankan lokal

Backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Frontend, buka terminal baru:

```bash
cd frontend
npm install
npm run dev
```

Buka <http://localhost:5173>. Dokumentasi API tersedia di <http://localhost:8000/docs> dan health check di <http://localhost:8000/api/health>.

## Knowledge base

Endpoint knowledge base mengaktifkan ekstensi `vector` dan membuat tabel `knowledge_chunks` saat pertama digunakan. Jika role Neon tidak memiliki izin membuat ekstensi, jalankan sekali di Neon SQL Editor:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Dokumen dapat diunggah melalui tombol **Tambah dokumen** atau drop area pada chat. Format yang didukung adalah PDF, TXT, dan DOCX dengan batas ukuran 10 MB.

## Contoh API

```bash
# SQL
curl -X POST http://127.0.0.1:8000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"query":"Sebutkan 5 produk paling laris","mode":"sql"}'

# Knowledge base
curl -X POST http://127.0.0.1:8000/api/knowledge/upload \
  -F 'file=@laporan.pdf'
curl -X POST http://127.0.0.1:8000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"query":"Apa poin utama laporan yang saya unggah?","mode":"knowledge"}'

# Web search
curl -X POST http://127.0.0.1:8000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"query":"Apa tren e-commerce Indonesia terbaru?","mode":"web"}'
```

Respons chat berisi `answer`, `sql`, `data`, `source_type`, dan `sources`. Untuk mode non-SQL, `sql` dan `data` dapat bernilai kosong atau `null`.

## Akses melalui jaringan lokal

Jalankan backend agar menerima koneksi dari jaringan:

```bash
cd backend
source .venv/bin/activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Jalankan frontend dan buka `http://<IP-KOMPUTER>:5173` dari perangkat lain:

```bash
cd frontend
npm run dev
```

Pastikan firewall mengizinkan port `5173` dan `8000`, serta kedua perangkat berada pada jaringan yang sama.

## Verifikasi database

```sql
SELECT 'pelanggan' AS tabel, COUNT(*) FROM pelanggan
UNION ALL SELECT 'produk', COUNT(*) FROM produk
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'detil_order', COUNT(*) FROM detil_order;
```

## Build frontend produksi

```bash
cd frontend
npm run build
npm run preview
```

Hasil build statis tersedia di `frontend/dist/`.
