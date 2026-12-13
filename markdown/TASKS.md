# Development Tasks - Kudakan Koperasi System

## Petunjuk

- Kerjakan tugas **secara berurutan**. Jangan lompat fase.
- Tandai `[x]` hanya setelah tugas selesai dan sudah diperiksa (tes lulus bila ada).
- Gunakan `REQUIREMENTS.md`, `PRD.md`, `ARCHITECTURE.md`, dan `RULES.md` sebagai acuan.
- Jangan menambahkan fitur di luar kebutuhan tanpa persetujuan.
- Setiap akhir fase: jalankan seluruh tes, lalu commit.
- Fase 6 adalah inti penilaian (The 30% Hard Problem). Kerjakan dengan paling teliti.

## Fase 1. Project Setup

- [x] Buat struktur proyek `smart-koperasi/` dengan folder `backend/`, `frontend/`, `scripts/`, `markdown/`.
- [x] Inisialisasi proyek Laravel di `backend/`.
- [x] Konfigurasi `.env` dan `.env.example` untuk PostgreSQL (tanpa secret di repo). Pastikan `.env` ada di `.gitignore`.
- [x] Atur `APP_TIMEZONE=UTC`. Tambahkan konfigurasi zona waktu bisnis `Asia/Makassar` untuk laporan.
- [x] Pasang Laravel Sanctum.
- [x] Buat database PostgreSQL untuk development dan database terpisah untuk testing. Konfigurasi `phpunit.xml`.
- [x] Pastikan `php artisan migrate` berjalan tanpa error dan aplikasi dapat dijalankan lokal.
- [x] Inisialisasi proyek React (Vite) di `frontend/`. Pasang React Router dan Axios.

## Fase 2. Database & Model

- [x] Buat Enum: `Role`, `OrderChannel`, `PaymentMethod`, `StockMovementType`.
- [x] Migrasi `users` (tambah kolom `role` dengan CHECK).
- [x] Migrasi `items` (UNIQUE sku, CHECK `price > 0`, **CHECK `stock >= 0`**).
- [x] Migrasi `orders` (UNIQUE `order_code`, CHECK channel/status/payment_method, FK).
- [x] Migrasi `order_items` (CHECK `quantity > 0`, FK RESTRICT).
- [x] Migrasi `stock_movements` (CHECK type, quantity_change, stock_before/after).
- [x] Tambahkan indeks sesuai `ARCHITECTURE.md` bagian 5.
- [x] Buat Model dan relasi: `User`, `Item`, `Order`, `OrderItem`, `StockMovement` (dengan `$fillable` yang aman).
- [x] Buat Factory untuk model utama.
- [x] Buat Seeder: 1 ADMIN, 2 CASHIER, 2 MEMBER, dan sekitar 10 barang dengan stok awal. Password demo dibaca dari env.
- [x] Verifikasi: migrasi dan seeder berjalan bersih. Uji manual bahwa insert stok negatif ditolak oleh database.

## Fase 3. Autentikasi & Otorisasi

- [x] Buat `AuthService`, `AuthController`, dan Form Request untuk register dan login.
- [x] Implementasikan `POST /api/auth/register` (role dipaksa `MEMBER`).
- [x] Implementasikan `POST /api/auth/login` dengan pesan error generik dan rate limit.
- [x] Implementasikan `POST /api/auth/logout` dan `GET /api/auth/me`.
- [x] Buat middleware `EnsureRole` dan daftarkan.
- [x] Buat penanganan error global ke format `{ "error": { "code", "message" } }` (401, 403, 404, 422, 500).
- [x] Tes: register, login sukses/gagal, akses tanpa token, akses dengan role salah.

## Fase 4. Master Barang

