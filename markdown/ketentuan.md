# Ketentuan Fase 11D - Uji Otomatis UI (Playwright) dan Tangkapan Layar Otomatis

Instruksi rinci untuk fase yang sedang dikerjakan. File ini ditimpa setiap ganti fase atau sesi.

Sesi ini adalah **11D**, sesi terakhir peningkatan. Sesi 11A sampai 11C selesai (verifikasi runtime Docker di 11C belum teruji karena Docker tidak tersedia di lingkungan opencode, itu dikerjakan pemilik).

Tujuan: uji otomatis di browser sungguhan yang membuktikan alur UI per role, termasuk skenario non-happy-path (rebut stok, klik ganda, jaringan putus lalu retry idempoten), sekaligus menghasilkan tangkapan layar bukti ke `evidence/screenshots/`.

## IZIN PEMILIK PROYEK

Pemilik menyatakan uji otomatis oleh opencode diperbolehkan. Yang BOLEH pada sesi ini: memasang Playwright dan browsernya sebagai dependensi pengembangan, menjalankan browser headless, menjalankan server backend dan frontend uji pada port uji, dan membuat serta mereset database **`smart_koperasi_e2e`**. Yang TIDAK boleh: menulis ke database `smart_koperasi` (dev, harus tetap kosong sesuai permintaan pemilik) atau `smart_koperasi_test`, menghentikan proses milik pemilik, atau mengubah logika aplikasi.

Kerjakan HANYA 11D. Jangan mengubah logika bisnis, transaksi, atau API. Perubahan hanya berupa paket uji `e2e/`, konfigurasi, `.gitignore`, bukti, dan dokumen. Jika tampil bug aplikasi saat uji, LAPORKAN (jangan memperbaiki diam-diam dengan mengubah uji agar lolos). Perbaikan kode hanya untuk temuan yang jelas-jelas bug, di commit `fix(...)` terpisah dengan tes pembuktinya, dan hanya setelah dilaporkan.

Bagian dokumen yang relevan: `RULES.md` bagian 4 (frontend), 6, 7. `PRD.md` bagian 3 dan 4. `ARCHITECTURE.md` bagian 3 (Client) dan 4.

Jika isi file ini bertentangan dengan dokumen di `markdown/`, hentikan pekerjaan dan tanyakan dulu.

## LANGKAH AWAL

1. Commit TERPISAH perubahan milik pemilik proyek (`markdown/ketentuan.md`) dengan pesan `docs: update phase instructions`. Jangan mengubah isinya.
2. Pastikan `php artisan test`, `npm run lint`, `npm run build` lulus.
3. **Cek kelayakan Playwright di lingkungan ini**, laporkan hasil nyata: versi Node, apakah `npx playwright install chromium` berhasil, dan apakah Chromium headless dapat diluncurkan (pustaka sistem yang dibutuhkan ada). Jika TIDAK bisa (tanpa jaringan, pustaka sistem hilang, izin kurang), JANGAN mengarang bukti: tulis berkas uji seperti dirancang, tandai "BELUM TERUJI" untuk semua yang tidak bisa dijalankan, jangan mencentang kotak yang membutuhkan browser berjalan, dan jelaskan langkah yang harus dijalankan pemilik.
4. Cek akses database: catat host, port, dan pengguna dari konfigurasi backend, dan apakah pengguna itu boleh membuat database (`CREATEDB`). Jika tidak boleh, laporkan dan minta pemilik membuat `smart_koperasi_e2e`. Jangan memakai database lain sebagai pengganti.
5. Catat jumlah baris tabel bisnis di database dev `smart_koperasi` sebagai acuan awal (`items`, `orders`, `order_items`, `stock_movements`, `idempotency_keys`; seharusnya semua 0). Bandingkan lagi di akhir sesi.
6. Perbarui `TASKS.md` (perubahan dokumen ini DISETUJUI): isi kotak 11D dari tugas-tugas di bawah. Commit `docs: add phase 11d tasks`.

## KEPUTUSAN DESAIN (sudah ditetapkan, ikuti dan sebutkan di laporan)

