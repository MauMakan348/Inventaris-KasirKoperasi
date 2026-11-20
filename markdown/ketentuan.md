# Ketentuan Fase 11C - Docker Compose

Instruksi rinci untuk fase yang sedang dikerjakan. File ini ditimpa setiap ganti fase atau sesi.

Sesi ini adalah **11C**. Sesi 11A (idempotency) dan 11B (rebranding dan data) selesai. 11D (uji otomatis UI dan tangkapan layar) dikerjakan nanti, JANGAN sekarang.

Tujuan: seluruh sistem (PostgreSQL, backend Laravel, frontend React) dapat dijalankan dari nol dengan satu perintah, data database tersimpan di volume yang stabil (tidak lagi bergantung pada cluster sementara di `/tmp`), dan server backend berjalan dengan banyak worker di dalam kontainer Linux (sehingga batasan Windows untuk `PHP_CLI_SERVER_WORKERS` tidak berlaku).

Kerjakan HANYA 11C. Jangan mengubah logika bisnis, transaksi, atau API. Perubahan hanya berupa berkas Docker, konfigurasi lingkungan, satu pengaman pada tes (lihat keputusan nomor 9), dan dokumen.

Bagian dokumen yang relevan: `ARCHITECTURE.md` bagian 4 dan 10, `RULES.md` bagian 6 dan 7, `README.md`.

Jika isi file ini bertentangan dengan dokumen di `markdown/`, hentikan pekerjaan dan tanyakan dulu.

## LANGKAH AWAL

1. Commit TERPISAH perubahan milik pemilik proyek (`markdown/ketentuan.md`) dengan pesan `docs: update phase instructions`. Jangan mengubah isinya.
2. Pastikan `php artisan test`, `npm run lint`, `npm run build` lulus.
3. **Periksa ketersediaan Docker:** jalankan `docker --version`, `docker compose version`, dan `docker info`, lalu laporkan hasilnya. **Jika Docker tidak tersedia atau daemon tidak berjalan di lingkungan ini, JANGAN mengarang bukti.** Tetap tulis semua berkas, lakukan validasi statis yang memungkinkan (misalnya `docker compose config` bila CLI ada, atau pemeriksaan sintaks lain), tandai dengan jelas di laporan setiap verifikasi yang BELUM teruji, dan jangan mencentang kotak yang membutuhkan Docker berjalan. Pemilik proyek akan menjalankan `docker compose up` sendiri.
4. Laporkan versi PHP, ekstensi yang dibutuhkan (termasuk `pdo_pgsql`), dan versi minimal Node yang dipakai proyek sekarang (dari `composer.json`, `package.json`, dan README), agar gambar Docker memakai versi yang sama.
5. Catat port yang sudah dipakai di mesin ini (8000, 5173, 5432, 5433). Jangan menghentikan atau mengubah layanan yang berjalan di luar proyek.

## KEPUTUSAN DESAIN (sudah ditetapkan, ikuti dan sebutkan di laporan)

1. **Tiga layanan:** `db` (PostgreSQL 16, `postgres:16-alpine`), `backend` (Laravel), `frontend` (React hasil build, dilayani Nginx). Berkas di root repositori: `docker-compose.yml` (tanpa kunci `version`), `backend/Dockerfile`, `frontend/Dockerfile`, `docker/postgres/init/01-create-test-db.sh`, `docker/frontend/nginx.conf`, `docker/backend/entrypoint.sh`, `.env.docker.example`, `backend/.dockerignore`, `frontend/.dockerignore`. Nama proyek compose: `kudakan-koperasi`.
2. **Konfigurasi lewat berkas `.env` di ROOT** (diabaikan git), disalin dari `.env.docker.example`. Isi: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` (default `smart_koperasi`), `APP_KEY`, `SEED_DEFAULT_PASSWORD`, `BACKEND_PORT` (default 8000), `FRONTEND_PORT` (default 5173), `DB_HOST_PORT` (default 5434), `PHP_CLI_SERVER_WORKERS` (default 8). `.env.docker.example` TIDAK berisi nilai rahasia. Variabel wajib memakai `${VAR:?pesan}` agar gagal dengan pesan jelas bila kosong. Tambahkan `.env` root ke `.gitignore`.
3. **Database:**
   - Volume bernama untuk data (`pgdata`).
   - Dua database: `smart_koperasi` dan `smart_koperasi_test` (yang kedua dibuat oleh skrip init).
   - Healthcheck `pg_isready`. Backend menunggu `db` sehat (`depends_on` dengan `condition: service_healthy`).
   - Port host hanya `127.0.0.1:${DB_HOST_PORT}:5432` (tidak terbuka ke jaringan), default 5434 supaya tidak bentrok dengan PostgreSQL sistem (5432) atau cluster lama (5433).
4. **Backend:**
   - Basis `php:8.3-cli` (sesuaikan versi dengan langkah awal nomor 4), pasang `pdo_pgsql` dan ekstensi lain yang dibutuhkan, salin Composer dari image `composer:2` (multi-stage). Pasang dependensi dengan `composer install` TERMASUK dependensi pengembangan (agar `php artisan test` dapat berjalan di kontainer), dan catat kompromi ini di dokumen.
   - Berjalan sebagai pengguna non-root dengan `storage/` dan `bootstrap/cache/` dapat ditulis.
   - Kode disalin ke image (tanpa bind mount), jadi perubahan memerlukan `--build`.
   - Konfigurasi hanya lewat variabel environment dari compose, TANPA menyalin `.env` ke image. `APP_ENV=local`, `APP_DEBUG=false`, `LOG_CHANNEL=stderr` (agar `docker compose logs` menampilkan log), `APP_TIMEZONE=UTC`, `BUSINESS_TIMEZONE=Asia/Makassar`, `DB_HOST=db`, `DB_PORT=5432`, `FRONTEND_URL=http://localhost:${FRONTEND_PORT}`.
   - Server: `php artisan serve --host=0.0.0.0 --port=8000 --no-reload` dengan `PHP_CLI_SERVER_WORKERS` dari environment. Catat di dokumen bahwa ini untuk demo dan pengembangan (produksi nyata memakai Nginx + PHP-FPM).
