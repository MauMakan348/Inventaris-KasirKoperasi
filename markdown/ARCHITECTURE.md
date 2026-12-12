# Architecture - Kudakan Koperasi System

## 1. Tujuan

Dokumen ini menjelaskan rancangan teknis **Kudakan Koperasi System** berdasarkan `REQUIREMENTS.md` dan `PRD.md`. Sistem terdiri dari klien React, REST API Laravel, dan database PostgreSQL (arsitektur 3-tier wajib).

## 2. Teknologi

- **Klien:** React (JavaScript, Vite), React Router, Axios
- **Backend:** Laravel (PHP 8.2+), Laravel Sanctum
- **Database:** PostgreSQL
- **Format data:** JSON
- **Pengujian:** PHPUnit, skrip konkurensi Node.js

## 3. Gaya Arsitektur

Arsitektur 3-tier, dengan backend berlapis (*layered architecture*):

```text
React Client (UI, validasi UX, state)
        |  HTTPS + JSON + Bearer token
        v
Routes (routes/api.php) + Middleware (auth, role)
        |
        v
Controllers  --- Form Requests (validasi input)
        |
        v
Service Layer (aturan bisnis, batas transaksi DB)
        |
        v
Repository Layer (query Eloquent / Query Builder)
        |
        v
PostgreSQL (constraint, transaksi ACID, row locking)
```

### Tanggung jawab lapisan

1. **Client (React)**
   - Antarmuka per role, validasi UX, manajemen state (keranjang, sesi).
   - Menampilkan error API (termasuk daftar barang yang stoknya kurang).
   - Tidak pernah dianggap sebagai sumber kebenaran harga atau stok.
2. **Routes & Middleware**
   - Mendefinisikan endpoint dan menerapkan `auth:sanctum` dan middleware role (`EnsureRole`).
3. **Controllers**
   - Menerima request, memanggil service, mengembalikan Resource/JSON dan status code.
   - Tidak berisi aturan bisnis.
4. **Form Requests**
   - Validasi bentuk dan tipe input (kuantitas bilangan bulat positif, keranjang tidak kosong, dan seterusnya).
5. **Service Layer**
   - Menjalankan aturan bisnis dan **memiliki batas transaksi database** (`DB::transaction`).
   - Menggabungkan item duplikat, menghitung total, memvalidasi stok, memanggil repository.
6. **Repository Layer**
   - Seluruh query database. Memakai Eloquent/Query Builder (binding parameter otomatis).
   - Menyediakan `lockItemsForUpdate(array $ids)` yang mengurutkan ID dan memakai `FOR UPDATE`.
7. **Database**
   - Menegakkan PK, FK, UNIQUE, dan CHECK (`stock >= 0`) sebagai pertahanan terakhir.

## 4. Struktur Direktori