### Lingkungan terisolasi
1. **Database khusus `smart_koperasi_e2e`** (dibuat bila belum ada). Skrip persiapan `e2e/scripts/prepare-db.sh` WAJIB menolak berjalan bila nama database tidak berakhiran `_e2e`. Skrip: buat database bila perlu, `migrate:fresh` (hanya pada database e2e, lewat override environment), jalankan `DatabaseSeeder` dan `HorseItemSeeder`, lalu `php artisan cache:clear` (agar pembatas login bersih). Kata sandi uji **dibuat acak setiap run** (misalnya `openssl rand -hex 8`), diteruskan lewat environment `E2E_PASSWORD` dan `SEED_DEFAULT_PASSWORD`, TIDAK pernah ditulis ke berkas atau bukti.
2. **Server uji terpisah dari server pemilik:** backend `php artisan serve --host=127.0.0.1 --port=${E2E_BACKEND_PORT:-8100} --no-reload` dengan `PHP_CLI_SERVER_WORKERS=4`, environment backend diarahkan ke `smart_koperasi_e2e`, `FRONTEND_URL=http://localhost:${E2E_FRONTEND_PORT:-5183}`. Frontend: `vite build --outDir dist-e2e` dengan `VITE_API_BASE_URL=http://localhost:${E2E_BACKEND_PORT}/api`, lalu `vite preview --outDir dist-e2e --port ${E2E_FRONTEND_PORT} --strictPort`. Tidak memakai port 8000 dan 5173. Server dijalankan lewat `webServer` Playwright dan dihentikan otomatis di akhir.
3. **Paket mandiri `e2e/`** dengan `package.json` sendiri (jangan menambah dependensi ke `frontend/`). Bahasa JavaScript (modul ES), tanpa TypeScript. Dependensi: `@playwright/test` saja. `.gitignore`: `e2e/node_modules`, `e2e/test-results`, `e2e/playwright-report`, `frontend/dist-e2e`.

### Perilaku uji
4. **Serial dan deterministik:** `workers: 1`, `fullyParallel: false`, `retries: 0` (kegagalan tidak boleh disembunyikan oleh retry), proyek browser Chromium desktop 1366x768. Satu spesifikasi tangkapan layar kecil tambahan memakai viewport ponsel 390x844 (login, katalog, kasir).
5. **Pembatas login (5 per menit per email dan IP):** login lewat UI HANYA di tes yang menguji login itu sendiri, dan tidak lebih dari 2 percobaan per email per run (gunakan `cashier2@example.test`, `member2@example.test`, dan email tak terdaftar untuk uji sandi salah). Tes lain memperoleh token lewat API SEKALI per role di persiapan global (3 login) dan menyuntikkannya ke `sessionStorage` (`koperasi_token`) lewat `context.addInitScript` sebelum navigasi.
6. **Data uji dibuat lewat API** (`e2e/support/api.js`: login, createItem, restock, checkout, getItem, listOrders, report). Setiap tes yang menyentuh stok membuat barang sendiri dengan SKU unik per run (misalnya `E2E-<runId>-<nama>`) agar tidak saling mengganggu. Data dasar `HorseItemSeeder` dipakai untuk tangkapan layar yang rapi.
7. **Selector berbasis peran dan label** (`getByRole`, `getByLabel`, teks terlihat). Bila perlu atribut tambahan, gunakan `data-testid` dan laporkan daftarnya (itu satu-satunya perubahan frontend yang diizinkan, tanpa mengubah perilaku).
8. **Deteksi galat peramban:** setiap tes gagal bila ada `pageerror` (pengecualian tak tertangkap) atau pesan konsol yang memuat "CORS" atau "Access-Control". Tes jaringan putus (nomor 12) boleh mengabaikan galat jaringan yang disengaja.
9. **Konten bukti tanpa rahasia:** jangan mengetik atau menampilkan kata sandi di tangkapan layar (ambil tangkapan halaman login SEBELUM mengisi). Token tidak muncul di UI.

## FASE 11D

### Berkas
`e2e/package.json`, `e2e/playwright.config.js`, `e2e/scripts/prepare-db.sh`, `e2e/support/api.js`, `e2e/support/session.js` (penyuntik token), `e2e/tests/*.spec.js`, serta pembaruan `.gitignore`, `README.md`, dan dokumen di bawah.

### Skenario uji (semua wajib)
**A. Merek dan tema**
- Judul tab dan judul halaman login memuat "Kudakan Koperasi".
- Variabel CSS `--color-primary` (dibaca lewat `getComputedStyle`) bernilai `#b91c1c` dan tombol utama memakai warna itu.
- Panel error memuat teks "Gagal:" dan warna latarnya berbeda dari tombol utama. Panel sukses tetap bernuansa hijau (periksa latar atau garis tepi hijau).