- [x] Buat `ItemRepository` (list, find, create, update).
- [x] Buat `ItemService` (validasi bisnis, SKU unik).
- [x] Buat Form Request dan `ItemResource`.
- [x] Implementasikan `GET /api/items` dan `GET /api/items/{id}` (semua role).
- [x] Implementasikan `POST /api/items` dan `PUT /api/items/{id}` (ADMIN). `PUT` tidak boleh mengubah stok.
- [x] Tes: daftar kosong, tambah valid, SKU duplikat, harga <= 0, stok negatif, akses non-admin.

## Fase 5. Stok (Restock & Opname)

- [x] Buat `StockMovementRepository`.
- [x] Tambahkan `lockItemsForUpdate(array $ids)` di `ItemRepository` (`ORDER BY id FOR UPDATE`).
- [x] Buat `StockService::restock()` dalam `DB::transaction` dengan kunci baris dan pencatatan mutasi.
- [x] Buat `StockService::opname()` dalam `DB::transaction` dengan kunci baris dan pencatatan selisih.
- [x] Implementasikan `POST /api/items/{id}/restock`, `POST /api/items/{id}/stock-opname`, `GET /api/items/{id}/movements` (ADMIN).
- [x] Tes: restock valid, kuantitas <= 0, opname naik/turun, opname negatif ditolak, mutasi tercatat benar, akses non-admin.

## Fase 6. Checkout Multi-Item (The 30% Hard Problem)

- [x] Buat `InsufficientStockException` (membawa daftar barang bermasalah) dan `InsufficientPaymentException`. Petakan ke 409 dan 422.
- [x] Buat `OrderRepository` (create order, create order items) dan generator `order_code` unik.
- [x] Buat `CheckoutRequest` (keranjang 1..50 baris, quantity integer 1..1000, payment_method valid).
- [x] Buat `OrderService::checkout()` mengikuti `ARCHITECTURE.md` bagian 6.1:
  - [x] Gabungkan item duplikat dan urutkan `item_id` menaik.
  - [x] Buka `DB::transaction($callback, 3)`.
  - [x] Kunci baris item dengan `FOR UPDATE` secara berurutan.
  - [x] Tangani `item_id` tidak ditemukan (404) tanpa perubahan data.
  - [x] Kumpulkan **semua** barang yang stoknya kurang lalu lempar `InsufficientStockException`.
  - [x] Hitung harga, subtotal, total dari database (abaikan input harga klien).
  - [x] Validasi pembayaran CASH untuk POS dan hitung kembalian.
  - [x] Buat order dan order items (dengan snapshot nama dan harga).
  - [x] Kurangi stok dan tulis `stock_movements` (`SALE_POS` / `SALE_ONLINE`).
- [x] Implementasikan `POST /api/orders` (CASHIER, MEMBER). Channel ditentukan dari role. ADMIN ditolak 403.
- [x] Implementasikan `GET /api/orders` dan `GET /api/orders/{id}` dengan pembatasan kepemilikan untuk MEMBER.
- [x] Tes dasar: checkout POS valid, checkout ONLINE valid, keranjang kosong, quantity tidak valid, item tidak ada, uang kurang, harga palsu diabaikan.
- [x] Tes HP-01: 5 barang, barang ke-4 habis -> 409, **semua stok dan jumlah baris tabel terkait tidak berubah**.
- [x] Tes HP-05: item duplikat digabung lalu ditolak jika stok kurang.
- [x] Tes HP-07: paksa kegagalan setelah beberapa barang diproses -> rollback penuh.
- [x] Verifikasi manual di PostgreSQL bahwa constraint `stock >= 0` tetap aktif.

## Fase 7. Laporan

- [x] Buat `ReportRepository` dengan query agregasi (`SUM`, `COUNT`, `GROUP BY`).
- [x] Buat `ReportService` (konversi batas tanggal Asia/Makassar ke UTC).
- [x] Implementasikan `GET /api/reports/sales?from&to` (ADMIN): total transaksi, total pendapatan, rincian per channel, barang terlaris.
- [x] Tes: periode kosong, periode berisi, validasi tanggal, akses non-admin.

## Fase 8. Frontend React

