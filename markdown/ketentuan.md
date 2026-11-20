# Ketentuan Fase 11B - Rebranding "Kudakan Koperasi", Tema Merah, dan Pembersihan Data

Instruksi rinci untuk fase yang sedang dikerjakan. File ini ditimpa setiap ganti fase atau sesi.

Penomoran Fase 11 diperbarui. Sesi ini adalah **11B** (baru). Sesi berikutnya digeser:

- 11A: idempotency key (selesai, bukti masih dilengkapi di LANGKAH AWAL).
- **11B (sesi ini):** ubah nama menjadi "Kudakan Koperasi", ganti tema hijau menjadi merah, ubah data awal, dan kosongkan data uji di database development.
- 11C: Docker Compose (dikerjakan nanti, JANGAN sekarang).
- 11D: uji otomatis UI dan tangkapan layar (dikerjakan nanti, JANGAN sekarang).

Kerjakan HANYA 11B. Jangan mengubah logika bisnis, transaksi, atau API. Perubahan hanya pada tampilan, teks merek, data awal (seeder), dan dokumen.

Bagian dokumen yang relevan: `README.md`, seluruh dokumen di `markdown/` (judul dan contoh data), `RULES.md` bagian 4 dan 6, `ARCHITECTURE.md` bagian 4.

Jika isi file ini bertentangan dengan dokumen di `markdown/`, hentikan pekerjaan dan tanyakan dulu.

## LANGKAH AWAL

1. Commit TERPISAH perubahan milik pemilik proyek (`markdown/ketentuan.md`) dengan pesan `docs: update phase instructions`. Jangan mengubah isinya.
2. Pastikan `php artisan test`, `npm run lint`, `npm run build` lulus.
3. **Lengkapi bukti 11A yang belum dilaporkan.** Jangan mengubah kode. Tampilkan keluaran ASLI (bukan ringkasan):
   - `git log --oneline -12`, serta konfirmasi apakah commit `docs: update phase instructions` dan `docs: add phase 11 tasks` ada dan bagian Fase 11 sudah di `TASKS.md`.
   - Isi `backend/config/cors.php` (`allowed_headers`, `exposed_headers`) dan keluaran `curl` preflight `OPTIONS /api/orders` dengan `Access-Control-Request-Headers: content-type,authorization,idempotency-key`, plus header respons `POST /orders` yang memuat `Access-Control-Expose-Headers`.
   - Demo `curl`: checkout dengan `Idempotency-Key` (201), ulang identik (201 + `Idempotent-Replayed` + `order.id` sama), key sama dengan payload berbeda (422 `IDEMPOTENCY_KEY_MISMATCH`), dan stok sesudahnya.
   - Potongan kode `OrderService::checkout` (dari awal callback transaksi sampai `attachOrder`) dan `IdempotencyRepository::claim`, dengan nomor baris.
   - Baris hasil HP-09 dan HP-10 dari `evidence/idempotency-concurrency-run-1.txt` dan `run-2.txt`, serta isi `evidence/idempotency-negative-control.txt`.
   - Hasil lima query konsistensi (empat dari Fase 9 ditambah query `idempotency_keys`). Jalankan SEBELUM langkah penghapusan data di bawah, karena setelah itu tabel akan kosong.
   - Daftar nama 11 tes idempotency dan pemetaannya ke 10 butir TES di `ketentuan.md` Fase 11A (sebutkan butir yang digabung atau belum tercakup).
4. **Perbarui `TASKS.md`** (perubahan dokumen ini DISETUJUI): ubah bagian Fase 11 menjadi 11A (idempotency), 11B (sesi ini), 11C (Docker Compose, tugas dari rencana lama), 11D (uji otomatis UI dan tangkapan layar ke `evidence/screenshots/`). Kotak 11B diisi dari tugas-tugas di bawah. Commit `docs: renumber phase 11`.

## KEPUTUSAN DESAIN (sudah ditetapkan, ikuti dan sebutkan di laporan)

