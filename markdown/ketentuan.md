# Ketentuan Fase 11A - Idempotency Key pada Checkout

Instruksi rinci untuk fase yang sedang dikerjakan. File ini ditimpa setiap ganti fase atau sesi.

Fase 11 adalah peningkatan setelah seluruh Fase 1-10 selesai, dipecah dua sesi:

- **11A (sesi ini):** idempotency key pada `POST /api/orders` (backend, frontend, tes, bukti konkurensi).
- 11B: Docker Compose (dikerjakan nanti, JANGAN dikerjakan sekarang).

Tujuan 11A: **klik ganda, retry setelah jaringan putus, atau request ganda yang lolos dari UI tidak boleh membuat transaksi ganda**. Ini menyentuh inti checkout, jadi semua aturan transaksi di `RULES.md` bagian 2 tetap berlaku penuh dan seluruh tes yang sudah ada harus tetap lulus TANPA diubah.

Bagian dokumen yang relevan: `REQUIREMENTS.md` bagian 4, 5.4, 7, 8. `PRD.md` bagian 1, 3.1, 3.2, 4. `ARCHITECTURE.md` bagian 6.1, 9. `RULES.md` bagian 2, 3, 7.

Jika isi file ini bertentangan dengan dokumen di `markdown/`, hentikan pekerjaan dan tanyakan dulu.

## LANGKAH AWAL

1. Commit TERPISAH perubahan milik pemilik proyek (`markdown/ketentuan.md`) dengan pesan `docs: update phase instructions`. Jangan mengubah isinya.
2. Pastikan `php artisan test`, `npm run lint`, `npm run build` lulus.
3. Laporkan isi `backend/config/cors.php` yang relevan (`allowed_headers`, `exposed_headers`, `allowed_origins`). Browser hanya boleh mengirim header `Idempotency-Key` bila diizinkan, dan hanya boleh membaca header `Idempotent-Replayed` bila diekspos.
4. Tambahkan bagian **Fase 11** di `markdown/TASKS.md` (perubahan dokumen ini DISETUJUI): sub-bagian 11A berisi tugas-tugas di bawah dalam bentuk kotak `[ ]`, dan 11B berisi tugas Docker Compose (kotak kosong, ringkas: `Dockerfile` backend, `Dockerfile` frontend, `docker-compose.yml` dengan PostgreSQL ber-volume, perintah satu langkah, README, uji dari nol). Commit `docs: add phase 11 tasks`.

## KEPUTUSAN DESAIN (sudah ditetapkan, ikuti dan sebutkan di laporan)

1. **Header, opsional di API.** Klien mengirim `Idempotency-Key: <nilai>` pada `POST /api/orders`. Tanpa header, checkout berjalan persis seperti sekarang (kompatibel mundur). Frontend SELALU mengirimnya.
2. **Format nilai:** 16 sampai 64 karakter dari `A-Z a-z 0-9 _ -` (UUID v4 memenuhi). Format salah => 422 `VALIDATION_ERROR` dengan `details.idempotency_key`. Hanya header yang dipakai; field `idempotency_key` di body diabaikan.
3. **Cakupan per pengguna:** unik pada pasangan (`user_id`, `key`). Pengguna berbeda dengan key sama tidak saling mempengaruhi.
4. **Sidik jari permintaan (`request_hash`):** SHA-256 dari bentuk kanonik payload: `payment_method`, `amount_paid` (hanya bila CASH, dinormalkan ke integer), dan `items` yang SUDAH digabung per `item_id` dan diurutkan `item_id` menaik (`[{item_id, quantity}]`). Karena itu urutan baris dan baris duplikat tidak mengubah sidik jari. Channel tidak ikut (diturunkan dari role dan sudah tercakup per pengguna).
5. **Hasil yang disimpan hanya yang SUKSES.** Kegagalan (409, 404, 422, atau error lain) tidak menyimpan apa pun, sehingga mengulang dengan key yang sama setelah stok tersedia akan dieksekusi ulang secara normal.
6. **Replay:** key sama + sidik jari sama setelah transaksi sukses => kembalikan order ASLI (tanpa menghitung ulang, tanpa mengubah stok) dengan HTTP **201**, badan identik dengan respons pertama, ditambah header `Idempotent-Replayed: true`. Respons pertama tidak memiliki header itu.
7. **Key sama dengan sidik jari berbeda** => **422** dengan `error.code = "IDEMPOTENCY_KEY_MISMATCH"`, pesan Indonesia (misalnya "Idempotency key sudah dipakai untuk permintaan yang berbeda."). Tidak ada perubahan data.
8. **Atomik dan aman paralel (inti desain):** catatan key ditulis di dalam transaksi checkout yang SAMA, sebagai langkah PERTAMA di dalam callback transaksi, SEBELUM penguncian barang:
   - `insertOrIgnore` ke `idempotency_keys` (`INSERT ... ON CONFLICT (user_id, key) DO NOTHING`) mengembalikan jumlah baris.
   - Terbuat (1): lanjut checkout normal. Di akhir transaksi, isi `order_id` pada catatan itu.
   - Sudah ada (0): PostgreSQL menunggu transaksi lain yang memegang key itu selesai. Bila yang lain commit, baca catatan committed itu lalu terapkan keputusan nomor 6/7. Bila yang lain rollback (misalnya 409), `insertOrIgnore` akan berhasil dan checkout berjalan normal.
   - Karena catatan key dan order di-commit atau di-rollback bersama, tidak ada status "sedang diproses" yang bisa menggantung, dan satu key tidak mungkin menghasilkan dua order.
   - Karena key diklaim sebelum kunci barang, dua request dengan key sama tidak pernah saling menunggu sambil memegang kunci barang (tidak menambah risiko deadlock).
   - DILARANG menangkap `UniqueConstraintViolation` untuk logika ini (di PostgreSQL itu membuat transaksi aborted). Gunakan `insertOrIgnore`.