```text
KasirKoperasi/
├── backend/                         # Laravel API
│   ├── app/Enums/                   # Role, OrderChannel, PaymentMethod, StockMovementType
│   ├── app/Exceptions/              # API, checkout, dan idempotency exceptions
│   ├── app/Http/Controllers/Api/    # Auth, Item, Stock, Order, Report
│   ├── app/Http/Middleware/EnsureRole.php
│   ├── app/Http/Requests/           # Form requests seluruh endpoint, termasuk unggah gambar
│   ├── app/Http/Resources/          # Item, Order, StockMovement, User
│   ├── app/Models/                  # User, Item, Order, OrderItem, StockMovement, IdempotencyKey
│   ├── app/Repositories/            # Item, Order, StockMovement, Report, Idempotency
│   ├── app/Services/                # Auth, Item, Stock, Order, Report, CheckoutResult
│   ├── database/migrations/         # termasuk idempotency_keys dan image_path
│   ├── database/factories/
│   ├── database/seeders/DatabaseSeeder.php
│   ├── database/seeders/HorseItemSeeder.php
│   ├── routes/api.php
│   ├── tests/Feature/               # Auth, RoleMiddleware, ErrorResponse, Item, ItemImage,
│   │   ├── CheckoutTest.php         # ItemDelete, Stock, Checkout, OrderHistory, Report
│   │   ├── IdempotencyTest.php
│   │   └── CheckoutRollbackTest.php
│   ├── tests/Fixtures/images/       # Gambar kecil jpg, png, webp untuk tes unggah
│   ├── tests/Unit/                  # Example, LockItemsForUpdate
│   ├── storage/app/public/          # Berkas unggahan, tidak masuk git
│   ├── public/storage               # Symlink dari storage:link, tidak masuk git
│   ├── .env.example
│   ├── composer.json
│   └── phpunit.xml
├── frontend/                        # React + Vite
│   ├── src/api/                     # Axios dan seluruh pemanggil API
│   ├── src/context/                 # AuthContext
│   ├── src/components/              # Layout, cart, catalog card, alert, route, form, ItemSearchSelect, BouncingBackdrop, MemberMeadow, LoginScene
│   │   ├── LoginScene.jsx            # Three.js scene, fallback, quality and lifecycle
│   │   └── loginSceneTrack.js        # Deterministic closed track curve exports
│   ├── src/hooks/                   # useCart, useSubmitGuard, useIdempotencyKey
│   ├── src/pages/                   # Login, register, POS, katalog, orders, admin
│   ├── src/utils/                   # checkout, format, images, items, labels, roles, idempotency, bouncingBackdrop
│   ├── src/assets/bouncing/         # GIF dekoratif admin, disiapkan pemilik
│   ├── src/assets/member-meadow/    # PNG latar dan kuda anggota, disiapkan pemilik
│   ├── src/assets/login-scene/       # Fallback login opsional, disiapkan pemilik
│   ├── src/App.jsx
│   ├── src/main.jsx
│   ├── package.json                  # React, Vite, dan three@0.187.0
│   └── .env.example
├── scripts/concurrency-test.mjs     # bukti HP-02, HP-03, HP-04, HP-08
├── e2e/                              # Playwright UI tests, isolated runner
│   ├── package.json
│   ├── playwright.config.js
│   ├── scripts/prepare-db.sh
│   ├── scripts/run.sh
│   ├── support/                      # API setup and session injection
│   └── tests/                        # desktop and mobile scenarios
├── evidence/                        # output verifikasi permanen
│   ├── concurrency-run-clean.txt
│   ├── concurrency-run-repeat.txt
│   ├── concurrency-negative-control.txt
│   ├── sql-consistency.txt
│   ├── sample-409.json
│   ├── sample-stock-movements.txt
│   ├── README.md
│   └── screenshots/                  # generated Playwright evidence
├── markdown/                        # dokumen konteks AI
│   ├── REQUIREMENTS.md
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── DESIGN.md
│   ├── RULES.md
│   ├── TASKS.md
│   ├── CODE_REVIEW.md
│   ├── DEMO.md
│   ├── ketentuan.md
│   └── prompt.txt
├── AGENTS.md
├── docker-compose.yml                 # PostgreSQL, backend, frontend
├── backend/Dockerfile
├── frontend/Dockerfile
├── docker/                             # init DB, entrypoint, Nginx SPA, batas upload PHP
├── .env.docker.example
├── .gitattributes                      # shell scripts selalu LF
└── README.md
```

Pohon ini mencerminkan berkas aplikasi dan bukti yang terlacak di repository.

## 5. Skema Database

Lihat detail kolom di `REQUIREMENTS.md` bagian 4. Ringkasan constraint penting:

| Tabel | Constraint kunci |
|---|---|
| users | UNIQUE(email), CHECK(role IN ...) |
| items | UNIQUE parsial `sku WHERE deleted_at IS NULL`, CHECK(price > 0), **CHECK(stock >= 0)**, image_path dan deleted_at nullable |
| orders | UNIQUE(order_code), CHECK(channel, status, payment_method), FK(user_id) |
| order_items | CHECK(quantity > 0), FK(order_id), FK(item_id) ON DELETE RESTRICT |
| stock_movements | CHECK(type), CHECK(quantity_change <> 0), CHECK(stock_before >= 0 AND stock_after >= 0) |

Indeks: `items_sku_active_unique` (unique parsial `WHERE deleted_at IS NULL`), `orders(user_id, created_at)`, `orders(created_at)`, `order_items(order_id)`, `order_items(item_id)`, `stock_movements(item_id, created_at)`.

## 6. Alur Proses Bisnis

### 6.1 Checkout multi-item (inti sistem)

Dijalankan di `OrderService::checkout()` dalam **satu** `DB::transaction()`:

0. Jika header ada, service menghitung hash payload kanonik. Di dalam transaksi,
   repository melakukan `INSERT ... ON CONFLICT (user_id, key) DO NOTHING`
   sebelum kunci barang.
