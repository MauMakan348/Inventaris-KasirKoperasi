# Kudakan Koperasi

POS dan inventaris Kudakan Koperasi untuk kebutuhan pakan, perlengkapan berkuda,
dan perawatan kuda. Backend memakai Laravel dan PostgreSQL.
Frontend memakai React dan Vite. Skrip verifikasi ada di `scripts/`.

Aset dekorasi padang rumput anggota berada di `frontend/src/assets/member-meadow/`.
Implementasi `MemberMeadow` hanya aktif pada role `MEMBER`; aset tersebut tidak
diubah, dikompres, atau diganti nama.

Adegan login 2.5D berada di `frontend/src/components/LoginScene.jsx`. Renderer
WebGL langsung memakai `frontend/src/assets/login-scene/island.jpeg`, dengan
referensi sumber di `markdown/reference/island-reference.jpeg`. Tanpa WebGL,
adegan memakai gambar yang sama sebagai cadangan statis.

## Dokumen konteks

- [REQUIREMENTS](markdown/REQUIREMENTS.md) — API dan skema data.
- [PRD](markdown/PRD.md) — aturan bisnis dan acceptance criteria.
- [ARCHITECTURE](markdown/ARCHITECTURE.md) — arsitektur dan alur transaksi.
- [RULES](markdown/RULES.md) — aturan implementasi, keamanan, dan tes.
- [TASKS](markdown/TASKS.md) — urutan pekerjaan dan Definition of Done.
- [DEMO](markdown/DEMO.md) — naskah presentasi.
- [CODE_REVIEW](markdown/CODE_REVIEW.md) — self-review berbasis kode.

## Prasyarat

- PHP 8.3+ dengan ekstensi `pdo_pgsql`.
- Composer 2+.
- Node.js 18+ dan npm.
- PostgreSQL 14+.

Port database dapat diubah melalui `DB_PORT`. Default standar PostgreSQL adalah
`5432`. File `.env.example` pada repository memakai `5433` karena cluster dev
lokal fase verifikasi berjalan di port tersebut.

## Instalasi

Buat dua database PostgreSQL, atau gunakan database yang sudah tersedia:

```bash
createdb -h 127.0.0.1 -p 5432 smart_koperasi
createdb -h 127.0.0.1 -p 5432 smart_koperasi_test
```

Siapkan backend:

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