### Merek
1. **Nama baru: "Kudakan Koperasi".** Konsep: koperasi untuk kebutuhan kuda (pakan, perlengkapan berkuda, dan perawatan).
2. **Cakupan ganti nama = teks yang terlihat pengguna dan dokumen.** Ganti: judul tab (`<title>`), nama di header/navigasi, halaman login dan registrasi, nama koperasi pada struk, `APP_NAME` di `backend/.env.example`, deskripsi di `README.md`, serta judul dan deskripsi di dokumen `markdown/` dan `AGENTS.md` (judul saja di `AGENTS.md`).
3. **JANGAN diganti** (akan merusak konfigurasi atau riwayat): nama database `smart_koperasi` dan `smart_koperasi_test`, nama pengguna database, nama folder repositori, kunci `sessionStorage` (`koperasi_token`), awalan `order_code` (`KOP-`), domain email seeder (`@example.test`), isi `evidence/*` (catatan historis, tidak diubah), `markdown/ketentuan.md`, dan `markdown/prompt.txt`.
4. Cari semua kemunculan lama dengan `git grep -nIi "smart koperasi\|smart-koperasi\|smart_koperasi"` dan laporkan tabelnya: lokasi, diganti atau dibiarkan, alasan.

### Tema merah
5. Pusatkan warna menjadi CSS custom properties di `frontend/src/index.css` bila belum (misalnya `--color-primary`, `--color-primary-hover`, `--color-primary-contrast`, `--color-primary-soft`). Ganti semua nilai hijau pada elemen **merek**: header, tautan navigasi aktif, tombol utama, tautan, cincin fokus, badge role, dan aksen lain. Laporkan daftar nilai hijau yang diganti (cari juga `green`, `rgb(`, `hsl(`, dan heksadesimal hijau).
6. **Palet:** merah tua yang tegas (acuan sekitar `#b91c1c` untuk primer, lebih gelap saat hover, serta tint sangat muda untuk latar lembut). Kontras teks pada latar primer minimal 4,5:1.
7. **Warna semantik tetap dibedakan dari warna merek**, supaya merah merek tidak tertukar dengan error:
   - Sukses tetap hijau (panel hasil checkout, pesan sukses).
   - Error memakai gaya yang jelas berbeda dari tombol utama: latar tint merah muda, garis tepi kiri tebal, dan awalan teks "Gagal:" atau ikon, jangan hanya mengandalkan warna.
   - Peringatan tetap kuning atau oranye (misalnya "Melebihi stok tampil").
   - Pastikan tombol berbahaya atau error tidak terlihat identik dengan tombol utama.
8. Perbarui `<meta name="theme-color">` bila ada. Struk cetak tetap hitam putih (tidak terpengaruh tema).

### Data awal dan pembersihan
9. **`DatabaseSeeder` hanya membuat akun** (1 ADMIN, 2 CASHIER, 2 MEMBER) dan TIDAK membuat barang atau mutasi. Hapus pemanggilan `ItemSeeder` dari `DatabaseSeeder`.
10. **Seeder contoh opsional, TIDAK dijalankan otomatis:** ganti `ItemSeeder` menjadi `HorseItemSeeder` (barang dan mutasi `RESTOCK` "Stok awal" dalam satu transaksi, seperti sebelumnya) dan jalankan hanya dengan `php artisan db:seed --class=HorseItemSeeder`. Isi 10 barang bertema kuda (SKU `KDK-001` dan seterusnya):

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

    Barang yang didaftarkan ke depan boleh berupa barang, alat, atau pangan yang berhubungan dengan kuda.
11. **Pembersihan data di database development (`smart_koperasi`) dilakukan paling AKHIR**, setelah seluruh verifikasi dan setelah semua tes selesai. Ini disetujui eksplisit oleh pemilik proyek. Aturan keselamatan:
    - Hanya database `smart_koperasi` (dev). Jangan menyentuh `smart_koperasi_test` atau database lain. Sebelum menghapus, baca nama database dari konfigurasi yang AKTIF dan hentikan jika bukan `smart_koperasi`.
    - Hentikan server backend dan proses lain yang menulis ke database sebelum menghapus.
    - Tampilkan jumlah baris SEBELUM penghapusan untuk `items`, `stock_movements`, `orders`, `order_items`, `idempotency_keys`, dan `users`.
    - Jalankan dalam satu transaksi: `TRUNCATE TABLE idempotency_keys, order_items, stock_movements, orders, items RESTART IDENTITY CASCADE;`
    - JANGAN menghapus `users` dan `personal_access_tokens` (akun dan sesi pemilik tetap). Jangan memakai `migrate:fresh` pada database dev.
    - Tampilkan jumlah baris SESUDAH (kelima tabel harus 0, `users` tidak berubah) dan buktikan urutan ID dimulai ulang (misalnya `SELECT last_value, is_called FROM items_id_seq`).
    - Setelah penghapusan, JANGAN menjalankan apa pun yang menulis data bisnis ke database dev (tanpa skrip konkurensi, tanpa `HorseItemSeeder`, tanpa `curl` checkout). Semua verifikasi berbasis tulis dilakukan terhadap `smart_koperasi_test` atau sebelum penghapusan.