1. Controller menerima request tervalidasi (bentuk input sudah benar).
2. Service menggabungkan baris keranjang dengan `item_id` sama (BR-06).
3. Service mengurutkan `item_id` **menaik**.
4. **Mulai transaksi** (isolation default PostgreSQL: READ COMMITTED, retry otomatis jika deadlock: `DB::transaction($callback, 3)`).
5. `ItemRepository::lockItemsForUpdate($ids)`:
   `SELECT * FROM items WHERE id IN (...) ORDER BY id FOR UPDATE`.
6. Jika key sudah ada, repository membaca catatan committed. Hash berbeda -> 422; hash sama -> replay order asli.
7. Jika ada `item_id` tidak ditemukan -> lempar `ModelNotFoundException` (404), rollback.
8. Periksa seluruh baris: kumpulkan **semua** barang dengan `stock < quantity`. Jika ada -> lempar `InsufficientStockException` membawa daftar detail (409), rollback.
9. Hitung `unit_price`, `subtotal`, `total_amount` dari data yang baru dikunci. Untuk POS CASH, periksa `amount_paid >= total_amount`.
10. Buat `orders` dan `order_items`.
11. Kurangi `items.stock` dan tulis `stock_movements` (`stock_before`, `stock_after`) untuk tiap barang.
12. Isi `order_id` pada catatan key sebelum commit. Jika terjadi exception apa pun, catatan key ikut rollback.
13. **Commit**. Replay tidak membuat order, order item, atau mutasi baru.

Mengapa aman:
- Baris item dikunci sebelum diperiksa, sehingga tidak ada celah *check-then-act* antara pengecekan dan pengurangan stok.
- Urutan kunci selalu menaik, sehingga dua transaksi yang saling tumpang tindih tidak menunggu secara melingkar (mencegah deadlock).
- `CHECK (stock >= 0)` menjadi jaring pengaman terakhir di level database.
- Claim key sebelum kunci barang mencegah dua request identik menunggu sambil
  memegang lock item. `insertOrIgnore` dipakai; `UniqueConstraintViolation`
  tidak ditangkap di dalam transaksi.

### 6.2 Restock
1. Mulai transaksi. 2. Kunci baris item (`FOR UPDATE`). 3. `stock = stock + quantity`. 4. Tulis mutasi `RESTOCK`. 5. Commit.

### 6.3 Stock opname
1. Mulai transaksi. 2. Kunci baris item. 3. Hitung selisih = `actual_stock - stock`. 4. Set `stock = actual_stock`. 5. Tulis mutasi `OPNAME` (selisih boleh negatif). 6. Commit.

### 6.4 Riwayat, struk, dan laporan
- `GET /orders` difilter berdasarkan role (MEMBER hanya miliknya).
- Struk berasal dari `GET /orders/{id}` (data order dan order_items snapshot). Klien mencetak lewat `window.print()`.
- Laporan memakai agregasi SQL (`SUM`, `COUNT`, `GROUP BY`) dengan batas tanggal pada zona waktu `Asia/Makassar`, dikonversi ke UTC saat query.

### 6.5 Unggah gambar barang
1. Form Request memvalidasi field `image`: berkas, isi jpg/jpeg/png/webp
   (MIME dari isi, bukan ekstensi), maksimal 2 MB. SVG ditolak.
2. Controller memanggil `ItemService::uploadImage()`.
3. Service menyimpan berkas di disk `public` dengan nama acak dari disk,
   memperbarui `items.image_path`, lalu menghapus berkas lama bila ada.
4. Penghapusan gambar mengosongkan `image_path` lebih dulu, lalu menghapus
   berkas lama. Operasi ini tidak menyentuh stok dan tidak memerlukan transaksi
   database.
5. `ItemResource` mengembalikan `image_url` relatif (`/storage/...`) atau
   `null`. Frontend menambahkan origin dari `VITE_API_BASE_URL` agar gambar
   tetap tampil saat klien dan API memakai port berbeda.

### 6.6 Hapus barang (arsip)
1. Controller memanggil `ItemService::delete()` di dalam `DB::transaction()`.
2. Service mengunci baris lewat `ItemRepository::lockItemsForUpdate()` sehingga
   checkout paralel tidak dapat menjual barang setelah pemeriksaan stok.
3. Stok > 0 -> `ItemHasStockException` (409 `ITEM_HAS_STOCK`), rollback.
4. Stok 0 -> `deleted_at` diisi (soft delete), lalu berkas gambar dihapus setelah
   transaksi commit.
5. Model `Item` memakai `SoftDeletes`, sehingga query daftar, detail, stok,
   mutasi, dan kunci checkout otomatis mengabaikan barang terarsip.