Atur nilai berikut di `backend/.env`:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=smart_koperasi
DB_USERNAME=smart_koperasi
DB_PASSWORD=
SEED_DEFAULT_PASSWORD=<minimal-8-karakter>
FRONTEND_URL=http://localhost:5173
BUSINESS_TIMEZONE=Asia/Makassar
```

`SEED_DEFAULT_PASSWORD` wajib berisi minimal delapan karakter. Jangan commit
`.env` atau nilai kata sandi. Isi nilai ini sebelum menjalankan seeder; seeder
tidak dapat berjalan jika nilainya kosong.

Migrasikan dan buat akun demo:

```bash
php artisan migrate:fresh --seed
```

Seeder default hanya membuat 5 akun. Untuk memuat contoh barang bertema kuda,
jalankan seeder opsional setelahnya:

```bash
php artisan db:seed --class=HorseItemSeeder
```

Siapkan frontend pada terminal lain:

```bash
cd frontend
npm install
cp .env.example .env
```

Pastikan `frontend/.env` berisi URL API yang benar:

```dotenv
VITE_API_BASE_URL=http://localhost:8000/api
```

## Menjalankan aplikasi

Backend mode biasa:

```bash
cd backend
php artisan serve --port=8000
```

Backend untuk uji konkurensi:

```bash
cd backend
PHP_CLI_SERVER_WORKERS=8 php artisan serve --no-reload --port=8000
```

Laravel 13 memerlukan `--no-reload` agar jumlah worker dihormati. Windows tidak
mendukung `PHP_CLI_SERVER_WORKERS`; gunakan WSL, Laragon, atau Nginx + PHP-FPM.

Frontend:

```bash
cd frontend
npm run dev
```

## Halaman login

`/login` memakai satu form untuk semua role. Setelah masuk, pengguna diarahkan
ke beranda sesuai role akun: anggota ke `/catalog`, kasir ke `/pos`, admin ke
`/admin/items`. Parameter `next` tetap dipakai bila ada. Tautan
`Daftar sebagai anggota` selalu tampil.

Rute lama `/login/member`, `/login/cashier`, dan `/login/admin` dialihkan ke
`/login` dengan parameter `next` yang sama.

Token disimpan hanya di `sessionStorage` dengan kunci `koperasi_token`. Satu tab
memegang satu akun. Dua tab atau dua konteks browser dapat memakai akun berbeda
secara bersamaan karena `sessionStorage` terpisah per tab. Tidak ada penyimpanan
token di `localStorage` atau cookie.

Otorisasi tetap diperiksa server pada setiap endpoint.

## Uji E2E

Jalankan suite dengan `E2E_DATABASE=smart_koperasi_e2e`; runner tidak menyentuh
database dev. Login UI memakai satu email baru untuk satu tes. Token akun seeder
dicache satu kali per run untuk kebutuhan API global, sehingga setiap kombinasi
email/IP tetap berada di bawah pembatas login produksi. Tes tidak menunggu
pembatas pulih dan tidak mengubah batasnya.

## Gambar barang

Admin dapat mengunggah gambar dari menu `Kelola Barang`, baik saat menambah
barang (dua langkah: barang disimpan dulu, lalu gambar diunggah) maupun saat
mengubah barang. Format yang diterima JPG, PNG, dan WebP, maksimal 2 MB. SVG
ditolak. Nama berkas dibuat acak oleh server; gambar lama dihapus saat diganti
atau dihapus.

Gambar disimpan di disk `public` Laravel. Untuk instalasi tanpa Docker, jalankan
sekali:

```bash
cd backend
php artisan storage:link
```

API mengembalikan `image_url` relatif (`/storage/items/...`). Frontend
menambahkan origin dari `VITE_API_BASE_URL`, jadi pastikan variabel itu menunjuk
ke API yang benar. Di Docker, unggahan berada pada volume `backend_storage`, dan
entrypoint menjalankan `storage:link` bila symlink belum ada.

Katalog anggota menampilkan barang sebagai kartu dengan gambar 1:1. Barang tanpa
gambar memakai placeholder. Kartu stok 0 menampilkan `Habis` dan tombol tambah
nonaktif.

## Hapus barang

Admin dapat menghapus barang dari `Kelola Barang`. Barang hanya boleh dihapus
bila stoknya 0; bila masih ada stok, server menolak dengan 409 `ITEM_HAS_STOCK`
dan UI menautkan ke `/admin/stock?item=<id>` dengan barang terkait sudah dipilih.
Penghapusan mengarsipkan barang (soft delete),
bukan menghapus baris database. Barang terarsip hilang dari daftar, katalog,
POS, dan checkout, tetapi struk, riwayat, dan laporan lama tetap menampilkannya.
SKU barang terarsip boleh dipakai ulang.

## Menjalankan dengan Docker

Prasyarat: Docker Engine dan Docker Compose v2. Docker Compose memakai tiga
layanan: PostgreSQL 16, backend Laravel, dan frontend Nginx. Dependensi
Composer development ikut dimuat agar tes dapat dijalankan di kontainer.
Server `artisan serve` multi-worker cocok untuk demo dan pengembangan; gunakan
Nginx + PHP-FPM untuk produksi. Di Docker, server berjalan dalam kontainer
Linux, jadi batasan `PHP_CLI_SERVER_WORKERS` pada Windows tidak berlaku.

Salin konfigurasi root, lalu isi nilai kosong. Jangan commit `.env`:

```bash
cp .env.docker.example .env
```

Untuk membuat nilai `APP_KEY`, isi sementara `APP_KEY=temporary`, isi juga
variabel wajib lain, lalu jalankan:

```bash
docker compose run --rm --no-deps --entrypoint php backend artisan key:generate --show
```

Salin hasil perintah ke `APP_KEY` di `.env`, lalu isi
`POSTGRES_PASSWORD` dan `SEED_DEFAULT_PASSWORD`.

Jalankan seluruh sistem:

```bash
docker compose up -d --build
```

Akses frontend di `http://localhost:${FRONTEND_PORT}` dan API di
`http://localhost:${BACKEND_PORT}`. Nilai default adalah port 5173 dan 8000.
Database host memakai port 5434. Contoh barang kuda tidak dimuat otomatis:

```bash
docker compose exec backend php artisan db:seed --class=HorseItemSeeder --force
```

Tes wajib memakai database test agar tidak menghapus database aplikasi:

```bash
docker compose run --rm -e DB_DATABASE=smart_koperasi_test backend php artisan test
```

Jalankan skrip konkurensi dari host dengan API kontainer:

```bash
BASE_URL=http://localhost:${BACKEND_PORT:-8000}/api DEMO_PASSWORD='<nilai-SEED_DEFAULT_PASSWORD>' node scripts/concurrency-test.mjs
```

Lihat log dengan `docker compose logs -f backend`. Hentikan layanan tanpa
menghapus data dengan `docker compose down`. Reset total, termasuk volume
database, dengan `docker compose down -v`.

