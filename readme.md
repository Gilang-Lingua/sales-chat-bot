# Dollar Exchanges Rate
 
Dollar Exchanges Rate adalah chatbot nilai tukar USD dengan frontend React/Vite dan backend FastAPI. Backend memakai Neon PostgreSQL untuk data kurs dan Gemini untuk menerjemahkan pertanyaan menjadi SQL serta merangkum hasilnya.

## Tentang database nilai tukar

Database menyimpan data historis nilai tukar USD terhadap 38 mata uang, dengan rentang tanggal **1 Januari 2004 sampai 30 Desember 2022**. Data sumber berada di `dataset.csv`, kemudian diubah dan dimasukkan ke Neon PostgreSQL sebagai tabel `exchange_rates`.

Setiap baris tabel mewakili satu tanggal dan satu mata uang tujuan:

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `SERIAL` | ID unik untuk setiap baris |
| `rate_date` | `DATE` | Tanggal kurs; data berada dalam rentang 2004-01-01–2022-12-30 |
| `base_currency` | `VARCHAR(10)` | Mata uang dasar, bernilai `USD` |
| `target_currency` | `VARCHAR(10)` | Kode mata uang tujuan, misalnya `IDR`, `EUR`, atau `JPY` |
| `rate` | `NUMERIC(20, 6)` | Banyaknya mata uang tujuan untuk **1 USD** |

Contoh: jika `target_currency` bernilai `IDR` dan `rate` bernilai `15000`, artinya 1 USD setara dengan 15.000 IDR pada tanggal tersebut. Tidak semua tanggal harus memiliki nilai untuk setiap mata uang; nilai kosong pada CSV dilewati saat impor.

Mata uang yang tersedia: `CNY`, `OMR`, `IRR`, `THB`, `SYP`, `EUR`, `MYR`, `YER`, `VND`, `ILS`, `JPY`, `LKR`, `IQD`, `PKR`, `KWD`, `KHR`, `UZS`, `SGD`, `INR`, `BDT`, `PHP`, `JOD`, `LAK`, `IDR`, `KRW`, `KZT`, `AED`, `BHD`, `LBP`, `TRY`, `TMT`, `SAR`, `MVR`, `QAR`, `MMK`, `NPR`, `BND`, dan `AFN`.

Kombinasi tanggal, mata uang dasar, dan mata uang tujuan harus unik. Backend juga membuat indeks berdasarkan tanggal dan mata uang agar pencarian rentang waktu lebih efisien.

Jika tabel belum ada atau ingin mengimpor dataset ke database Neon, setelah mengisi `backend/.env`, jalankan dari direktori `backend`:

```bash
python import_csv.py
```

Skrip membuat tabel dan indeks bila belum tersedia, mengubah CSV dari format lebar menjadi satu baris per tanggal/mata uang, lalu memasukkan baris yang valid. Baris duplikat tidak dimasukkan kembali.

## Persyaratan

- Python 3.10+
- Node.js 18+
- Database Neon PostgreSQL yang memiliki tabel `exchange_rates`
- Gemini API key

## Konfigurasi backend

Buat file `backend/.env` dan isi dengan kredensial milikmu:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-2.5-flash
```

Jaga file ini tetap privat dan jangan commit kredensial ke repository.

## Menjalankan secara lokal

Buka dua terminal dari direktori proyek.

### Terminal 1: backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Periksa koneksi API dan database:

```bash
curl http://localhost:8000/api/health
```

Dokumentasi API tersedia di <http://localhost:8000/docs>.

### Terminal 2: frontend

```bash
cd frontend
npm install
npm run dev
```

Buka <http://localhost:5173>. Secara default, frontend menghubungi backend pada hostname yang sama di port `8000`. Isi `VITE_API_URL` di `frontend/.env` hanya jika backend berada di host lain. Restart Vite setelah mengubah nilai tersebut.

## Membuka dari perangkat lain di jaringan yang sama

Jalankan backend agar menerima koneksi dari jaringan lokal:

```bash
cd backend
source .venv/bin/activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Vite sudah dikonfigurasi untuk mendengarkan semua interface jaringan. Jalankan frontend:

```bash
cd frontend
npm run dev
```

Cari alamat IP lokal komputer, lalu buka `http://<IP-KOMPUTER>:5173` dari perangkat lain. Pastikan kedua perangkat berada di jaringan yang sama dan firewall mengizinkan port `5173` serta `8000`. Frontend memakai hostname pada alamat halaman untuk menghubungi backend. CORS backend mengizinkan localhost dan alamat IPv4 privat pada port `5173`.

## Build frontend untuk produksi

```bash
cd frontend
npm run build
```

Hasil build statis tersedia di `frontend/dist`.