5. **Entrypoint backend (`docker/backend/entrypoint.sh`):**
   - Berhenti dengan pesan jelas bila `APP_KEY` atau `SEED_DEFAULT_PASSWORD` kosong.
   - Jalankan `php artisan migrate --force`.
   - Jalankan `DatabaseSeeder` HANYA bila tabel `users` kosong (aman dijalankan berulang). `HorseItemSeeder` TIDAK dijalankan otomatis (tetap manual: `docker compose exec backend php artisan db:seed --class=HorseItemSeeder --force`).
   - Lalu `exec` ke perintah server.
   - Berkas shell harus berakhiran baris LF. Tambahkan `.gitattributes` (`*.sh text eol=lf`) dan di Dockerfile hilangkan karakter CR sebagai pengaman, karena pemilik mungkin memakai Windows.
6. **Frontend:** build multi-stage (Node untuk build, Nginx untuk menyajikan). `VITE_API_BASE_URL` diberikan sebagai build argument, default `http://localhost:${BACKEND_PORT}/api` (alamat ini dipakai browser pemilik, bukan alamat antar-kontainer). Nginx menyajikan SPA dengan `try_files $uri /index.html` sehingga rute seperti `/pos` dan `/orders/5` bisa dibuka langsung dan saat di-refresh. Port host `${FRONTEND_PORT}`.
7. **Port host dapat diubah** (`BACKEND_PORT`, `FRONTEND_PORT`, `DB_HOST_PORT`) agar tidak bentrok dengan server pengembangan yang sedang berjalan. `FRONTEND_URL` (CORS) dan argumen build frontend diturunkan dari port tersebut.
8. **Healthcheck** untuk `backend` (rute `/up` bawaan Laravel bila ada, bila tidak buat pemeriksaan sederhana yang tidak menambah endpoint aplikasi baru) dan `db`. `frontend` menunggu `backend` sehat.
9. **PENGAMAN WAJIB agar tes tidak menghapus data dev.** Tes memakai `RefreshDatabase`. Di kontainer, variabel environment `DB_DATABASE` dari compose akan mengalahkan nilai di `phpunit.xml`, sehingga menjalankan `php artisan test` TANPA pengaman akan menghapus database aplikasi. Karena itu:
   - Tambahkan pengaman di `backend/tests/TestCase.php` (perubahan ini DISETUJUI): sebelum tes berjalan, bila nama database aktif tidak berakhiran `_test`, hentikan dengan pesan jelas dan JANGAN menyentuh database apa pun.
   - Dokumentasikan perintah tes yang benar di kontainer: `docker compose run --rm -e DB_DATABASE=smart_koperasi_test backend php artisan test`.
   - Buktikan pengaman bekerja (lihat VERIFIKASI nomor 8).
10. **Tidak ada rahasia di image atau repositori:** `.dockerignore` mengecualikan `.env`, `.env.*` (kecuali `.env.example`), `vendor`, `node_modules`, `.git`, log, dan `storage/logs`. Tidak ada kata sandi default di `docker-compose.yml`.

## FASE 11C