- [x] Siapkan instance Axios (base URL dari env, header token) dan `AuthContext`.
- [x] Buat `ProtectedRoute` berbasis role dan navigasi per role.
- [x] `LoginPage` dan registrasi anggota.
- [x] `PosPage` (kasir): cari/pilih barang, keranjang, input pembayaran, tombol checkout, tampilkan kembalian.
- [x] Tampilkan error 409 dengan daftar barang yang stoknya kurang (mudah dibaca). Keranjang tidak dihapus saat gagal.
- [x] Cegah klik ganda pada tombol checkout (disable saat request berjalan).
- [x] `CatalogPage` (anggota): katalog, keranjang, pesan online.
- [x] `OrdersPage` dan `ReceiptPage` (struk dapat dicetak dengan `window.print()`).
- [x] `AdminItemsPage` (tambah/ubah barang), `AdminStockPage` (restock, opname, riwayat mutasi).
- [x] `AdminReportPage` (laporan penjualan dengan filter tanggal).
- [ ] Verifikasi manual alur tiap role dari ujung ke ujung.

## Fase 9. Pengujian Konkurensi & Verifikasi

- [x] Buat `scripts/concurrency-test.mjs` (Node.js, `Promise.all` terhadap server berjalan).
- [x] HP-02: stok = 1, satu request POS dan satu ONLINE bersamaan -> tepat satu 201.
- [x] HP-03: stok = 5, 20 request paralel qty 1 -> tepat 5 berhasil, stok akhir 0.
- [x] HP-04: checkout paralel dengan urutan barang berlawanan (A,B vs B,A) -> tanpa deadlock.
- [x] Skrip mencetak ringkasan hasil dan memverifikasi stok akhir langsung dari API.
- [x] Jalankan server dengan banyak worker (`PHP_CLI_SERVER_WORKERS=8 php artisan serve --no-reload`) dan dokumentasikan di README.
- [x] Jalankan seluruh tes PHPUnit dan pastikan lulus.
- [x] Periksa konsistensi: jumlah `stock_movements` dan stok akhir sesuai setelah banyak transaksi.

## Fase 10. Dokumentasi & Persiapan Presentasi

- [x] Lengkapi `README.md` (prasyarat, instalasi, `.env`, migrasi, seeder, menjalankan server, menjalankan tes, akun demo).
- [x] Pastikan keenam dokumen di `markdown/` sinkron dengan implementasi akhir.
- [x] Hapus kode mati, debug, dan file yang tidak dipakai. (Scan tidak menemukan kode mati yang jelas untuk dihapus.)
- [x] Isi `CODE_REVIEW.md` (self-review) dan perbaiki temuan Critical/High. (Tidak ada temuan Critical/High.)
- [x] Siapkan skenario demo **non happy path**: HP-01 (rollback 5 barang), HP-02 dan HP-03 (konkurensi), bukti stok tidak minus.
- [x] Siapkan bukti: output skrip konkurensi, isi tabel `stock_movements`, dan tampilan error 409 di UI. (Screenshot UI tetap menunggu pemilik.)

## Fase 11. Peningkatan Lanjutan

### 11A. Idempotency Key pada Checkout

- [x] Buat migrasi dan model `idempotency_keys` dengan FK, UNIQUE, dan CHECK sesuai ketentuan Fase 11A.
- [x] Buat `IdempotencyRepository` untuk claim, find, dan attach order.
- [x] Integrasikan idempotency key ke `OrderService`, `CheckoutRequest`, handler error, dan `OrderController`.
- [x] Pastikan replay sukses mengembalikan order asli tanpa perubahan stok.
- [x] Pastikan key sama dengan payload berbeda menghasilkan `IDEMPOTENCY_KEY_MISMATCH`.
- [x] Tambahkan dukungan CORS untuk `Idempotency-Key` dan `Idempotent-Replayed`.
- [x] Tambahkan hook dan utilitas idempotency key pada frontend tanpa dependency baru.
- [x] Integrasikan key pada `PosPage` dan `CatalogPage`, termasuk retry `NETWORK_ERROR`.
- [x] Tambahkan tes feature untuk replay, mismatch, pengguna berbeda, rollback, fingerprint kanonik, validasi key, dan constraint database.
- [x] Tambahkan HP-09 dan HP-10 ke skrip konkurensi.
- [x] Jalankan seluruh tes lama dan baru, lalu uji kontrol negatif HP-09.
- [x] Simpan bukti curl dan konkurensi idempotency di `evidence/`.

