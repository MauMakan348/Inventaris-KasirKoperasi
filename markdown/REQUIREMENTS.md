# Software Requirement Specification (SRS) - Kudakan Koperasi System

## 1. Overview Sistem

Sistem Point of Sales (POS) dan inventaris untuk koperasi kampus. Sistem mengelola master barang, stok riil, transaksi kasir (offline/POS), dan pemesanan online oleh anggota, dengan kontrol stok yang aman terhadap akses bersamaan (*concurrency*).

**Masalah inti (The 30% Hard Problem):** integritas transaksi multi-item dan rollback. Satu checkout dapat berisi banyak barang. Jika salah satu barang gagal divalidasi (misalnya stok habis karena baru dibeli lewat pemesanan online), **seluruh transaksi dibatalkan** dan stok barang lain tidak boleh berubah. Stok tidak boleh pernah bernilai negatif.

## 2. Tech Stack & Environment

| Lapisan | Teknologi |
|---|---|
| Klien App | React (web), JavaScript, Vite |
| Backend | Laravel (versi stabil terbaru, PHP 8.2+), REST API, pola MVC berlapis |
| Autentikasi | Laravel Sanctum (personal access token) |
| Database | PostgreSQL (relasional, mendukung transaksi ACID dan row-level locking) |
| Pertukaran data | JSON |
| Pengujian | PHPUnit (backend), skrip konkurensi Node.js (`scripts/concurrency-test.mjs`) |

## 3. Peran Pengguna (Role)

| Role | Deskripsi |
|---|---|
| `ADMIN` | Mengelola master barang, restock, stock opname, dan melihat laporan. |
| `CASHIER` | Melakukan checkout di kasir (POS) dan melihat riwayat transaksi. |
| `MEMBER` | Anggota koperasi. Melihat katalog, memesan online, dan melihat riwayat pesanan sendiri. |

## 4. Data Model & Database Schema

Semua nilai uang disimpan sebagai **bilangan bulat Rupiah** (tanpa desimal). Semua timestamp disimpan dalam UTC.

### 4.1 users
| Kolom | Tipe | Aturan |
|---|---|---|
| id | BIGINT, PK | |
| name | VARCHAR(100) | Wajib |
| email | VARCHAR(150) | Wajib, unik |
| password | VARCHAR | Hash (bcrypt) |
| role | VARCHAR(20) | CHECK: `ADMIN`, `CASHIER`, `MEMBER` |
| created_at, updated_at | TIMESTAMP | |

### 4.2 items (Barang)
| Kolom | Tipe | Aturan |
|---|---|---|
| id | BIGINT, PK | |
| sku | VARCHAR(30) | Wajib, unik di antara barang aktif. Unique parsial `WHERE deleted_at IS NULL` sehingga SKU barang terarsip boleh dipakai ulang |
| name | VARCHAR(150) | Wajib |
| price | BIGINT | CHECK `price > 0` |
| stock | INTEGER | NOT NULL, **CHECK `stock >= 0`** |
| image_path | VARCHAR(255) | Nullable. Path relatif pada disk `public`; nama file dibuat acak oleh server |
| deleted_at | TIMESTAMP | Nullable. Terisi berarti barang terarsip (soft delete); baris dan riwayat tidak dihapus fisik |
| created_at, updated_at | TIMESTAMP | |

### 4.3 orders (Transaksi)
| Kolom | Tipe | Aturan |
|---|---|---|
| id | BIGINT, PK | |
| order_code | VARCHAR(30) | Unik, dibuat server. Format `KOP-YYYYMMDD-XXXXXXXX`, tanggal memakai zona waktu bisnis (`BUSINESS_TIMEZONE`) |
| user_id | BIGINT, FK -> users.id | Kasir (POS) atau anggota (ONLINE) pembuat transaksi |
| channel | VARCHAR(10) | CHECK: `POS`, `ONLINE` |
| status | VARCHAR(15) | CHECK: `COMPLETED` |
| payment_method | VARCHAR(15) | CHECK: `CASH`, `TRANSFER` |
| total_amount | BIGINT | CHECK `>= 0`, dihitung server |
| amount_paid | BIGINT | Nullable. Wajib untuk `CASH` di POS |
| change_amount | BIGINT | Nullable. `amount_paid - total_amount` |
| created_at, updated_at | TIMESTAMP | |

