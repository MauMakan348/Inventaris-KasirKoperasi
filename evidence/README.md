# Bukti Verifikasi

Folder ini menyimpan keluaran verifikasi Fase 9, Fase 10, dan Fase 11A secara permanen.
Tidak ada kredensial atau nilai sensitif di berkas bukti.

| Berkas | Isi | Cara menghasilkan |
|---|---|---|
| `concurrency-run-clean.txt` | Run bersih: HP-02, HP-03, HP-04, HP-08; semua ronde lulus. | `node scripts/concurrency-test.mjs` dengan environment demo pada server multi-worker dan database baru. |
| `concurrency-run-repeat.txt` | Run kedua yang stabil, lebih dari satu menit setelah run bersih. | Perintah yang sama pada database development. |
| `concurrency-negative-control.txt` | Run sementara tanpa `FOR UPDATE`; skrip GAGAL karena berhasil mendeteksi oversell. | Branch kontrol negatif Fase 9, tidak dipakai sebagai implementasi. |
| `sql-consistency.txt` | Empat query ledger, stok, subtotal, dan mutasi order; semuanya 0 baris. | `psql` pada database sesudah bukti checkout. |
| `sample-409.json` | Respons HTTP 409 nyata dengan dua barang kurang stok. | Checkout online terhadap dua item stok 0. |
| `sample-stock-movements.txt` | Riwayat item dengan RESTOCK awal, SALE_POS, SALE_ONLINE, RESTOCK, dan OPNAME. | `GET /api/items/1/movements` sebagai ADMIN. |
| `idempotency-concurrency-run-1.txt` | Run default pertama: HP-02, HP-03, HP-04, HP-08, HP-09, HP-10; semua ronde lulus. | Jalankan skrip dengan environment demo pada server multi-worker. |
| `idempotency-concurrency-run-2.txt` | Run default kedua, setelah jeda minimal satu menit; semua ronde lulus. | Perintah yang sama pada database development. |
| `idempotency-negative-control.txt` | Kontrol negatif tanpa claim idempotency; HP-09 gagal seperti wajib. | Branch sementara tanpa commit ke branch utama. |
| `idempotency-curl-demo.txt` | CORS preflight, checkout pertama, replay, mismatch, dan stok akhir. | Curl terhadap server lokal dengan header idempotency. |

## Screenshot Playwright

`evidence/screenshots/` berisi tangkapan layar otomatis dari `cd e2e && npm test`.
Nama deterministik ditimpa setiap run. Berkas mencakup pemilih role
(`01-login.png`), tiga halaman login per role (`01b-login-member.png`,
`01c-login-cashier.png`, `01d-login-admin.png`), admin, stok, laporan, POS
sukses/409/idempotency, struk, katalog, riwayat, dan tiga tampilan mobile.
Screenshot diambil tanpa mengisi password pada halaman login.

Kredensial demo dibaca dari environment; nilainya tidak disalin ke bukti atau
dokumentasi.