### 11B. Rebranding, Tema Merah, dan Pembersihan Data

- [x] Rebrand teks terlihat pengguna dan dokumen menjadi "Kudakan Koperasi".
- [x] Ganti tema merek hijau menjadi merah tua dengan custom properties dan kontras aksesibel.
- [x] Pastikan warna sukses, error, dan peringatan tetap berbeda secara semantik.
- [x] Ubah `DatabaseSeeder` agar hanya membuat 5 akun tanpa barang atau mutasi.
- [x] Ganti `ItemSeeder` menjadi `HorseItemSeeder` opsional dengan 10 barang bertema kuda.
- [x] Perbarui tes seeder untuk default seed dan `HorseItemSeeder`.
- [x] Verifikasi test, lint, build, grep merek/warna, kontras, dan seeder database test.
- [x] Bersihkan data database development paling akhir sesuai aturan keselamatan `ketentuan.md`.

### 11C. Docker Compose

- [x] Buat `Dockerfile` backend.
- [x] Buat `Dockerfile` frontend.
- [x] Buat `docker-compose.yml` dengan PostgreSQL ber-volume.
- [x] Tambahkan entrypoint, init database test, Nginx SPA, environment example, ignore files, dan pengaman tes database.
- [x] Dokumentasikan perintah satu langkah di README.
- [ ] Uji instalasi dan aplikasi dari nol.

### 11D. Uji Otomatis UI dan Tangkapan Layar

- [x] Cek kelayakan Playwright dan Chromium headless.
- [x] Tambahkan paket mandiri `e2e/` dengan server dan database terisolasi.
- [x] Uji brand, tema, autentikasi, akses role, admin, kasir, anggota, dan riwayat.
- [x] Uji HP-01 UI, klik ganda, retry jaringan idempoten, dan emulasi cetak.
- [x] Jalankan seluruh uji Playwright dua kali dengan 14 tes lulus setiap run.
- [x] Isi bukti tangkapan layar otomatis pada `evidence/screenshots/`.
- [x] Pastikan database dev dan test tidak dipakai oleh runner E2E.

## Fase 12. Pemisahan Halaman Login per Role

- [x] Ubah `/login` menjadi halaman pemilih role (tiga pilihan: Anggota, Kasir, Admin).
- [x] Buat rute `/login/member`, `/login/cashier`, dan `/login/admin` dengan satu komponen login yang menerima prop role (judul dan teks menyesuaikan role).
- [x] Tautan registrasi hanya tampil di halaman login Anggota.
- [x] Tolak login bila role akun tidak sesuai halaman: cabut token, jangan simpan sesi, tampilkan pesan jelas.
- [x] Pertahankan parameter `next`, redirect 401, `GuestRoute`, dan beranda per role pada rute baru.
- [x] Perbarui uji E2E untuk login, lalu tambah uji pemilih role dan uji login dengan role salah. Hasil stabil pada dua run berturut-turut.
- [x] Perbarui tangkapan layar halaman login di `evidence/screenshots/`.
- [x] Perbarui `README.md`, `DESIGN.md` (tabel halaman dan log perubahan), dan `ARCHITECTURE.md` (pohon file dan rute).
- [x] Verifikasi: lint, build, E2E, dan pemeriksaan manual ketiga halaman login.

## Fase 13. Gambar Barang dan Tampilan Kartu pada Katalog Anggota