### Berkas
- `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `docker/postgres/init/01-create-test-db.sh`, `docker/backend/entrypoint.sh`, `docker/frontend/nginx.conf`, `.env.docker.example`, `backend/.dockerignore`, `frontend/.dockerignore`, `.gitattributes`.
- Perubahan `.gitignore` (menambahkan `.env` root) dan `backend/tests/TestCase.php` (pengaman).

### Dokumen (perubahan dokumen ini DISETUJUI, hanya yang tercantum)
- `README.md`: bagian baru "Menjalankan dengan Docker" berisi prasyarat (Docker dan Docker Compose v2), langkah satu kali (salin `.env.docker.example` ke `.env`, isi nilai wajib, hasilkan `APP_KEY` dengan `docker compose run --rm --no-deps backend php artisan key:generate --show`), perintah menjalankan (`docker compose up -d --build`), alamat akses, akun demo (kata sandi dari `SEED_DEFAULT_PASSWORD`, tanpa menuliskan nilainya), cara menambah contoh barang kuda (`HorseItemSeeder`), perintah tes yang aman, cara menjalankan skrip konkurensi dari host (`BASE_URL` sesuai `BACKEND_PORT`), cara melihat log, cara berhenti (`docker compose down`, data tetap) dan cara mereset (`docker compose down -v`, data hilang). Perbarui catatan Windows: di dalam Docker, server multi-worker berjalan di kontainer Linux sehingga batasan `PHP_CLI_SERVER_WORKERS` di Windows tidak berlaku.
- `ARCHITECTURE.md` bagian 4 (pohon direktori) dan bagian 10 (catatan lingkungan demo: opsi Docker).
- `CODE_REVIEW.md`: ubah batasan "cluster dev sementara di `/tmp`" menjadi status terbaru, dan tambahkan batasan baru: `artisan serve` hanya untuk demo, image memuat dependensi pengembangan, tanpa HTTPS.
- `markdown/DEMO.md`: tambahkan alur persiapan dengan Docker (satu perintah) di samping alur manual.
- `markdown/TASKS.md`: kotak 11C yang terverifikasi.

## VERIFIKASI (sertakan perintah dan output asli di laporan)

Jika Docker tidak tersedia (langkah awal nomor 3), laporkan hanya bagian yang bisa diverifikasi secara statis dan tulis "BELUM TERUJI (Docker tidak tersedia)" pada sisanya.

1. `docker compose config` valid dan tidak membocorkan nilai rahasia di keluaran yang dilaporkan (sunting nilai kata sandi menjadi `[REDACTED]`).
2. **Dari keadaan bersih:** `docker compose down -v` lalu `docker compose up -d --build`. Tampilkan `docker compose ps` (semua sehat) dan log awal backend (migrasi, seeding akun, dan tidak ada peringatan `Unable to respect the PHP_CLI_SERVER_WORKERS`).
3. Login lewat `curl` ke `http://localhost:${BACKEND_PORT}/api/auth/login` (HTTP 200, token disunting). Frontend: `curl -i http://localhost:${FRONTEND_PORT}/` dan `/pos` keduanya HTTP 200 berisi `index.html`.
4. Preflight CORS dari origin `http://localhost:${FRONTEND_PORT}` mengizinkan `idempotency-key` dan header respons mengekspos `Idempotent-Replayed`.
5. Bukti worker ganda: tampilkan proses PHP di dalam kontainer (`docker compose exec backend ps` atau setara) yang menunjukkan lebih dari satu proses server.
6. Jalankan skrip konkurensi dari host terhadap kontainer (`BASE_URL` sesuai port) DUA kali berturut-turut (jeda satu menit): semua skenario (HP-02, HP-03, HP-04, HP-08, HP-09, HP-10) lolos, kode keluar 0.
7. **Persistensi:** buat satu barang lewat API, jalankan `docker compose down` lalu `docker compose up -d`, dan buktikan barang itu masih ada. Lalu buktikan `docker compose down -v` menghapus data.
8. **Pengaman tes:** (a) jalankan `php artisan test` di kontainer TANPA override `DB_DATABASE`, dan tunjukkan bahwa ia berhenti dengan pesan pengaman SEBELUM menyentuh data (jumlah baris tabel bisnis di database aplikasi sebelum dan sesudah sama). (b) jalankan dengan `-e DB_DATABASE=smart_koperasi_test` dan semua tes lulus (jumlah tes sama seperti sebelumnya).
9. **Tanpa rahasia:** tunjukkan `docker run --rm --entrypoint sh <image backend> -c "ls -la /var/www/html | grep -i env"` (atau setara) bahwa tidak ada `.env` di image, dan `git ls-files | grep -i "\.env"` hanya menampilkan berkas `*.example`.
10. `php artisan test`, `npm run lint`, dan `npm run build` di host tetap lulus (jumlah tes sama).
11. Setelah semua verifikasi: jalankan `docker compose down -v` agar keadaan kembali bersih, dan JANGAN menyentuh database dev di host (port 5433/5432) maupun proses server milik pemilik.
12. Simpan keluaran bukti (nomor 2 sampai 8) ke `evidence/docker-verification.txt` (tanpa rahasia: periksa dengan `grep -rniE "token|password|bearer|secret" evidence/` sebelum commit), perbarui `evidence/README.md`.

## PENUTUP

Jangan mengerjakan 11D (uji otomatis UI). Jangan menambah fitur atau endpoint, jangan mengubah logika aplikasi. Setelah selesai:

1. Centang kotak 11C di `TASKS.md` yang benar-benar terverifikasi (yang bergantung pada Docker berjalan hanya bila memang teruji).
2. Commit terpisah: `chore(docker): add docker compose setup (phase 11c)`, `test: guard against running tests on non-test database`, `docs: add docker usage`, dan `docs: add docker evidence` bila ada.
3. Laporkan ringkasan, keputusan, asumsi, seluruh output verifikasi, bagian yang BELUM teruji, dan hal yang diragukan.