**B. Autentikasi dan akses**
- Login UI sebagai kasir (`cashier2`) menuju `/pos`, menu sesuai role. Muat ulang halaman, sesi tetap. Keluar, lalu `/pos` mengarah ke `/login`.
- Sandi salah (email tak terdaftar) menampilkan "Email atau password salah."
- Registrasi anggota baru lewat UI (email unik) berakhir di `/catalog`.
- Penjaga rute: kasir ke `/admin/items`, anggota ke `/pos`, admin ke `/pos` menampilkan "Anda tidak memiliki akses".

**C. Admin**
- Tambah barang (stok awal 10) muncul di tabel. SKU duplikat menampilkan error di kolom SKU dan isi form tetap. Ubah barang: stok read-only dan nama berubah.
- Restock +5 menaikkan stok dan menambah baris riwayat bertipe Restock. Opname ke angka berbeda memunculkan dialog konfirmasi (terima dialog di tes) dan menambah baris Stock Opname. Opname ke angka sama menampilkan "Stok sudah sesuai" dan tidak menambah riwayat.
- Laporan: buat dua order lewat API dengan total diketahui, bandingkan laporan hari ini sebelum dan sesudah (selisih harus sama dengan order yang dibuat, jangan mengandalkan angka absolut karena tes lain juga membuat order).

**D. Kasir (POS)**
- Checkout tunai sukses: panel hasil menampilkan total dan kembalian dari server, stok di daftar berkurang (verifikasi lewat API), struk menampilkan item dan total. Emulasi media cetak (`page.emulateMedia({ media: "print" })`) menyembunyikan header, navigasi, dan tombol.
- Uang kurang: pesan penolakan server tampil dan keranjang tetap.
- **HP-01 di UI:** kasir mengisi keranjang dengan barang X (stok kecil) dan Y. Sebelum Checkout, anggota (lewat API) menghabiskan stok X. Klik Checkout: panel 409 mendaftar X (diminta, tersedia 0), keranjang tetap utuh, stok Y tidak berubah (verifikasi API). Tambahkan varian dengan DUA barang yang kurang: keduanya terdaftar.
- **Klik ganda:** klik Checkout dua kali sangat cepat. Hitung request `POST /api/orders` lewat `page.route` atau `page.on("request")` (harus tepat 1) dan jumlah order milik kasir bertambah tepat 1.
- **Jaringan putus lalu retry idempoten:** pada percobaan pertama, handler `page.route("**/api/orders", ...)` memanggil `route.fetch()` (request benar-benar sampai ke server dan order tercatat) lalu `route.abort("failed")` sehingga UI menerima galat jaringan. Periksa: pesan koneksi terputus tampil dan keranjang utuh. Hapus handler, klik Checkout lagi tanpa mengubah keranjang: panel sukses tampil dengan catatan "sudah tercatat sebelumnya", header `Idempotency-Key` pada kedua request SAMA, jumlah order bertambah tepat 1, stok berkurang tepat sekali. Varian kedua: setelah galat jaringan, ubah jumlah di keranjang lalu Checkout, kunci pada request berikutnya BERBEDA.

**E. Anggota**
- Katalog tidak menawarkan pilihan tunai dan menampilkan catatan transfer. Pesan online sukses, stok berkurang, "Pesanan Saya" hanya memuat pesanan sendiri.
- Membuka URL struk milik anggota lain menampilkan "Transaksi tidak ditemukan".
- Skenario 409 pada alur anggota: pihak lain menghabiskan stok via API, anggota Checkout, panel 409 tampil dan keranjang utuh.

**F. Riwayat**
- Kasir melihat semua transaksi dengan kolom pelaku. Anggota hanya miliknya dan tanpa kolom pelaku.

### Tangkapan layar otomatis (ke `evidence/screenshots/`)
Nama deterministik dan berurutan, ditimpa setiap run. Minimal: `01-login.png`, `02-admin-items.png`, `03-admin-stock-movements.png`, `04-admin-report.png`, `05-pos-cart.png`, `06-pos-success.png`, `07-pos-409-shortage.png`, `08-receipt.png`, `09-receipt-print-emulation.png`, `10-catalog.png`, `11-member-success.png`, `12-orders-cashier.png`, `13-orders-member.png`, `14-pos-network-error.png`, `15-pos-idempotent-replay.png`, serta `mobile-01-login.png`, `mobile-02-catalog.png`, `mobile-03-pos.png`. Gunakan `fullPage` bila halamannya panjang. Pastikan tidak ada token atau kata sandi yang terlihat.