- [x] Migrasi: kolom `image_path` (nullable) pada `items`; `migrate:rollback` dan `migrate:fresh --seed` tetap bersih.
- [x] Endpoint `POST /api/items/{id}/image` (multipart, ADMIN) dan `DELETE /api/items/{id}/image` (ADMIN): hanya jpg/jpeg/png/webp, maksimal 2 MB, SVG ditolak, nama file acak, gambar lama dihapus saat diganti.
- [x] `ItemResource` menambah `image_url` (nullable, path relatif `/storage/...`); frontend membangun URL absolut dari origin API.
- [x] Penyimpanan: disk `public` dan `storage:link`; berkas unggahan tidak masuk git; Docker: volume permanen untuk unggahan dan `storage:link` di entrypoint; batas upload PHP disesuaikan.
- [x] Tes backend: unggah valid (jpg/png/webp), tipe dan ukuran salah ditolak, SVG ditolak, 401/403/404, ganti dan hapus menghapus berkas, `image_url` muncul di daftar barang; seluruh tes lama tetap lulus tanpa diubah.
- [x] Admin: kolom thumbnail pada tabel, unggah/ganti/hapus gambar di form ubah, unggah saat tambah barang (dua langkah dengan penanganan gagal sebagian), pratinjau sebelum unggah.
- [x] Katalog anggota: grid kartu (gambar 1:1, nama maksimal 2 baris, harga, badge stok, tombol tambah), placeholder 1:1 bila tanpa gambar, kartu "Habis" nonaktif, pencarian tetap berfungsi, POS tidak berubah.
- [x] Gambar selalu 1:1 dan memenuhi kotak (`aspect-ratio: 1 / 1`, `object-fit: fill`, boleh tampak gepeng), dengan `alt` dan `loading="lazy"`.
- [x] Uji E2E: unggah gambar, kartu 1:1 terukur, placeholder, kartu habis, tambah ke keranjang dari kartu; stabil pada dua run; E2E membersihkan berkas unggahannya.
- [x] Perbarui tangkapan layar katalog dan tambah tangkapan unggah gambar di `evidence/screenshots/`.
- [x] Perbarui dokumen: REQUIREMENTS, PRD (hapus "upload gambar" dari luar ruang lingkup), ARCHITECTURE, RULES (aturan unggah file), DESIGN (spesifikasi kartu), CODE_REVIEW, README.
- [x] Verifikasi manual: unggah gambar lebar, tinggi, dan kecil; cek tampilan ponsel; Docker dengan volume unggahan.

## Fase 14. Kembali ke Satu Halaman Login dan Satu Sesi per Tab

- [x] Diagnosis: laporkan cara sesi disimpan sekarang dan penyebab dua akun tidak bisa aktif bersamaan.
- [x] `/login` kembali menjadi satu form untuk semua role, diarahkan ke beranda sesuai role setelah masuk; tautan Daftar anggota tetap ada.
- [x] Hapus pemilih role, rute `/login/*`, dan pengecekan "role tidak sesuai halaman" (rute lama diarahkan ke `/login`, tanpa kode mati).
- [x] Sesi hanya di `sessionStorage` dengan satu kunci (`koperasi_token`), tanpa penyimpanan lintas tab.
- [x] Uji E2E: login satu halaman untuk tiap role dan dua konteks atau tab dengan akun berbeda aktif bersamaan; stabil pada dua run berturut-turut.
- [x] Perbarui tangkapan layar login, `README.md`, `DESIGN.md`, dan `ARCHITECTURE.md`.

## Fase 15. Hapus Barang (Arsip)