9. **Tanpa kedaluwarsa (TTL) pada fase ini.** Catatan disimpan selamanya. Catat sebagai batasan yang diketahui di `CODE_REVIEW.md`.
10. **Klien menghasilkan key per "niat checkout":** key baru dibuat saat checkout pertama. Key yang sama dipakai ulang HANYA bila percobaan sebelumnya berakhir `NETWORK_ERROR` (hasil tak pasti) dan payload tidak berubah. Setiap respons definitif dari server (sukses maupun 4xx/5xx yang membawa respons) atau perubahan keranjang/pembayaran membuat key berikutnya baru.

## FASE 11A

### Database
- Migrasi tabel `idempotency_keys`: `id`, `user_id` (FK -> users, RESTRICT), `key` VARCHAR(64), `request_hash` CHAR(64), `order_id` (FK -> orders, RESTRICT, nullable, UNIQUE), `created_at`. `UNIQUE(user_id, key)`. CHECK panjang `key` 16..64 dan `char_length(request_hash) = 64`.
- Jangan mengubah tabel yang sudah ada. Pastikan `migrate:rollback` dan `migrate:fresh --seed` tetap bersih.

### Backend
- `IdempotencyRepository` (lapisan Repository): `claim(userId, key, requestHash): bool` (via `insertOrIgnore`), `find(userId, key)`, `attachOrder(userId, key, orderId)`. Tanpa query di Service.
- `OrderService::checkout(User $user, array $payload, ?string $idempotencyKey = null)` mengembalikan objek hasil berisi `order` dan `replayed` (bool). Alur: bila ada key, hitung `request_hash` (keputusan nomor 4), buka `DB::transaction($callback, 3)`, `claim` sebagai langkah pertama (keputusan nomor 8), lalu ikuti alur 6.1 yang sudah ada tanpa perubahan logika di dalamnya, dan `attachOrder` sebelum commit. Cabang replay mengembalikan order dengan relasi `items` dan `user` yang sama seperti respons pertama.
- `IdempotencyKeyMismatchException` => 422 `IDEMPOTENCY_KEY_MISMATCH`, dipetakan di handler global yang sudah ada.
- `CheckoutRequest`: ambil header `Idempotency-Key`, validasi format (keputusan nomor 2). Tidak memakai rule `exists`.
- `OrderController::store`: kirim key ke service, selalu status 201, tambahkan header `Idempotent-Replayed: true` hanya saat `replayed`.
- `config/cors.php`: izinkan request header `Idempotency-Key` dan ekspos response header `Idempotent-Replayed` (tetap hanya origin klien yang dikonfigurasi).