### Dokumen (perubahan dokumen ini DISETUJUI, hanya yang tercantum)
- `README.md`: bagian "Uji otomatis UI (Playwright)" berisi prasyarat, cara memasang (`npm ci` lalu `npx playwright install chromium`), cara menjalankan, penjelasan isolasi (database `_e2e`, port 8100 dan 5183) dan bahwa database dev tidak disentuh, serta variabel environment yang relevan (tanpa kata sandi).
- `RULES.md` bagian 7: tambah aturan bahwa uji UI hanya memakai database berakhiran `_e2e`, kata sandi acak per run, dan data bisnis tidak ditulis ke database dev atau test.
- `ARCHITECTURE.md` bagian 4: tambahkan pohon `e2e/` dan `evidence/screenshots/`.
- `CODE_REVIEW.md`: ubah batasan "tidak ada uji otomatis komponen UI" menjadi status terbaru (ada uji E2E, tanpa uji komponen unit), tambahkan batasan (satu browser, dijalankan lokal, belum di CI).
- `evidence/README.md`: daftar tangkapan layar dan cara tiap file dihasilkan.
- `TASKS.md`: kotak 11D yang terverifikasi.

## VERIFIKASI (sertakan perintah dan output asli di laporan)

Jika Playwright tidak dapat dijalankan (langkah awal nomor 3), tulis "BELUM TERUJI" untuk bagian yang bergantung browser.

1. `npm ci` dan `npx playwright install chromium` berhasil (tampilkan keluaran ringkas).
2. `prepare-db.sh` menolak database bukan `_e2e` (tunjukkan percobaan dengan `smart_koperasi` ditolak SEBELUM menyentuh data) dan berhasil pada `smart_koperasi_e2e`.
3. Jalankan seluruh uji dan tampilkan daftar hasil per tes (`--reporter=list`), total lulus dan gagal, dan durasi. Jalankan **DUA kali berturut-turut** (siapkan ulang database di antaranya) untuk menunjukkan hasil stabil.
4. Bukti uji mampu mendeteksi kegagalan (kontrol negatif UI): pada branch sementara `tmp/negative-control-ui` (JANGAN di-commit ke branch utama), ubah sementara satu perilaku (misalnya hapus penjaga klik ganda di `PosPage` atau ganti teks "Gagal:" pada panel error), jalankan tes terkait, dan tunjukkan uji GAGAL. Lalu kembali ke branch utama, hapus branch sementara, tunjukkan `git status` bersih dan `git diff main` kosong.
5. Daftar tangkapan layar yang dihasilkan (`ls -la evidence/screenshots`), dan periksa beberapa di antaranya (lihat berkas gambar) untuk memastikan tema merah, nama "Kudakan Koperasi", dan tidak ada kata sandi atau token terlihat. Laporkan temuan visual yang tampak janggal (tata letak rusak, teks terpotong, kontras buruk).
6. Pemeriksaan rahasia: `grep -rniE "token|password|bearer|secret" evidence/ e2e --include="*.js" --include="*.md" --include="*.sh" --include="*.json" -l` (kecuali `node_modules`) tidak menunjukkan nilai rahasia sebenarnya. Jelaskan setiap berkas yang muncul (misalnya nama variabel yang sah).
7. **Database dev tidak tersentuh:** tampilkan lagi jumlah baris tabel bisnis di `smart_koperasi` (harus sama seperti langkah awal nomor 5, yaitu 0), dan bahwa `smart_koperasi_test` tidak dipakai uji E2E.
8. `php artisan test`, `npm run lint`, `npm run build` tetap lulus (jumlah tes sama seperti sebelumnya, 95).
9. Server uji berhenti sesudah uji (port 8100 dan 5183 bebas) dan server milik pemilik tidak terganggu.
10. Daftar semua bug aplikasi atau keanehan UI yang ditemukan uji, jika ada, beserta tingkat keparahan. Bila tidak ada, nyatakan eksplisit.

## PENUTUP

Jangan menambah fitur atau endpoint. Setelah selesai:

1. Centang kotak 11D di `TASKS.md` yang benar-benar terverifikasi (yang bergantung browser hanya bila memang teruji).
2. Commit terpisah: `test(e2e): add playwright ui tests (phase 11d)`, `docs: add e2e usage`, dan `docs: add ui screenshots evidence` bila ada.
3. Laporkan ringkasan, keputusan, asumsi, seluruh output verifikasi, bagian yang BELUM teruji, temuan bug, dan hal yang diragukan.