- [x] Migrasi: kolom `deleted_at` pada `items`; ganti `UNIQUE(sku)` menjadi unique parsial (`WHERE deleted_at IS NULL`); `migrate:rollback` dan `migrate:fresh --seed` tetap bersih.
- [x] Model `Item` memakai soft delete; validasi SKU unik mengabaikan barang terarsip.
- [x] Endpoint `DELETE /api/items/{id}` (ADMIN): dalam transaksi, kunci baris, tolak bila stok > 0 (409 `ITEM_HAS_STOCK`), selain itu arsipkan dan hapus berkas gambar.
- [x] Barang terarsip tidak muncul di daftar, detail, restock, opname, mutasi, dan checkout (404), tetapi struk, riwayat, dan laporan tetap menampilkannya.
- [x] Tes backend: hapus stok 0 sukses, stok > 0 ditolak, barang dengan riwayat transaksi tetap terbaca di struk dan laporan, 401/403/404, hapus dua kali 404, checkout dengan barang terhapus 404 tanpa perubahan, SKU bisa dipakai ulang, ledger konsisten; seluruh tes lama lulus tanpa diubah.
- [x] Skrip konkurensi: skenario HP-11 (pembelian paralel melawan percobaan hapus), stabil dua run berturut-turut.
- [x] Admin: tombol Hapus, dialog konfirmasi, pesan jelas bila stok > 0 dengan arahan ke menu Stok, daftar diperbarui setelah berhasil.
- [x] Uji E2E: hapus barang berstok 0, tolak barang berstok > 0, barang hilang dari katalog dan POS, struk lama tetap terbuka; stabil dua run.
- [x] Perbarui tangkapan layar, REQUIREMENTS, PRD (hapus dari luar ruang lingkup, tambah aturan baru), ARCHITECTURE, RULES, DESIGN, CODE_REVIEW, README.
- [x] Verifikasi manual: hapus barang kosong, coba hapus barang berstok, lihat struk lama dan laporan.

## Fase 16. Bouncing GIF pada panel admin

- [x] Tambahkan `BouncingBackdrop` dengan daftar GIF otomatis dari
  `frontend/src/assets/bouncing/` memakai `import.meta.glob` eager dan `?url`.
- [x] Gerakkan satu GIF dengan `requestAnimationFrame`, delta waktu terbatas,
  batas viewport, pantulan sudut, preload GIF berikutnya, dan atribut indeks uji.
- [x] Render efek hanya untuk ADMIN, letakkan di belakang UI, dukung layar kecil,
  cetak, `prefers-reduced-motion`, serta tanpa efek bila GIF kurang dari dua.
- [x] Pastikan efek permanen tanpa tombol, state toggle, atau penyimpanan preferensi.
- [x] Laporkan ukuran setiap GIF tanpa mengubah, mengompres, atau mengganti nama.
- [x] Tambahkan E2E role, gerak, pantulan, aksesibilitas, toggle, refresh, dan
  reduced-motion; matikan efek pada spesifikasi lama.
- [x] Perbarui bukti screenshot, dokumentasi desain, dan struktur frontend.
- [x] Jalankan lint, build, E2E dua kali pada `smart_koperasi_e2e`, dan rebuild image.

## Fase 17. Latar Padang Rumput dengan Kuda Animasi pada Panel Anggota

- [x] Inventarisasi aset di `frontend/src/assets/member-meadow/` (latar dan `horses/`): jumlah, format, ukuran berkas dan dimensi, margin transparan di bawah gambar kuda; laporkan tanpa mengubah aset.
- [x] Komponen `MemberMeadow` dirender di layout hanya untuk role MEMBER: latar gambar pemilik, lapisan tetap di belakang konten, tidak bisa diklik.
- [x] 13 kuda dengan satu loop animasi bersama; setiap kuda punya mesin keadaan sendiri (idle, jalan, salto) dan arah awal acak.
- [x] Idle: diam di satu titik dengan goyangan yang mendistorsi proporsi (skala X dan Y tidak seragam, sedikit skew), titik anchor di kaki.
- [x] Jalan: berpindah ke titik acak di area rumput, dengan lompatan kecil, rotasi bergoyang, peregangan dan penyusutan saat mendarat; arah gambar mengikuti arah jalan (asli menghadap kiri).
- [x] Salto: satu kuda acak setiap 10 detik, memutar 360 derajat ke kiri atau kanan secara acak di udara.
- [x] Kedalaman (ukuran dan urutan tumpuk menurut posisi vertikal) dan bayangan lembut di bawah kaki yang mengikuti lompatan.
- [x] Rumput depan bergoyang dari CSS; ukuran kuda dibatasi agar tidak terlalu besar atau kecil.
- [x] Hormati reduced motion (tanpa gerak, tata letak tetap), sembunyikan saat cetak, jeda saat tab tidak aktif, tanpa dependensi baru.
- [x] Uji E2E (13 kuda untuk anggota saja, keadaan berganti, interval salto, arah menghadap sesuai gerak, anchor kaki, tidak menghalangi klik, reduced motion); stabil dua run; tangkapan layar.
- [x] Perbarui DESIGN.md, ARCHITECTURE.md, README, dan log perubahan desain.
- [ ] Verifikasi manual: kesan "hidup", keterbacaan konten, performa di laptop dan ponsel.



