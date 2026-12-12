# Design - Kudakan Koperasi

Dokumen ini mencatat sistem desain antarmuka React: token, komponen, halaman,
dan riwayat perubahan. Implementasi berada di `frontend/src/index.css`.

## 1. Prinsip

1. **Satu sumber warna.** Semua warna diambil dari custom property di `:root`.
   Komponen tidak boleh menulis nilai warna baru di luar token.
2. **Kontras minimal 4,5:1** untuk teks normal terhadap latarnya. Nilai terukur
   dicantumkan pada tabel token.
3. **Konsisten dengan komponen yang ada.** Tombol, kartu, form, dan panel pesan
   memakai kelas yang sudah didefinisikan, bukan gaya baru per halaman.
4. **Responsif.** Tata letak memakai flex/grid; breakpoint `640px` dan `900px`.
5. **Bahasa antarmuka Indonesia**, istilah teknis (POS, SKU) tetap apa adanya.

## 2. Token warna

| Token | Nilai | Pemakaian | Kontras terukur |
|---|---|---|---|
| `--bg` | `#f7f4f4` | Latar halaman | teks `--text` 14,61:1 |
| `--surface` | `#ffffff` | Kartu, tabel, header form | teks `--text` 15,98:1 |
| `--text` | `#2a1f1f` | Teks utama | 15,98:1 di `--surface` |
| `--muted` | `#6f5f5f` | Teks sekunder, keterangan | 6,04:1 di `--surface`, 5,52:1 di `--bg` |
| `--border` | `#e1d9d9` | Garis kartu, input, tabel | garis dekoratif |
| `--primary` | `#b91c1c` | Merek, tombol utama, tautan | 6,47:1 di `--surface` |
| `--primary-dark` | `#7f1d1d` | Judul kartu role, hover tombol | 10,02:1 di `--surface`, 8,53:1 di `--primary-soft` |
| `--primary-soft` | `#fde8e8` | Latar hover, badge member | teks `--primary-dark` 8,53:1 |
| `--primary-contrast` | `#ffffff` | Teks di atas `--primary` | 6,47:1 |
| `--success` | `#15803d` | Pesan sukses | 5,02:1 di `--surface` |
| `--success-soft` | `#f0fdf4` | Latar pesan sukses | teks `--success` |
| `--success-border` | `#86efac` | Garis pesan sukses | dekoratif |
| `--danger` | `#b42318` | Pesan gagal | 5,75:1 di `--danger-soft` |
| `--danger-soft` | `#fdecea` | Latar pesan gagal | teks `--danger` |

Warna sukses, gagal, dan peringatan tetap berbeda secara semantik dari warna
merek. Jangan memakai `--primary` untuk pesan sukses atau gagal.

## 3. Tipografi dan bentuk

- Font: `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`.
- Skala: judul halaman `h1` 1,5rem (bawaan peramban), judul kartu 1,1rem,
  teks isi 1rem, keterangan 0,9rem, label 0,8-0,9rem.
- `line-height` 1,5; judul 1,2.
- `--radius`: `10px` untuk kartu dan tombol.
- `--shadow`: `0 10px 24px rgba(70, 24, 24, 0.08)` untuk kartu mengambang.
- Eyebrow merek: huruf kapital, `letter-spacing: 0.08em`, warna `--primary`.

## 4. Komponen

| Komponen | Kelas | Aturan |
|---|---|---|
| Tombol utama | `.btn.btn-primary` | Latar `--primary`, teks `--primary-contrast`, hover `--primary-dark` |
| Tombol sekunder | `.btn.btn-ghost` | Latar transparan, garis `--border`; di header merah menjadi latar putih dengan teks `--primary` |
| Kartu auth | `.auth-card` | `--surface`, garis `--border`, radius, shadow, lebar maksimum 420px |
| Badge role | `.role-badge` | Huruf kapital; di header memakai latar putih transparan dan teks putih |
| Pesan gagal | `.alert-error` | Teks `--danger`, latar `--danger-soft`, garis kiri `--danger` |
| Pesan sukses | `.alert-success` | Teks `--success`, latar `--success-soft`, garis `--success-border` |
| Kartu katalog | `.catalog-card` | Gambar 1:1, nama maksimal 2 baris, harga tebal `--primary`, badge stok, tombol tambah selebar kartu |
| Placeholder gambar | `.catalog-placeholder` | SVG inline 1:1 dengan `--primary-soft` dan `--primary`, `aria-label` "Gambar barang belum tersedia" |
| Badge stok | `.stock-badge` | Pil `--primary-soft` dengan teks `--primary-dark`; stok habis memakai `--danger-soft` dan `--danger` |
| Thumbnail admin | `.item-thumbnail` | Kotak 3rem × 3rem, `object-fit: cover`, garis `--border` |
| Fokus keyboard | `:focus-visible` | Outline 2px `--primary` pada input dan pencarian; kontrol lain memakai bawaan peramban |