### Frontend
- `utils/idempotency.js`: `generateIdempotencyKey()` memakai `crypto.randomUUID()` bila tersedia, dengan cadangan berbasis `crypto.getRandomValues` (hasilnya harus memenuhi format keputusan nomor 2). Tanpa dependency baru.
- `hooks/useIdempotencyKey.js`: menyimpan pasangan (key, tanda tangan payload). Menyediakan fungsi untuk mengambil key bagi payload tertentu (pakai ulang bila tanda tangan sama dan percobaan sebelumnya `NETWORK_ERROR`, selain itu buat baru) dan `reset()` pada respons definitif.
- `api/orders.js`: `checkout` menerima key dan mengirimnya lewat header `Idempotency-Key`, serta mengembalikan apakah respons adalah replay (baca header `Idempotent-Replayed`).
- `PosPage` dan `CatalogPage`: pakai hook di atas, ubah seperlunya saja (jangan merombak). Saat replay, panel sukses ditampilkan seperti biasa ditambah catatan kecil: "Transaksi ini sudah tercatat sebelumnya, tidak dihitung dua kali."
- Ganti pesan `NETWORK_ERROR` pada kedua halaman menjadi: "Koneksi terputus. Tekan Checkout lagi tanpa mengubah keranjang, transaksi tidak akan tercatat dua kali. Jika Anda mengubah keranjang, periksa halaman Transaksi dulu."

### Skrip konkurensi (`scripts/concurrency-test.mjs`)
Tambahkan skenario baru tanpa mengubah HP-02, HP-03, HP-04, HP-08:

- **HP-09 - key sama, paralel.** Barang stok 10. 10 request IDENTIK (key sama, payload sama, kuantitas 2) dikirim serentak oleh satu pengguna. Harapan: semua 10 respons sukses 201 dengan `order.id` yang SAMA, tepat 1 respons tanpa header `Idempotent-Replayed` dan 9 dengan header itu, stok akhir 8, tepat 1 mutasi `SALE_*`, tepat 1 order.
- **HP-10 - retry berurutan dan key dipakai ulang berbeda payload.** Kirim checkout dengan key K, lalu kirim ulang persis sama (replay, `order.id` sama, stok tidak berubah lagi). Lalu kirim key K dengan kuantitas berbeda: 422 `IDEMPOTENCY_KEY_MISMATCH`, stok tidak berubah.

Ronde default HP-09 = 5, HP-10 = 5 (dapat ditimpa `ROUNDS`). Aturan klasifikasi dan verifikasi akhir sama seperti skenario lain (stok akhir, jumlah mutasi, ledger).

### Dokumen (perubahan dokumen ini DISETUJUI, hanya yang tercantum)
- `REQUIREMENTS.md`: tabel `idempotency_keys` (bagian 4), perilaku header pada `POST /orders` (bagian 5.4), kode error `IDEMPOTENCY_KEY_MISMATCH` (bagian 8).
- `PRD.md`: BR-12 (satu key = paling banyak satu order; replay mengembalikan order asli), BR-13 (hanya hasil sukses disimpan), acceptance criteria baru pada bagian 3.1, serta baris HP-09 dan HP-10 pada bagian 4.
- `ARCHITECTURE.md` bagian 6.1: langkah 0 (klaim key di dalam transaksi sebelum kunci barang) beserta alasannya, dan pohon direktori diperbarui.
- `RULES.md` bagian 2: tambahkan aturan bahwa catatan idempotency ditulis di transaksi yang sama dan sebelum penguncian barang, hanya hasil sukses disimpan, dan dilarang menangkap `UniqueConstraintViolation` di dalam transaksi.
- `CODE_REVIEW.md`: hapus "tanpa idempotency key" dari batasan yang diterima, tambahkan "catatan idempotency tanpa TTL".
- `README.md`: satu paragraf pendek tentang header `Idempotency-Key`.

## TES (Feature, `smart_koperasi_test`)

Seluruh tes yang sudah ada harus lulus TANPA modifikasi. Tambahkan tes baru (file baru, misalnya `IdempotencyTest.php`), dan panggil `assertStockLedgerConsistent()` di tiap tes yang mengubah stok:

1. Tanpa header: checkout berjalan seperti semula, tidak ada baris di `idempotency_keys`.
2. Dengan key: percobaan pertama 201 tanpa header `Idempotent-Replayed`. Percobaan kedua identik: 201, `order.id` dan badan sama, header `Idempotent-Replayed: true`, stok berkurang SEKALI, jumlah `orders`, `order_items`, `stock_movements` hanya bertambah sekali.
3. Key sama dengan payload berbeda (kuantitas, item, metode pembayaran, atau `amount_paid` CASH) => 422 `IDEMPOTENCY_KEY_MISMATCH`, snapshot state tidak berubah.
4. Dua pengguna berbeda dengan key sama => dua order terpisah.
5. Kegagalan tidak disimpan: checkout dengan key yang berakhir 409 tidak membuat baris `idempotency_keys`. Setelah stok ditambah (restock), mengulang dengan key dan payload yang sama berhasil 201 sebagai eksekusi baru (tanpa header replay).
6. Kegagalan di tengah transaksi (ganti binding `StockMovementRepository` agar melempar exception) => rollback penuh termasuk catatan key. Setelah binding normal, mengulang dengan key yang sama berhasil.
7. Sidik jari kanonik: payload `[A x2, B x1]`, `[B x1, A x2]`, dan `[A x1, A x1, B x1]` dianggap identik (yang kedua dan ketiga berupa replay dari yang pertama).
8. Format key tidak valid (terlalu pendek, terlalu panjang, karakter terlarang) => 422 dengan `details.idempotency_key`, tanpa perubahan data. Field `idempotency_key` di body diabaikan.
9. Constraint database: `UNIQUE(user_id, key)` dan `UNIQUE(order_id)` benar-benar ditegakkan (uji insert langsung dalam transaksi bersarang/savepoint, harapkan `QueryException`).
10. Replay mengembalikan data order ASLI walaupun harga barang diubah setelahnya (BR-05).

## VERIFIKASI (sertakan perintah dan output asli di laporan)

1. `php artisan test` (seluruh tes lama dan baru), `npm run lint`, `npm run build` hijau.
2. Cek CORS dari origin klien untuk header baru dan tampilkan keluarannya:
   `curl -i -X OPTIONS http://localhost:8000/api/orders -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type,authorization,idempotency-key"`
   Harus memuat `Access-Control-Allow-Origin: http://localhost:5173` dan mengizinkan `idempotency-key`. Tampilkan juga bahwa respons `POST /orders` memuat `Access-Control-Expose-Headers` yang menyebut `Idempotent-Replayed`.
3. Dengan `curl`, tunjukkan: checkout dengan key (201), ulang identik (201 + header replay + `order.id` sama), key sama payload beda (422 `IDEMPOTENCY_KEY_MISMATCH`), dan stok setelahnya.
4. Jalankan skrip konkurensi LENGKAP (semua skenario lama + HP-09 + HP-10) pada server `PHP_CLI_SERVER_WORKERS=8 php artisan serve --no-reload`, DUA kali berturut-turut (jeda satu menit untuk pembatas login). Semua harus lolos.
5. **Uji kontrol negatif (WAJIB):** pada branch sementara `tmp/negative-control-idem` (JANGAN di-commit ke branch utama), matikan sementara pengecekan idempotency di service (misalnya selalu perlakukan `claim` sebagai berhasil). Jalankan HP-09. Harapan: skrip **GAGAL** (lebih dari satu order terbentuk, stok berkurang berkali-kali). Lalu kembali ke branch utama, hapus branch sementara, tunjukkan `git status` bersih dan `git diff main` kosong. Jika tetap lolos, uji tidak valid: perbaiki skrip.
6. Query konsistensi (semua harus 0 baris): empat query dari Fase 9, ditambah:
```sql
SELECT k.id FROM idempotency_keys k
LEFT JOIN orders o ON o.id = k.order_id
WHERE k.order_id IS NULL OR o.user_id <> k.user_id;
```
7. Simpan keluaran skrip (dua run) dan hasil `curl` ke `evidence/` (`idempotency-concurrency-run-1.txt`, `idempotency-concurrency-run-2.txt`, `idempotency-negative-control.txt`, `idempotency-curl-demo.txt`), periksa `grep -rniE "token|password|bearer|secret" evidence/` tidak menghasilkan temuan, perbarui `evidence/README.md`, dan commit `docs: add idempotency evidence`.
8. Laporkan perubahan nyata pada `PosPage` dan `CatalogPage` (diff ringkas). Pemeriksaan di browser dilakukan pemilik proyek.

## PENUTUP

Jangan mengerjakan Docker (11B), pagination, atau CI. Jangan menambah fitur lain (tanpa TTL, tanpa endpoint baru). Jangan mengubah tes lama. Setelah selesai:

1. Centang kotak 11A di `TASKS.md` yang terverifikasi.
2. Commit dengan pesan: `feat(order): add idempotency key to checkout (phase 11a)` (migrasi, backend, frontend, tes, skrip), `docs: sync idempotency docs`, dan `docs: add idempotency evidence`.
3. Laporkan ringkasan, keputusan, asumsi, seluruh output verifikasi, dan hal yang diragukan atau tidak sempat dikerjakan.