## FASE 11B

### Frontend
- Ganti merek dan tema sesuai keputusan nomor 1 sampai 8. Jangan mengubah struktur komponen, logika, atau rute.
- Cari dan ganti teks lain yang menyiratkan koperasi alat tulis (placeholder, contoh pada label) menjadi netral atau bertema kuda. Contoh: `git grep -nI "Buku Tulis\|Pulpen\|Kertas A4"` pada `frontend/src`.

### Backend
- `.env.example`: `APP_NAME="Kudakan Koperasi"`.
- Seeder sesuai keputusan nomor 9 dan 10. Perbarui tes seeder (`ItemSeederTest`): tes untuk `DatabaseSeeder` memastikan hanya 5 akun dan nol barang atau mutasi, tes terpisah untuk `HorseItemSeeder` memastikan 10 barang, 10 mutasi `RESTOCK` "Stok awal", dan ledger konsisten. Perubahan tes ini DISETUJUI karena kontrak seeder berubah, jangan mengubah tes lain.
- Periksa tes lain yang bergantung pada data seeder lama (nama barang atau jumlah). Perbaiki hanya yang rusak karena perubahan seeder, dan laporkan daftarnya.

### Dokumen (perubahan dokumen ini DISETUJUI, hanya yang tercantum)
- Judul dan deskripsi pada `README.md` dan seluruh dokumen `markdown/` diganti ke "Kudakan Koperasi". `README.md`: ganti tabel 10 barang alat tulis dengan penjelasan bahwa seeder default hanya membuat akun, serta cara menjalankan `HorseItemSeeder` (tabel di atas) bila contoh data diinginkan.
- `markdown/DEMO.md`: sesuaikan contoh data (nama barang, harga, stok) dengan `HorseItemSeeder`, dan tambahkan langkah persiapan: jalankan `php artisan db:seed --class=HorseItemSeeder` (atau tambah barang lewat halaman admin) sebelum demo.
- `ARCHITECTURE.md` dan `CODE_REVIEW.md`: ubah hanya bila menyebut nama lama atau berkas seeder lama.

## VERIFIKASI (sertakan perintah dan output asli di laporan)

1. `php artisan test`, `npm run lint`, `npm run build` hijau.
2. Hasil `git grep` nama lama (tabel keputusan nomor 4) dan bukti bahwa kemunculan yang tersisa sengaja dibiarkan.
3. Daftar nilai warna hijau yang diganti, dan bukti `git grep -nIi "green\|#16a34a\|#22c55e\|#15803d"` pada `frontend/src` tidak lagi menemukan warna merek hijau (sisa yang sengaja untuk status sukses dijelaskan).
4. Bukti kontras: untuk pasangan warna teks pada latar primer, tampilkan rasio kontras hasil hitung (rumus WCAG) dan pastikan minimal 4,5:1.
5. `migrate:fresh --seed` pada **database test** (bukan dev) hanya menghasilkan 5 akun dan nol barang. `HorseItemSeeder` pada database test menghasilkan 10 barang, 10 mutasi, ledger konsisten.
6. Hasil langkah pembersihan dev (keputusan nomor 11): jumlah baris sebelum dan sesudah, bukti urutan ID dimulai ulang, `users` tidak berubah.
7. Laporkan bahwa setelah pembersihan tidak ada lagi tulisan ke database dev.

Opencode belum dapat melihat tampilan, jadi tema merah akan diperiksa pemilik di browser dan akan dibuktikan lewat tangkapan layar otomatis pada 11D.

## PENUTUP

Jangan mengerjakan 11C (Docker) atau 11D (uji otomatis UI). Jangan menambah fitur. Setelah selesai:

1. Centang kotak 11B di `TASKS.md` yang terverifikasi.
2. Commit terpisah: `feat(frontend): rebrand to Kudakan Koperasi with red theme`, `feat(seed): empty default seed and add optional horse items seeder`, `docs: rebrand documents to Kudakan Koperasi`. Pembersihan data dev tidak menghasilkan commit.
3. Laporkan ringkasan, tabel keputusan nomor 4, seluruh output verifikasi, bukti 11A dari LANGKAH AWAL, dan hal yang diragukan.