## 5. Halaman dan rute

| Rute | Halaman | Akses | Komponen |
|---|---|---|---|
| `/login` | Form login semua role | Tamu | `LoginPage` |
| `/register` | Registrasi anggota | Tamu | `RegisterPage` |
| `/` | Pengalihan ke beranda sesuai role | Semua | `HomeRedirect` |
| `/pos` | POS kasir | CASHIER | `PosPage` |
| `/catalog` | Katalog anggota | MEMBER | `CatalogPage` |
| `/orders` | Riwayat transaksi | Semua (difilter role) | `OrdersPage` |
| `/orders/:id` | Struk | Pemilik order atau ADMIN/CASHIER | `ReceiptPage` |
| `/admin/items` | Kelola barang | ADMIN | `AdminItemsPage` |
| `/admin/stock` | Stok dan mutasi | ADMIN | `AdminStockPage` |
| `/admin/reports` | Laporan penjualan | ADMIN | `AdminReportPage` |
| `*` | Tidak ditemukan | Semua | `NotFoundPage` |

Beranda per role: ADMIN `/admin/items`, CASHIER `/pos`, MEMBER `/catalog`.

## 6. Pemilih barang pada halaman Stok

1. `AdminStockPage` memakai `ItemSearchSelect`, bukan dropdown panjang.
2. Kotak pencarian memakai pola combobox aksesibel dengan `role="combobox"`,
   `role="listbox"`, `aria-expanded`, `aria-activedescendant`, dan label terhubung.
3. Hasil memfilter nama atau SKU secara lokal tanpa request baru, urut berdasarkan
   nama, menampilkan SKU dan stok, serta memakai batas tinggi dengan gulir.
4. Panah, Enter, Esc, Tab, dan tombol hapus isian mendukung alur keyboard.
   Fokus terlihat memakai token `--primary`; warna baru tidak ditambahkan.

## 7. BouncingBackdrop pada panel admin

1. `BouncingBackdrop` adalah dekorasi non-interaktif yang hanya dirender untuk
   ADMIN. Komponen memakai GIF lokal melalui `import.meta.glob` dan tidak
   mengubah data atau memanggil API.
2. Wadah fixed menutupi viewport, memakai `pointer-events: none`, dan berada di
   bawah header, navigasi, konten, banner, serta dialog. GIF bergerak dengan
   `transform: translate3d`; perubahan GIF hanya terjadi saat memantul.
3. Efek memakai token desain dan opasitas rendah agar konten tetap terbaca.
   Ukuran GIF mengecil pada layar kecil. `prefers-reduced-motion: reduce` dan
   media cetak menyembunyikan efek.
4. Efek selalu aktif untuk ADMIN. Satu-satunya pengecualian adalah pengaturan
   sistem `prefers-reduced-motion: reduce` dan media cetak.

## 8. Aturan halaman login

1. `/login` menampilkan satu form untuk semua role: email, password, dan tombol
   `Masuk`.
2. Setelah login berhasil, pengguna diarahkan ke beranda sesuai role akun.
   Parameter `next` tetap diutamakan bila valid.
3. Tautan `Daftar sebagai anggota` selalu tampil.
4. Rute lama `/login/member`, `/login/cashier`, dan `/login/admin` dialihkan ke
   `/login` tanpa menghilangkan query `next`.
5. Tidak ada pemilih role dan tidak ada pengecekan role terhadap halaman login.
6. Sesi hanya memakai `sessionStorage` kunci `koperasi_token`. Satu tab satu
   akun; tab lain dapat memakai akun berbeda. Tidak ada penyimpanan lintas tab.
7. Otorisasi tetap diperiksa server pada setiap endpoint; UI tidak pernah menjadi
   penentu hak akses.
8. `LoginScene` dimuat lazy di belakang form. Desktop menempatkan kartu di kiri
   dengan lebar maksimum 420 px; gambar pulau dirapatkan ke kanan dan dipusatkan
   vertikal. Skala menjaga jarak daratan minimal 24 px dari kartu dan 16 px dari
   tepi kanan viewport. Layar di bawah 768 px memusatkan kartu dan meredupkan adegan.
