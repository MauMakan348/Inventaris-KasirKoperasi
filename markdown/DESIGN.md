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
| Kartu auth | `.auth-card` | `--surface`, garis `--border`, radius, shadow, lebar maksimum 26rem |
| Kartu role | `.role-card` | Kartu tautan pemilih login; hover/focus memakai `--primary-soft` dan garis `--primary` |
| Badge role | `.role-badge` | Huruf kapital; di header memakai latar putih transparan dan teks putih |
| Pesan gagal | `.alert-error` | Teks `--danger`, latar `--danger-soft`, garis kiri `--danger` |
| Pesan sukses | `.alert-success` | Teks `--success`, latar `--success-soft`, garis `--success-border` |
| Kartu katalog | `.catalog-card` | Gambar 1:1, nama maksimal 2 baris, harga tebal `--primary`, badge stok, tombol tambah selebar kartu |
| Placeholder gambar | `.catalog-placeholder` | SVG inline 1:1 dengan `--primary-soft` dan `--primary`, `aria-label` "Gambar barang belum tersedia" |
| Badge stok | `.stock-badge` | Pil `--primary-soft` dengan teks `--primary-dark`; stok habis memakai `--danger-soft` dan `--danger` |
| Thumbnail admin | `.item-thumbnail` | Kotak 3rem × 3rem, `object-fit: cover`, garis `--border` |
| Fokus keyboard | `:focus-visible` | Outline 2px `--primary` pada kartu role; kontrol lain memakai bawaan peramban |

## 5. Halaman dan rute

| Rute | Halaman | Akses | Komponen |
|---|---|---|---|
| `/login` | Pemilih role (Anggota, Kasir, Admin) | Tamu | `LoginRolePickerPage` |
| `/login/member` | Form login Anggota | Tamu | `LoginPage role="MEMBER"` |
| `/login/cashier` | Form login Kasir | Tamu | `LoginPage role="CASHIER"` |
| `/login/admin` | Form login Admin | Tamu | `LoginPage role="ADMIN"` |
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

## 6. Aturan halaman login per role

1. `/login` hanya menampilkan tiga kartu role; tidak ada form dan tidak ada
   tautan registrasi.
2. Setiap halaman role memakai satu komponen `LoginPage` dengan prop `role`.
   Judul dan subjudul mengikuti role; tombol tetap `Masuk`.
3. Tautan `Daftar sebagai anggota` hanya muncul di `/login/member`.
4. Parameter `next` diteruskan pemilih role ke halaman role, dan redirect 401
   tetap menuju `/login?next=...`.
5. Login yang berhasil tetapi role akun tidak cocok: token dicabut lewat
   `logout()`, `sessionStorage` dibersihkan, pengguna tetap di halaman role, dan
   pesan `Akun ini bukan akun <Role>. Gunakan halaman login yang sesuai.`
6. Pemisahan ini murni UX. Otorisasi tetap diperiksa server pada setiap
   endpoint; UI tidak pernah menjadi penentu hak akses.

## 7. Kartu katalog anggota

1. Grid memakai `repeat(auto-fill, minmax(9.5rem, 1fr))`; satu kartu satu
   barang. Pencarian nama/SKU tetap di atas grid.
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

## 8. Responsif dan cetak

- `max-width: 640px`: padding kartu auth, header, navigasi, dan konten menyusut.
- `max-width: 900px`: grid POS, katalog, laporan, dan tabel berubah menjadi satu
  kolom.
- `@media print`: header, navigasi, dan elemen `.no-print` disembunyikan; struk
  memakai lebar penuh.
- Latar halaman login memakai GIF `frontend/public/login-bg.gif` dengan lapisan
  `--bg` 50% agar form tetap terbaca.

## 9. Log perubahan desain

| Fase | Perubahan |
|---|---|
| Fase 11B | Rebranding menjadi "Kudakan Koperasi"; tema hijau diganti merah tua; token warna dan kontras diperbarui; warna semantik sukses/gagal dipertahankan. |
| Setelah 11D | Header aplikasi berlatar `--primary` dengan teks putih; tombol `Keluar` berlatar putih dan teks merah; badge role di header memakai latar putih transparan. |
| Setelah 11D | Logo `frontend/public/logo.png` ditampilkan 32×32 px di kiri teks merek. |
| Setelah 11D | Label badge MEMBER memakai teks "MEMBER" (sebelumnya "Anggota"). |
| Setelah 11D | Halaman login memakai GIF latar penuh dengan lapisan `--bg` 50%; judul halaman login menjadi "Masukkan" (kemudian diganti pada Fase 12). |
| Fase 12 | `/login` menjadi pemilih role; tiga rute login per role; kartu role baru memakai token yang ada tanpa warna baru. |
| Fase 13 | Katalog anggota memakai grid kartu 1:1 (gambar `object-fit: fill`, nama 2 baris, harga `--primary`, badge stok, tombol tambah, placeholder SVG). Admin mendapat thumbnail dan editor gambar pada form barang. |