Aturan pembayaran:

- `ONLINE` hanya menerima `TRANSFER`. `CASH` pada pesanan online ditolak 422.
- `POS` dengan `CASH` wajib mengirim `amount_paid`; nilai harus `>= total_amount`.
- `TRANSFER` (POS maupun ONLINE) mengabaikan `amount_paid` dari klien; server menyimpan `amount_paid = total_amount` dan `change_amount = 0`.

### 4.4 order_items
| Kolom | Tipe | Aturan |
|---|---|---|
| id | BIGINT, PK | |
| order_id | BIGINT, FK -> orders.id | |
| item_id | BIGINT, FK -> items.id | |
| item_name | VARCHAR(150) | Snapshot nama saat transaksi |
| quantity | INTEGER | CHECK `quantity > 0` |
| unit_price | BIGINT | Snapshot harga dari database saat transaksi |
| subtotal | BIGINT | `quantity * unit_price` |

### 4.5 idempotency_keys
| Kolom | Tipe | Aturan |
|---|---|---|
| id | BIGINT, PK | |
| user_id | BIGINT, FK -> users.id | RESTRICT saat dihapus |
| key | VARCHAR(64) | Panjang 16..64, unik bersama `user_id` |
| request_hash | CHAR(64) | SHA-256 payload kanonik |
| order_id | BIGINT, FK -> orders.id | Nullable, unik, RESTRICT saat dihapus |
| created_at | TIMESTAMP | Tidak memiliki `updated_at` |

Catatan idempotency hanya disimpan untuk checkout yang berhasil. Tidak ada TTL
pada fase ini.

### 4.6 stock_movements (Jejak Audit Stok)
| Kolom | Tipe | Aturan |
|---|---|---|
| id | BIGINT, PK | |
| item_id | BIGINT, FK -> items.id | |
| user_id | BIGINT, FK -> users.id | Pelaku perubahan |
| order_id | BIGINT, FK -> orders.id | Nullable (kosong untuk restock/opname) |
| type | VARCHAR(20) | CHECK: `SALE_POS`, `SALE_ONLINE`, `RESTOCK`, `OPNAME` |
| quantity_change | INTEGER | CHECK `<> 0` (negatif untuk penjualan) |
| stock_before | INTEGER | CHECK `>= 0` |
| stock_after | INTEGER | CHECK `>= 0` |
| note | TEXT | Nullable |
| created_at | TIMESTAMP | |

Stok awal barang baru yang lebih dari 0 dicatat sebagai mutasi `RESTOCK` dengan `quantity_change` = stok awal, `stock_before` = 0, `stock_after` = stok awal, dan note `"Stok awal"`.

### 4.7 Relasi
```text
users (1) ---- (N) orders (1) ---- (N) order_items (N) ---- (1) items
users (1) ---- (N) stock_movements (N) ---- (1) items
orders (1) ---- (N) stock_movements
users (1) ---- (N) idempotency_keys (0..1) ---- (1) orders
```

## 5. API Endpoints

Prefix seluruh endpoint: `/api`. Kolom "Akses" menunjukkan role yang diizinkan.

### 5.1 Autentikasi
| Method | Endpoint | Akses | Fungsi |
|---|---|---|---|
| POST | `/auth/register` | Publik | Registrasi anggota (role otomatis `MEMBER`) |
| POST | `/auth/login` | Publik | Login, mengembalikan token |
| POST | `/auth/logout` | Terautentikasi | Mencabut token aktif |
| GET | `/auth/me` | Terautentikasi | Data pengguna saat ini |