9. Adegan 18A memakai satu kanvas WebGL langsung dan satu kuad layar penuh.
   Tekstur `island.jpeg` dirender dengan shader air dan vegetasi, tanpa library
   3D. Fallback memakai gambar yang sama pada posisi dan skala yang sama.
10. Konfigurasi 18A mencakup bbox daratan hasil analisis warna, feather,
    DPR, warna air, riak, kilau, buih, tint vegetasi, angin, dan paralaks.
    Reduced motion membuat satu bingkai; `data-scene` bernilai `loading`,
    `webgl`, atau `fallback`.

## 9. Kartu katalog anggota

1. Grid memakai `repeat(4, minmax(0, 1fr))`; tepat empat kartu per baris pada
   layar lebar, satu kartu satu barang. Pencarian nama/SKU tetap di atas grid.
   Kolom keranjang memakai `1.6875fr : 1fr`, sehingga lebarnya 80% dari lebar
   keranjang POS.
2. Media selalu kotak: `aspect-ratio: 1 / 1`, gambar `object-fit: fill` agar
   memenuhi kotak penuh (gambar non-persegi boleh tampak gepeng). Atribut
   `alt` berisi nama barang dan `loading="lazy"`.
3. Tanpa gambar, tampil placeholder SVG inline 1:1 dengan latar
   `--primary-soft`; bentuk memakai `--primary` pada opasitas 0,55.
4. Nama barang maksimal 2 baris (`-webkit-line-clamp: 2`). Harga memakai
   `formatRupiah`, tebal, warna `--primary` (kontras 6,47:1 di `--surface`).
5. Badge stok memakai pil; stok 0 menampilkan teks `Habis` dengan warna
   `--danger` di `--danger-soft` (5,75:1). Kartu habis meredupkan media dan
   menonaktifkan tombol `Tambah`.
6. Tombol `Tambah` berada di dasar kartu, selebar kartu, memakai
   `.btn.btn-primary.btn-small`.
7. Perubahan ini hanya untuk katalog anggota; `ItemPicker` milik POS tidak
   diubah.

## 10. Hapus barang di panel admin

1. Setiap baris daftar barang punya tombol `Hapus` di samping `Ubah`, memakai
   `.btn.btn-ghost.btn-small` di dalam `.button-row`.
2. Klik `Hapus` membuka elemen `<dialog>` di dalam halaman yang menyebut nama
   barang dan akibatnya: barang hilang dari daftar dan katalog. Dialog dapat
   ditutup dengan `Esc`, memindahkan fokus ke `Batal`, dan memakai tombol
   konfirmasi berbahaya.
3. Bila server menolak dengan `ITEM_HAS_STOCK`, tampilkan `.alert-error` berisi
   pesan server dan tautan `Buka menu Stok` menuju `/admin/stock?item=<id>`.
   Halaman Stok memilih barang itu, memuat riwayat mutasi, lalu memindahkan fokus
   dan tampilan ke isian `Stok fisik`; nilai isian tetap kosong.
4. Setelah berhasil, tampilkan `.alert-success` "Barang berhasil dihapus.",
   tutup form bila barang yang sedang diubah ikut terhapus, lalu muat ulang
   daftar tanpa reload halaman.

## 11. Gulir dan fokus form barang admin

1. Saat `Tambah Barang` atau `Ubah` ditekan, panel form memakai ref dan efek
   setelah render untuk menggulir ke awal panel bila panel belum terlihat penuh.
2. `scroll-margin-top` memberi ruang untuk header dan navigasi. Perilaku memakai
   gulir halus kecuali `prefers-reduced-motion: reduce`, yang memakai gulir langsung.
3. Fokus berpindah ke isian pertama yang bisa diedit. Mengganti barang saat form
   terbuka mengulangi gulir dan fokus; dialog hapus tetap mengelola fokusnya sendiri.

## 12. Responsif dan cetak

- `max-width: 640px`: padding kartu auth, header, navigasi, dan konten menyusut.
- `max-width: 900px`: grid POS, katalog, laporan, dan tabel berubah menjadi satu
  kolom.
- `@media print`: header, navigasi, dan elemen `.no-print` disembunyikan; struk
  memakai lebar penuh.