### 18A. Fondasi adegan
- [x] Inventarisasi: versi React dan Vite, struktur halaman login, ukuran bundel awal (gzip), uji E2E login yang bergantung pada tata letak.
- [x] Tambah satu dependensi `three` (versi persis, bukan rentang), `npm audit` tanpa temuan tinggi; tanpa dependensi lain.
- [x] Tata letak login: form di sisi kiri, adegan di kanan dan tengah, responsif (ponsel: form di tengah, adegan diredupkan).
- [x] Komponen adegan dimuat lazy (three tidak masuk bundel awal), tampil bertahap setelah siap.
- [x] Pulau low-poly dari kode mengikuti referensi: bentuk organik, lapisan tanah dan rumput, pantai pasir, tebing batu.
- [x] Lintasan loop tertutup (batu dan alas pasir) di pulau, dengan kurva yang diekspor untuk kuda pada 18C.
- [x] Air bergerak (riak, kilau, buih di tepi pantai), langit gradasi, cahaya matahari, bayangan lembut, kabut halus.
- [x] Kamera sudut isometrik-miring, melayang sangat pelan dan parallax mouse kecil.
- [x] Cadangan: tanpa WebGL atau context hilang memakai gambar atau gradasi; reduced motion merender satu bingkai; jeda saat tab tidak aktif; pembersihan sumber daya saat dilepas.
- [x] Uji E2E (tata letak, kanvas, cadangan, tanpa galat konsol), stabil dua run; tangkapan layar.
- [x] Dokumen: DESIGN.md, ARCHITECTURE.md, README, CODE_REVIEW.md.

### 18B. Alam hidup (setelah 18A ditinjau pemilik)
- [ ] Pohon, rumput, rumah, sungai dengan air terjun, jembatan, pagar, batu; angin menggoyang pohon dan rumput; daun beterbangan; awan bergerak dengan bayangan; matahari dengan pendar.

### 18C. Balapan tiga kuda
- [ ] Tiga kuda chibi 3D (warna dan corak berbeda) berlari mengelilingi pulau di lintasan, balapan dengan posisi terdepan bergantian.

### 18D. Penyempurnaan
- [ ] Elemen tambahan terpilih, penyetelan performa, uji E2E lengkap, bukti, dokumen.

## Definition of Done

Pekerjaan dianggap selesai apabila:

1. Seluruh endpoint pada `REQUIREMENTS.md` tersedia dan sesuai role.
2. Seluruh acceptance criteria pada `PRD.md` terpenuhi.
3. Stok tidak pernah negatif, dari channel POS maupun ONLINE, termasuk di bawah beban paralel.
4. Checkout gagal tidak meninggalkan perubahan apa pun (All-or-Nothing terbukti oleh tes HP-01 dan HP-07).
5. Skenario HP-01 sampai HP-07 lulus dan dapat didemonstrasikan.
6. Klien React berfungsi untuk ketiga role dan menampilkan error stok dengan jelas.
7. Dokumen konteks lengkap di repository dan `README.md` memungkinkan orang lain menjalankan proyek.