### 5.2 Barang
| Method | Endpoint | Akses | Fungsi |
|---|---|---|---|
| GET | `/items` | Semua role | Daftar barang dengan stok terkini |
| GET | `/items/{id}` | Semua role | Detail satu barang |
| POST | `/items` | ADMIN | Menambah barang baru |
| PUT | `/items/{id}` | ADMIN | Mengubah nama, SKU, harga (bukan stok) |
| DELETE | `/items/{id}` | ADMIN | Mengarsipkan barang. Ditolak 409 `ITEM_HAS_STOCK` bila stok > 0; berkas gambar ikut dihapus |
| POST | `/items/{id}/image` | ADMIN | Mengunggah atau mengganti gambar barang (multipart, field `image`). Respons item dengan `image_url` |
| DELETE | `/items/{id}/image` | ADMIN | Menghapus gambar barang. Respons item dengan `image_url` bernilai `null` |

`DELETE /items/{id}` tidak menghapus baris. Barang diberi `deleted_at` di dalam
transaksi setelah baris dikunci. Stok > 0 menghasilkan 409 `ITEM_HAS_STOCK`
tanpa perubahan. Barang terarsip tidak muncul di daftar, detail, restock,
opname, mutasi, katalog, POS, dan checkout (semua 404). Struk, riwayat
transaksi, dan laporan tetap memakai snapshot `order_items`, sehingga tetap
menampilkan barang terarsip.

### 5.3 Stok
| Method | Endpoint | Akses | Fungsi |
|---|---|---|---|
| POST | `/items/{id}/restock` | ADMIN | Menambah stok masuk. Respons `{item, movement}` |
| POST | `/items/{id}/stock-opname` | ADMIN | Menyesuaikan stok ke jumlah fisik hasil hitung. Respons `{item, movement}`; selisih 0 tidak menulis mutasi dan `movement` bernilai `null` |
| GET | `/items/{id}/movements` | ADMIN | Riwayat mutasi stok barang |

### 5.4 Transaksi
| Method | Endpoint | Akses | Fungsi |
|---|---|---|---|
| POST | `/orders` | CASHIER, MEMBER | Checkout multi-item. Channel ditentukan dari role: CASHIER = `POS`, MEMBER = `ONLINE` |
| GET | `/orders` | CASHIER, ADMIN: semua. MEMBER: milik sendiri | Riwayat transaksi |
| GET | `/orders/{id}` | CASHIER, ADMIN: semua. MEMBER: milik sendiri | Detail transaksi dan data struk |

`POST /orders` menerima header opsional `Idempotency-Key` dengan 16 sampai 64
karakter `A-Z a-z 0-9 _ -`. Frontend selalu mengirim header ini. Key unik per
pengguna. Replay sukses mengembalikan HTTP 201, badan order asli, dan header
`Idempotent-Replayed: true`. Respons pertama tidak memiliki header tersebut.
Key yang sama dengan payload berbeda mengembalikan 422
`IDEMPOTENCY_KEY_MISMATCH`. Tanpa header, perilaku checkout tetap kompatibel
dengan implementasi sebelumnya.

### 5.5 Laporan
| Method | Endpoint | Akses | Fungsi |
|---|---|---|---|
| GET | `/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD` | ADMIN | Ringkasan penjualan per periode |

Aturan parameter:

- `from` dan `to` wajib berformat ketat `YYYY-MM-DD` dan keduanya inklusif.
- Keduanya dihilangkan: default hari ini pada zona waktu bisnis.
- Hanya salah satu diisi, `from` > `to`, selisih antara `from` dan `to` maksimal 366 hari, atau tanggal mustahil: 422 `VALIDATION_ERROR`.

Contoh respons **200**:

```json
{
  "data": {
    "period": { "from": "2026-11-19", "to": "2026-11-19", "timezone": "Asia/Makassar" },
    "total_orders": 3,
    "total_revenue": 41000,
    "by_channel": [
      { "channel": "POS", "total_orders": 2, "total_revenue": 30000 },
      { "channel": "ONLINE", "total_orders": 1, "total_revenue": 11000 }
    ],
    "top_items": [
      { "item_id": 1, "item_name": "Rumput Gajah Segar (ikat)", "quantity_sold": 7, "revenue": 105000 }
    ]
  }
}
```

`by_channel` selalu memuat `POS` dan `ONLINE`; `top_items` maksimal 10 baris.

## 6. Contoh Request

**POST `/api/orders`**
```json
{
  "payment_method": "CASH",
  "amount_paid": 50000,
  "items": [
    { "item_id": 1, "quantity": 2 },
    { "item_id": 4, "quantity": 1 }
  ]
}
```
Harga **tidak** dikirim klien. Server mengambil harga dari database.

Header `Idempotency-Key` dikirim oleh klien, bukan sebagai field body.

**POST `/api/items/1/restock`**
```json
{ "quantity": 20, "note": "Pembelian dari supplier" }
```

**POST `/api/items/1/stock-opname`**
```json
{ "actual_stock": 37, "note": "Hasil hitung fisik" }
```

**POST `/api/items/1/image`**

Body `multipart/form-data` dengan field `image`. Format yang diterima: jpg,
jpeg, png, dan webp. Ukuran maksimal 2 MB. Tipe diperiksa dari isi berkas, jadi
SVG dengan ekstensi gambar tetap ditolak. Server menyimpan berkas dengan nama
acak di disk `public` dan menghapus gambar lama saat gambar diganti atau
dihapus.

Setiap payload item menyertakan `image_url`: path relatif `/storage/...` atau
`null` bila belum ada gambar. Klien membangun URL absolut dari origin API.

## 7. Format Respons

Sukses:
```json
{ "data": { } }
```

Error:
```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Stok tidak mencukupi untuk satu atau lebih barang.",
    "details": [
      { "item_id": 4, "name": "Garam Mineral Kuda (batu jilat)", "requested": 3, "available": 1 }
    ]
  }
}
```

`details` pada 409 `INSUFFICIENT_STOCK` memuat **semua** barang yang stoknya kurang, bukan hanya yang pertama gagal.

Uang bayar kurang (422):
```json
{
  "error": {
    "code": "INSUFFICIENT_PAYMENT",
    "message": "Jumlah pembayaran kurang dari total transaksi.",
    "details": { "total_amount": 13000, "amount_paid": 10000 }
  }
}
```

Barang tidak ditemukan saat checkout (404):
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Barang tidak ditemukan.",
    "details": { "item_ids": [4, 9] }
  }
}
```

Key yang sama dengan payload berbeda (422):
```json
{
  "error": {
    "code": "IDEMPOTENCY_KEY_MISMATCH",
    "message": "Idempotency key sudah dipakai untuk permintaan yang berbeda."
  }
}
```

## 8. Kode Error & HTTP Status

| Kondisi | HTTP | `error.code` |
|---|---|---|
| Input tidak valid | 422 | `VALIDATION_ERROR` |
| Belum login / token tidak valid | 401 | `UNAUTHENTICATED` |
| Role tidak berhak | 403 | `FORBIDDEN` |
| Barang / transaksi tidak ditemukan | 404 | `NOT_FOUND` |
| Stok tidak mencukupi | 409 | `INSUFFICIENT_STOCK` |
| Barang masih memiliki stok saat akan dihapus | 409 | `ITEM_HAS_STOCK` |
| Uang bayar kurang (CASH) | 422 | `INSUFFICIENT_PAYMENT` |
| Idempotency key dipakai untuk payload berbeda | 422 | `IDEMPOTENCY_KEY_MISMATCH` |
| Login melebihi batas percobaan | 429 | `RATE_LIMITED` |
| Kesalahan server tak terduga | 500 | `INTERNAL_ERROR` (tanpa detail internal) |