6. Riwayat tetap utuh: `order_items` menyimpan snapshot nama dan harga, dan FK
   `item_id` memakai `ON DELETE RESTRICT` karena baris tidak pernah dihapus
   fisik. Struk dan laporan membaca snapshot tersebut.

## 7. Autentikasi & Otorisasi

- Laravel Sanctum token. Token dikirim lewat header `Authorization: Bearer <token>`.
- Middleware `EnsureRole` memeriksa role per route group.
- Kepemilikan data (MEMBER hanya melihat order sendiri) diperiksa di service/repository, bukan hanya di UI.
- Password di-hash (bcrypt). Rate limit pada `/auth/login`.
- Klien menyimpan token di memori/`sessionStorage`, bukan di source code.

### 7.1 Rute klien dan akses

| Rute | Akses | Catatan |
|---|---|---|
| `/login` | tamu | Satu form untuk semua role; tautan registrasi anggota selalu tampil |
| `/login/*` | tamu | Rute login lama dialihkan ke `/login` dengan query `next` |
| `/register` | tamu | Registrasi anggota |
| `/` | semua | Pengalihan ke beranda sesuai role |
| `/pos` | CASHIER | POS |
| `/catalog` | MEMBER | Katalog |
| `/orders`, `/orders/:id` | terautentikasi | Riwayat dan struk, difilter per kepemilikan |
| `/admin/items`, `/admin/stock`, `/admin/reports` | ADMIN | Kelola barang, stok, laporan |
| `*` | semua | Halaman tidak ditemukan |

`GuestRoute` mengalihkan pengguna yang sudah punya sesi ke beranda per role.
Satu form login melayani semua role dan mengarahkan pengguna ke beranda sesuai
role akun. Sesi hanya memakai `sessionStorage` kunci `koperasi_token`; satu tab
memegang satu akun dan tab lain dapat memakai akun berbeda. Otorisasi tetap
diperiksa server pada setiap endpoint.

## 8. Penanganan Error

Seluruh exception dipetakan di satu tempat (`bootstrap/app.php` atau `ApiExceptionHandler`) ke format error pada `REQUIREMENTS.md` bagian 7. Pesan error tidak boleh membocorkan SQL, stack trace, atau detail internal.

## 9. Konsistensi & Integritas Data

- Seluruh operasi yang mengubah lebih dari satu tabel wajib berada dalam `DB::transaction`.
- Jangan pernah membaca stok lalu menulisnya kembali tanpa mengunci baris (*lost update*).
- Harga dan total tidak pernah dipercaya dari klien.
- Timestamp UTC di database. Konversi ke WITA hanya di tampilan dan batas laporan.
- Uang berupa integer Rupiah.
- Catatan idempotency disimpan tanpa TTL. Hanya hasil checkout sukses yang
  disimpan.
- Berkas gambar tidak disimpan di dalam transaksi database. Bila unggah gagal
  validasi, tidak ada berkas yang ditulis. Nama berkas selalu dibuat server.

## 10. Catatan Lingkungan Demo

- `php artisan serve` secara default hanya melayani satu request sekali jalan, sehingga tes konkurensi tidak bermakna. Jalankan dengan `PHP_CLI_SERVER_WORKERS=8 php artisan serve --no-reload` (atau gunakan Nginx + PHP-FPM) saat demo. Laravel 13 mengabaikan jumlah worker tanpa `--no-reload`.
- Gunakan database PostgreSQL yang sama untuk demo dan skrip konkurensi. Jangan gunakan SQLite. Windows tidak mendukung `PHP_CLI_SERVER_WORKERS`; gunakan WSL, Laragon, atau Nginx + PHP-FPM.
- Docker Compose menyediakan PostgreSQL 16 dengan volume `pgdata`, backend
  Laravel, dan frontend Nginx. Backend memakai `artisan serve` multi-worker
  untuk demo/pengembangan; produksi nyata memakai Nginx + PHP-FPM.
- Unggahan gambar disimpan pada volume `backend_storage` di
  `/var/www/html/storage/app/public`. Entrypoint menjalankan `storage:link` bila
  symlink `public/storage` belum ada, sehingga aman diulang. Berkas unggahan
  tidak masuk git.
- Jalankan tes di kontainer dengan `DB_DATABASE=smart_koperasi_test`. Jangan
  menjalankan `php artisan test` tanpa override itu karena `RefreshDatabase`
  dapat menghapus database aplikasi.

## 11. Batasan dan Hal yang Belum Ditentukan

Lihat `PRD.md` bagian 5. Fokus implementasi awal pada endpoint dan aturan bisnis yang sudah ditetapkan.