## Uji otomatis UI (Playwright)

Prasyarat: Node.js, PostgreSQL, dan Chromium Playwright. Paket E2E mandiri tidak
menambah dependensi ke `frontend/`:

```bash
cd e2e
npm ci
npx playwright install chromium
```

Jalankan uji dan tangkapan layar:

```bash
E2E_PASSWORD="$(openssl rand -hex 8)" npm test
```

Runner selalu memakai database `smart_koperasi_e2e`, port backend 8100, dan port
frontend 5183. Runner membuat ulang database E2E, menjalankan kedua seeder,
membangun frontend `dist-e2e`, lalu menghentikan server uji. Nilai
`E2E_PASSWORD` hanya berada di environment dan tidak ditulis ke bukti.
Database `smart_koperasi` dan `smart_koperasi_test` tidak dipakai.

Variabel opsional: `E2E_DATABASE`, `E2E_BACKEND_PORT`, dan
`E2E_FRONTEND_PORT`. Skrip persiapan menolak nama database yang tidak berakhiran
`_e2e`. Tangkapan layar disimpan di `evidence/screenshots/`.

## Akun demo

Seeder membuat akun berikut:

| Role | Email |
|---|---|
| ADMIN | `admin@example.test` |
| CASHIER | `cashier1@example.test` |
| CASHIER | `cashier2@example.test` |
| MEMBER | `member1@example.test` |
| MEMBER | `member2@example.test` |

Semua akun memakai nilai `SEED_DEFAULT_PASSWORD` dari `.env`. README tidak
menuliskan nilai kata sandi.

`HorseItemSeeder` membuat 10 barang bertema kuda:

| SKU | Nama | Harga | Stok awal |
|---|---|---:|---:|
| KDK-001 | Rumput Gajah Segar (ikat) | Rp15.000 | 60 |
| KDK-002 | Konsentrat Pelet Kuda 1 kg | Rp14.000 | 80 |
| KDK-003 | Dedak Padi 1 kg | Rp6.000 | 100 |
| KDK-004 | Garam Mineral Kuda (batu jilat) | Rp28.000 | 30 |
| KDK-005 | Vitamin dan Suplemen Kuda 500 ml | Rp95.000 | 20 |
| KDK-006 | Tapal Kuda (sepasang) | Rp85.000 | 25 |
| KDK-007 | Tali Kekang (halter) | Rp120.000 | 15 |
| KDK-008 | Pelana Berkuda | Rp1.450.000 | 6 |
| KDK-009 | Sikat Perawatan Kuda | Rp35.000 | 40 |
| KDK-010 | Alas Pelana (saddle pad) | Rp175.000 | 12 |

## Tes

Backend memakai database `smart_koperasi_test` dari `phpunit.xml`:

```bash
cd backend
php artisan test
```

Frontend:

```bash
cd frontend
npm run lint
npm run build
```

Skrip konkurensi memakai Node.js 18+, `fetch` bawaan, dan tidak mereset
database. Skrip membuat barang uji baru dan meninggalkannya:

```bash
cd ..
DEMO_PASSWORD='<nilai-SEED_DEFAULT_PASSWORD>' node scripts/concurrency-test.mjs
```

Variabel skrip: `BASE_URL` default `http://localhost:8000/api`, `ADMIN_EMAIL`,
`CASHIER_EMAIL`, `MEMBER_EMAIL`, dan `ROUNDS`. `DEMO_PASSWORD` wajib diisi.
Kode keluar `0` berarti semua ronde lulus. Kode keluar `1` berarti ada ronde,
respons, timeout, atau login yang gagal.

## Ringkasan arsitektur

Sistem memakai tiga tier: React client, REST API Laravel berlapis, dan
PostgreSQL. Checkout memakai satu transaksi All-or-Nothing. Service mengunci
baris dengan `FOR UPDATE` dalam urutan `item_id` menaik, lalu database menjaga
`CHECK (stock >= 0)`. Harga, subtotal, dan total selalu dihitung server.
Checkout frontend mengirim `Idempotency-Key`; retry identik mengembalikan order
asli tanpa mengurangi stok dua kali.

## Batasan yang diketahui

- Token frontend disimpan di `sessionStorage`.
- Daftar transaksi tidak memakai pagination.
- Tidak ada uji otomatis komponen UI.
- Pembatas laju hanya aktif pada login, bukan global untuk seluruh `/api`.
- Cluster dev fase verifikasi berada di `/tmp`; gunakan PostgreSQL stabil untuk
  demo pemilik proyek.

Skenario demo non-happy-path dan bukti hasil ada di [markdown/DEMO.md](markdown/DEMO.md)
dan [evidence/README.md](evidence/README.md).