- Latar halaman login memakai GIF `frontend/public/login-bg.gif` dengan lapisan
  `--bg` 30%, sehingga GIF tampil pada opasitas 70% dan form tetap terbaca.

## 13. Log perubahan desain

| Fase | Perubahan |
|---|---|
| Fase 11B | Rebranding menjadi "Kudakan Koperasi"; tema hijau diganti merah tua; token warna dan kontras diperbarui; warna semantik sukses/gagal dipertahankan. |
| Setelah 11D | Header aplikasi berlatar `--primary` dengan teks putih; tombol `Keluar` berlatar putih dan teks merah; badge role di header memakai latar putih transparan. |
| Setelah 11D | Logo `frontend/public/logo.png` ditampilkan 32×32 px di kiri teks merek. |
| Setelah 11D | Label badge MEMBER memakai teks "MEMBER" (sebelumnya "Anggota"). |
| Setelah 11D | Halaman login memakai GIF latar penuh dengan lapisan `--bg` 50%; judul halaman login menjadi "Masukkan" (kemudian diganti pada Fase 12). |
| Fase 12 | `/login` menjadi pemilih role; tiga rute login per role; kartu role baru memakai token yang ada tanpa warna baru. |
| Fase 13 | Katalog anggota memakai grid kartu 1:1 (gambar `object-fit: fill`, nama 2 baris, harga `--primary`, badge stok, tombol tambah, placeholder SVG). Admin mendapat thumbnail dan editor gambar pada form barang. |
| Fase 14 | Pemilih role dan tiga halaman login dihapus; `/login` kembali menjadi satu form. Komponen kartu role dihapus. Sesi tetap satu kunci `sessionStorage` per tab. Katalog anggota memakai empat kartu per baris dan kolom keranjang 20% lebih sempit dari POS. |
| Fase 15 | Daftar barang admin mendapat tombol `Hapus` dan dialog konfirmasi. Penolakan stok > 0 tampil sebagai `.alert-error` dengan tautan ke menu Stok. |
| Fase 15b | Dialog hapus dan opname memakai elemen `<dialog>` di dalam halaman. Fokus awal berada pada `Batal`, aksi berbahaya memakai `.btn-danger`, dan hasil hapus tampil pada banner tetap di viewport. |
| Fase 15c | Tautan penolakan stok membawa `item` ke halaman Stok. Barang dipilih otomatis, riwayat dimuat, dan fokus diarahkan ke isian `Stok fisik` tanpa mengisi nilainya. |
| Fase 15d | Halaman Stok memakai `ItemSearchSelect` untuk pencarian lokal nama/SKU, hasil terurut, daftar bergulir, dan navigasi keyboard. |
| Fase 16 | Panel admin mendapat `BouncingBackdrop` dekoratif permanen dengan GIF lokal, layer di belakang konten, dukungan reduced-motion, dan aturan cetak. |
| Fase 16 | Panel form barang menggulir ke viewport dan memfokuskan isian pertama setelah Tambah atau Ubah, tanpa menggeser halaman bila panel sudah terlihat penuh. |
| Fase 17 | Panel anggota mendapat `MemberMeadow` dari aset lokal pemilik. Satu loop `requestAnimationFrame` mengelola state idle/jalan/salto, kedalaman mengikuti posisi kaki, anchor memakai margin transparan bawah 64/512 gambar, dan hanya role MEMBER merender layer fixed di belakang konten. |
| Fase 17 | Konfigurasi meadow terpusat di `MemberMeadow.jsx`: 13 kuda, tinggi desktop 72–112 px dan mobile 56–86 px, skala kedalaman 0,7–1,15, area rumput 24–91% desktop dan 28–92% mobile, idle 2–8 detik, jalan berbasis hop dengan panjang dasar 0,4 tinggi kuda tampil dan variasi ±15%, 2–8 hop sesuai jarak, durasi hop 220–320 ms, amplitudo hop awal/akhir 0,6, salto 0,5 tinggi kuda selama 1200 ms, salto pertama 5 detik lalu tiap 10 detik. Reduced motion menonaktifkan gerak; cetak menyembunyikan meadow. |
| Fase 18A revisi 2.5D | Pendekatan three.js dibatalkan. `LoginScene` lazy memakai `island.jpeg`, WebGL langsung dengan kuad dan shader air/vegetasi, bbox daratan hasil analisis warna, fallback statis, kualitas rendah otomatis, reduced-motion satu bingkai, dan pembersihan sumber daya. |
