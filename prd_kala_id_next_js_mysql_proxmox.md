# Product Requirement Document (PRD)

## Sistem Reservasi & Dashboard Manajemen Rental: kala.id
**Versi:** 2.0 (Updated — Proxmox & Self-Hosted Infrastructure)  
**Status:** Ready for Implementation  
**Tech Stack:** Next.js (App Router), TypeScript, Tailwind CSS, Prisma ORM, MySQL 8.x  
**Infrastruktur Hosting:** Self-Hosted di Server Proxmox VE (LXC Container / VM)

---

## 1. Ringkasan Eksekutif & Identitas Produk

* **Nama Brand:** `kala.id`
* **Tagline:** *"Alat Bersih, Momen Tenang"*
* **Wilayah Operasional:** Koridor transit Porong (Sidoarjo) – Gempol (Pasuruan), Jawa Timur (Akses utama menuju Penanggungan, Arjuno, Welirang, Bromo).
* **Karakter Visual:** Bersih, tenang, fungsional, editorial-minimalis. Menghindari komponen *card-stacking* yang padat dan animasi yang tidak esensial.
* **Tujuan Pengembangan:**
  1. Menyediakan antarmuka pemesanan web yang sangat ringan (*mobile-first*), bersih, dan mudah diisi oleh pendaki yang sedang bersiap berangkat.
  2. Mengotomasi kalkulasi durasi sewa, validasi ketersediaan stok fisik riil secara *real-time*, integrasi pembayaran QRIS (DP minimal 50% / Pelunasan 100%), dan pengunggahan bukti bayar.
  3. Mengarahkan pesanan terverifikasi ke alur konfirmasi WhatsApp admin dengan format teks siap kirim.
  4. Menyediakan antarmuka Dashboard Admin sederhana untuk 3 kebutuhan utama: **Pesanan Masuk (Verifikasi Bukti)**, **Data Transaksi (Siklus Pengambilan & Pengembalian)**, dan **Pengaturan Inventaris/Produk**.
  5. Menjalankan seluruh sistem secara mandiri (*self-contained*) di server privat Proxmox VE menggunakan MySQL dan Prisma ORM.

---

## 2. Model Ketersediaan Stok Real-Time (Atomic Inventory System)

Sistem rental `kala.id` memiliki modal aset fisik awal yang spesifik:

### A. Inventaris Fisik Dasar (Gudang Riil)
| Kode Aset (`assetCode`) | Nama Barang Fisik | Total Unit |
| :--- | :--- | :--- |
| `CARRIER-EIGER-01` | Ransel Eiger Rhinos 65 Liter #1 | 1 unit |
| `CARRIER-EIGER-02` | Ransel Eiger Rhinos 65 Liter #2 | 1 unit |
| `CARRIER-CONS-01` | Ransel Consina Series (50-60L) | 1 unit |
| `SB-POLAR-01` | Sleeping Bag Polar (Wangi & Steril) | 1 unit |
| `MATRAS-01` | Matras Spon/Foil #1 | 1 unit |
| `MATRAS-02` | Matras Spon/Foil #2 | 1 unit |
| `MATRAS-03` | Matras Spon/Foil #3 | 1 unit |
| `CHAIR-01` | Kursi Lipat Outdoor (Camcer) | 1 unit |

### B. Pemetaan Paket Virtual ke Aset Fisik
Paket bukan merupakan entitas fisik terpisah, melainkan kombinasi (*bundle*) dari aset di atas:
* **Paket Solo Mandiri (Rp25.000 / hari):** Membutuhkan 1x Carrier Eiger + 1x SB + 1x Matras.
* **Paket Berdua Angkut (Rp45.000 / hari):** Membutuhkan 2x Carrier Eiger + 2x Matras.
* **Paket Kala Bertiga (Rp65.000 / hari):** Membutuhkan 2x Carrier Eiger + 1x Carrier Consina + 3x Matras.
* **Item Satuan:**
  * Carrier Eiger 65L: Rp25.000 / hari
  * Carrier Consina 50-60L: Rp20.000 / hari
  * Sleeping Bag: Rp10.000 / hari
  * Matras Spon/Foil: Rp5.000 / hari
  * Kursi Lipat: Rp10.000 / hari

### C. Logika Kunci Tanggal & Bentrok Sewa (Date Overlap Engine)
Dua rentang waktu $[\text{Start}_A, \text{End}_A]$ dan $[\text{Start}_B, \text{End}_B]$ dinyatakan bentrok (*conflict*) jika dan hanya jika:
$$\text{Start}_A < \text{End}_B \quad \land \quad \text{End}_A > \text{Start}_B$$

* **Aturan Ketersediaan:**
  1. Ketika pengguna memilih tanggal sewa pada formulir, frontend melakukan kueri API ketersediaan untuk rentang tanggal tersebut.
  2. Sistem menghitung sisa unit fisik yang **tidak terikat** pada pesanan berstatus `PENDING` (dalam batas waktu toleransi bayar 30 menit), `CONFIRMED` (telah diverifikasi), atau `ACTIVE` (barang sedang dibawa penyewa).
  3. Jika `SB-POLAR-01` sudah terbooking pada tanggal yang dipilih, maka:
     * Pilihan barang satuan *Sleeping Bag* otomatis berlabel **[Habis]** dan dinonaktifkan.
     * *Paket Solo Mandiri* otomatis berlabel **[Tidak Tersedia / Komponen Habis]** dan tidak dapat diklik.
  4. Begitu transaksi berhasil dibuat, sistem mengunci (*allocate*) ID fisik unit bersangkutan di dalam transaksi database atomik (`prisma.$transaction`).

---

## 3. Desain Skema Database (MySQL & Prisma ORM)

File konfigurasi: `prisma/schema.prisma`

```prisma
datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// -----------------------------------------------------------------------------
// 1. INVENTARIS FISIK (Aset Riil di Gudang)
// -----------------------------------------------------------------------------
model PhysicalAsset {
  id          String            @id @default(uuid())
  assetCode   String            @unique // e.g. "CARRIER-EIGER-01"
  name        String            // "Eiger Rhinos 65L Hijau"
  category    AssetCategory
  condition   AssetCondition    @default(READY)
  allocations OrderAllocation[]
  createdAt   DateTime          @default(now())
  updatedAt   DateTime          @updatedAt

  @@index([category, condition])
}

enum AssetCategory {
  CARRIER_EIGER
  CARRIER_CONSINA
  SLEEPING_BAG
  MATRAS
  KURSI_LIPAT
}

enum AssetCondition {
  READY           // Siap sewa
  MAINTENANCE     // Sedang dicuci / perbaikan
  DAMAGED         // Rusak / afkir
}

// -----------------------------------------------------------------------------
// 2. KATALOG PRODUK & ATOM BUNDLE (Publik)
// -----------------------------------------------------------------------------
model Product {
  id           String              @id @default(uuid())
  slug         String              @unique
  name         String              // e.g. "Paket Solo Mandiri", "Sleeping Bag Polar"
  type         ProductType         // BUNDLE atau SINGLE
  pricePerDay  Decimal             @db.Decimal(10, 2)
  description  String?             @db.Text
  isActive     Boolean             @default(true)
  bundleRules  ProductBundleRule[]
  orderLines   OrderLine[]
  createdAt    DateTime            @default(now())
  updatedAt    DateTime            @updatedAt
}

enum ProductType {
  BUNDLE
  SINGLE
}

// Kebutuhan unit fisik per produk
model ProductBundleRule {
  id          String        @id @default(uuid())
  productId   String
  product     Product       @relation(fields: [productId], references: [id], onDelete: Cascade)
  category    AssetCategory
  quantity    Int           @default(1)

  @@index([productId])
}

// -----------------------------------------------------------------------------
// 3. PESANAN & TRANSAKSI
// -----------------------------------------------------------------------------
model Order {
  id              String            @id // e.g. "KALA-20261206-4821"
  customerName    String
  customerPhone   String            // WhatsApp format: 08xx / 62xx
  customerAddress String            @db.Text
  destination     String            // Gunung / Basecamp tujuan
  transitPoint    TransitPoint      @default(PORONG)
  guaranteeType   GuaranteeType     @default(EKTP)
  
  startDate       DateTime          @db.Date
  endDate         DateTime          @db.Date
  durationDays    Int               @default(1)
  
  // Perhitungan Finansial
  totalAmount     Decimal           @db.Decimal(10, 2)
  paymentChoice   PaymentChoice     @default(DP_50)
  amountToPay     Decimal           @db.Decimal(10, 2)
  amountSettled   Decimal           @default(0.00) @db.Decimal(10, 2)
  
  // Status Transaksi & Pembayaran
  paymentProofUrl String?           // Path file /uploads/proofs/xxx.jpg
  paymentStatus   PaymentStatus     @default(WAITING_VERIFICATION)
  orderStatus     OrderStatus       @default(PENDING)
  
  notes           String?           @db.Text
  termsAccepted   Boolean           @default(false)
  
  orderLines      OrderLine[]
  allocations     OrderAllocation[]
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  @@index([startDate, endDate])
  @@index([orderStatus])
}

enum TransitPoint {
  PORONG   // Pos Porong (Arteri Selatan)
  GEMPOL   // Pos Gempol (Bundaran Gempol)
}

enum GuaranteeType {
  EKTP     // e-KTP Asli
  SIM      // SIM A / SIM C Asli
  PASPOR   // Paspor Asli
}

enum PaymentChoice {
  DP_50    // 50% uang muka, 50% saat serah terima
  FULL_100 // Lunas 100% via QRIS di awal
}

enum PaymentStatus {
  UNPAID
  WAITING_VERIFICATION
  VERIFIED
  REJECTED
}

enum OrderStatus {
  PENDING     // Menunggu verifikasi bukti transfer
  CONFIRMED   // Pembayaran sah, barang terjadwal
  ACTIVE      // Barang telah diambil (sedang di gunung)
  COMPLETED   // Barang kembali lengkap, jaminan dikembalikan
  CANCELLED   // Batal / Kedaluwarsa
}

model OrderLine {
  id          String   @id @default(uuid())
  orderId     String
  order       Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  productId   String
  product     Product  @relation(fields: [productId], references: [id])
  quantity    Int      @default(1)
  pricePerDay Decimal  @db.Decimal(10, 2)
  subtotal    Decimal  @db.Decimal(10, 2)

  @@index([orderId])
}

// Tabel Penguncian Fisik (Physical Asset Locking)
model OrderAllocation {
  id              String        @id @default(uuid())
  orderId         String
  order           Order         @relation(fields: [orderId], references: [id], onDelete: Cascade)
  physicalAssetId String
  physicalAsset   PhysicalAsset @relation(fields: [physicalAssetId], references: [id])

  @@index([orderId])
  @@index([physicalAssetId])
}

// -----------------------------------------------------------------------------
// 4. AUTENTIKASI ADMIN INTERNAL
// -----------------------------------------------------------------------------
model AdminUser {
  id        String   @id @default(uuid())
  username  String   @unique
  password  String   // bcrypt hash
  name      String
  role      String   @default("ADMIN")
  createdAt DateTime @default(now())
}
```

---

## 4. Spesifikasi UI/UX Form Pemesanan (Clean & Document-Style)

### Filosofi Desain
* Tidak menggunakan tumpukan kotak (*cards*) bertingkat atau ornamen bayangan (*drop-shadows*) tebal.
* Formulir bergaya dokumen formal modern: satu kolom vertikal (*single column*), dipisahkan dengan garis tipis (`border-b border-gray-200`), tipografi rapi (*Plus Jakarta Sans*), dan label teks proporsional.
* Alur terdiri dari 3 langkah berurutan (*Progressive Clean Steps*):

```
[ 1. Data Diri & Jadwal ] ──> [ 2. Rincian & Persetujuan SOP ] ──> [ 3. Pembayaran QRIS & Bukti ]
```

---

### Step 1: Data Diri, Jadwal & Pemilihan Barang

#### 1. Jadwal & Titik Serah Terima
* **Tanggal & Jam Ambil (`startDate`):** Input tanggal + waktu penjemputan unit.
* **Tanggal & Jam Kembali (`endDate`):** Input tanggal + waktu perkiraan kembali.
* **Durasi Otomatis:** Perhitungan jam dibagi 24 (pembulatan ke atas, minimum 1 hari). Ditampilkan sebagai teks keterangan: `Durasi: N Hari`.
* **Titik Ambil:** Pilihan radio minimalis:
  * `( ) Pos Porong (Arteri Selatan)`
  * `( ) Pos Gempol (Bundaran Gempol)`
* **Jaminan Identitas:** Radio pilihan: `e-KTP Asli` / `SIM Asli`.

#### 2. Data Pemesan
* **Nama Lengkap:** Input teks wajib.
* **Nomor WhatsApp:** Input nomor aktif (validasi format nomor Indonesia).
* **Alamat Domisili:** Textarea pendek (2 baris).
* **Tujuan Pendakian:** Input teks singkat (misal: *Penanggungan via Tamiajeng*, *Welirang*, dll.).

#### 3. Pemilihan Produk (Terkoneksi Real-time Availability)
Tampilan berbentuk tabel/daftar baris sederhana:
* **Paket Hemat (Pilih salah satu atau lewati):**
  * `[ ] Paket Solo Mandiri` — Rp25.000/hari *(1 Eiger 65L + 1 SB + 1 Matras)*
  * `[ ] Paket Berdua Angkut` — Rp45.000/hari *(2 Eiger 65L + 2 Matras)*
  * `[ ] Paket Kala Bertiga` — Rp65.000/hari *(2 Eiger 65L + 1 Consina + 3 Matras)*
  * *(Catatan: Jika salah satu komponen aset fisik bentrok jadwal di tanggal yang dipilih, baris paket dinonaktifkan dengan label abu-abu: `[Stok Habis pada Tanggal Ini]`)*.
* **Barang Satuan (Counter Tambahan Angka):**
  * Carrier Eiger Rhinos 65L (Rp25.000) — `[ - ] 0 [ + ]` (Maksimal disesuaikan sisa stok)
  * Carrier Consina 50-60L (Rp20.000) — `[ - ] 0 [ + ]`
  * Sleeping Bag Higienis (Rp10.000) — `[ - ] 0 [ + ]`
  * Matras Spon/Foil (Rp5.000) — `[ - ] 0 [ + ]`
  * Kursi Lipat Outdoor (Rp10.000) — `[ - ] 0 [ + ]`

---

### Step 2: Rincian Biaya & Ketentuan SOP

#### 1. Ringkasan Dokumen
Daftar teks bersih tanpa *card*:
```text
Barang Disewa       : Paket Solo Mandiri (1x), Kursi Lipat (1x)
Jadwal Pengambilan  : Jumat, 12 Des 2026 (16:00 WIB)
Jadwal Pengembalian : Minggu, 14 Des 2026 (18:00 WIB)
Durasi Sewa         : 2 Hari
Tarif Harian        : Rp 35.000 / hari
Total Biaya Sewa    : Rp 70.000
```

#### 2. Pilihan Pembayaran
Pengguna memilih opsi pelunasan awal:
* `(o) Bayar DP 50% Sekarang (Rp 35.000)` — *Sisa 50% (Rp 35.000) wajib dilunasi saat serah terima unit di pos.*
* `( ) Bayar Lunas 100% Sekarang (Rp 70.000)`

#### 3. Ketentuan & SOP (Checklist Wajib)
Teks ketentuan disajikan langsung di halaman (tanpa popup yang mengganggu):
1. **Jaminan Wajib:** Wajib menitipkan fisik e-KTP / SIM asli atas nama pemesan selama masa peminjaman.
2. **Higienitas Khusus:** Sleeping bag **dilarang dicuci sendiri** oleh penyewa demi menjaga kualitas isi polar. Sanitasi dan pencucian dilakukan oleh tim `kala.id`.
3. **Pemeriksaan Fisik Bersama:** Pengecekan ritsleting (*zipper*), *buckle*, dan jahitan dilakukan bersama sebelum barang dibawa.
4. **Keterlambatan:** Toleransi keterlambatan maksimal 2 jam dengan konfirmasi awal. Melebihi batas dikenakan denda Rp10.000/jam.
* **Persetujuan:**
  `[x] Saya telah membaca, memahami, dan menyetujui seluruh ketentuan & SOP sewa kala.id di atas.`

---

### Step 3: Pembayaran QRIS & Bukti Transfer

1. **Tampilan QRIS:**
   * Menampilkan gambar QRIS resmi `kala.id` yang jelas dan dapat di-scan oleh semua aplikasi m-Banking dan e-Wallet (BCA, Mandiri, BRI, GoPay, OVO, Dana).
   * Kotak nominal transfer tegas:
     $$\text{Nominal Transfer:} \quad \mathbf{Rp\,35.000}$$
     (Tersedia tombol satu-klik: *Salin Nominal*).
2. **Upload Bukti Transfer:**
   * Input berkas: Gambar bukti pembayaran (`.jpg`, `.jpeg`, `.png`, maksimal 5MB).
   * Menampilkan pratinjau (*preview*) gambar kecil setelah dipilih.
3. **Tombol Aksi Utama:**
   * Tombol: **"Kirim Bukti Pembayaran & Simpan Pesanan"**.
   * Setelah diklik, sistem memvalidasi kelengkapan, menyimpan rekaman ke MySQL melalui Prisma, mengunggah file bukti, dan menampilkan layar sukses.

---

### Step 4: Layar Sukses & Konfirmasi WhatsApp Otomatis

Tampilan konfirmasi bersih yang memberi instruksi lanjutan:
* Notifikasi:
  > **Pesanan Anda Berhasil Dicatat (ID: KALA-20261206-4821)**  
  > Bukti pembayaran Anda sedang menunggu verifikasi admin. Untuk mempercepat proses penyiapan alat, silakan konfirmasi langsung ke WhatsApp kami.

* **Tombol WhatsApp Instan:**  
  Membuka tautan `https://wa.me/6281234567890?text=...` dengan format pesan otomatis:

```text
Halo Admin kala.id, saya telah mengisi formulir sewa dan mengunggah bukti bayar:

• ID Pesanan: KALA-20261206-4821
• Nama Pemesan: Dimas Prasetyo
• WhatsApp: 081234567890
• Tujuan: Penanggungan via Jolotundo
• Titik Transit: Pos Porong (Arteri Selatan)
• Jadwal: 12/12/2026 s/d 14/12/2026 (2 Hari)
• Unit Disewa:
  - 1x Paket Solo Mandiri
  - 1x Kursi Lipat
• Pembayaran: DP 50% (Rp 35.000) dari Total Rp 70.000

Mohon diverifikasi pembayarannya. Terima kasih!
```

---

## 5. Spesifikasi Dashboard Admin (Internal Backoffice)

Akses admin dibatasi melalui rute otentikasi: `/admin/login` $\rightarrow$ `/admin/dashboard`.

### Menu 1: Pesanan Masuk (Incoming Orders & Verifikasi Pembayaran)
Fokus: Menyaring transaksi baru yang membutuhkan tindakan segera dari admin.
* **Indikator KPI:** Jumlah pesanan menunggu verifikasi hari ini.
* **Kolom Tabel:**
  1. ID Pesanan & Tanggal Transaksi
  2. Nama Pemesan & Link WhatsApp Cepat
  3. Rentang Tanggal Sewa & Durasi
  4. Produk yang Disewa
  5. Tipe Bayar (DP 50% atau Lunas) & Nominal
  6. Bukti Transfer: Tombol pratinjau modal gambar transfer yang diunggah pelanggan
  7. Aksi Cepat:
     * **Tombol "Verifikasi & Terima"**: Mengubah `paymentStatus = VERIFIED`, `orderStatus = CONFIRMED`, dan mengunci inventaris fisik terkait.
     * **Tombol "Tolak / Batal"**: Menolak bukti pembayaran dan membuka kembali slot inventaris.

---

### Menu 2: Data Transaksi (Lifecycle Manajemen Sewa)
Fokus: Mengawal status barang dari sebelum diambil, sedang dipakai di gunung, hingga kembali ke gudang.
* **Filter Status:** `Semua`, `Dikonfirmasi`, `Sedang Berjalan (Diambil)`, `Selesai`, `Dibatalkan`.
* **Fungsi Utama:**
  * **Pencatatan Serah Terima (Check-Out):** Mengubah status pesanan dari `CONFIRMED` menjadi `ACTIVE` saat penyewa mengambil alat di Pos Porong/Gempol dan menyerahkan jaminan identitas asli.
  * **Pelunasan Sisa Tagihan:** Tombol input pelunasan sisa 50% bagi penyewa yang sebelumnya hanya membayar DP.
  * **Pencatatan Kembali (Check-In):** Mengubah status menjadi `COMPLETED` setelah pengecekan fisik unit selesai dan identitas asli dikembalikan ke penyewa.
  * **Ekspor Data:** Fitur satu-klik untuk mengunduh rekap transaksi dalam format file `.csv`.

---

### Menu 3: Pengaturan Produk & Inventaris Fisik (Product & Inventory Settings)
Fokus: Mengontrol kesiapan unit di dunia nyata tanpa perlu merombak basis data secara manual.
1. **Status Fisik Unit Riil:**
   * Menampilkan daftar 8 unit fisik (`CARRIER-EIGER-01`, `CARRIER-EIGER-02`, `CARRIER-CONS-01`, `SB-POLAR-01`, `MATRAS-01`, `MATRAS-02`, `MATRAS-03`, `CHAIR-01`).
   * Sakelar Status per Aset: `READY` (Siap) $\leftrightarrow$ `MAINTENANCE` (Sedang dicuci / perbaikan).
   * *Dampak:* Jika admin menandai `SB-POLAR-01` sebagai `MAINTENANCE`, form publik secara otomatis menonaktifkan *Sleeping Bag* dan *Paket Solo Mandiri* sampai unit diaktifkan kembali.
2. **Katalog & Penyesuaian Harga:**
   * Pengubahan tarif harian paket atau produk satuan.
   * Tombol *Active/Inactive* untuk menyembunyikan paket tertentu dari formulir publik.

---

## 6. Spesifikasi Infrastruktur Server Proxmox VE

Aplikasi dirancang untuk berjalan secara mandiri (*self-hosted*) pada server fisik/node Proxmox.

```
[ Internet / Domain kala.id ]
              │
              ▼
   [ Cloudflare / Router Port Forward 80/443 ]
              │
              ▼
    [ Proxmox VE Host Node ]
              │
    ┌─────────┴──────────────────────────────────┐
    │                                            │
    ▼                                            ▼
[ LXC 101: App Server ]               [ LXC 102: Database Server ]
Ubuntu 24.04 LTS (2 vCPU, 2GB RAM)    Ubuntu 24.04 LTS (1 vCPU, 1GB RAM)
- Next.js Standalone (Port 3000)      - MySQL 8.0 Server (Port 3306)
- Node.js 20 LTS + PM2                - Private Network Only (10.10.10.x)
- Prisma Client Runtime               - Daily Proxmox vzdump Backup
- Nginx Reverse Proxy + Let's Encrypt
```

### A. Alokasi Resource LXC Container
1. **LXC App (Next.js & Reverse Proxy):**
   * OS: Ubuntu 24.04 LTS (Unprivileged Container)
   * Core: 2 vCPU
   * RAM: 2048 MB (Swap: 1024 MB)
   * Disk: 20 GB SSD
2. **LXC Database (MySQL):**
   * OS: Ubuntu 24.04 LTS
   * Core: 1–2 vCPU
   * RAM: 1024–2048 MB
   * Disk: 20 GB SSD (ZFS Pool dengan backup snapshot berkala)

### B. Konfigurasi Produksi Next.js Standalone
Di dalam file `next.config.js`:
```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone', // Memangkas dependensi node_modules hingga 80%
  images: {
    unoptimized: true, // Menghemat pemakaian CPU container saat render gambar
  },
};

module.exports = nextConfig;
```

### C. Alur Deployment & PM2 Service di Proxmox
File eksekusi aplikasi dikelola dengan `pm2` di dalam container aplikasi:

```bash
# 1. Update kode dan build
cd /var/www/kala-rental
git pull origin main
npm install
npx prisma generate
npx prisma migrate deploy
npm run build

# 2. Salin aset statis ke standalone build
cp -r public .next/standalone/
cp -r .next/static .next/standalone/.next/

# 3. Jalankan / Restart via PM2
pm2 restart kala-web || pm2 start .next/standalone/server.js --name "kala-web" -i 1
pm2 save
```

### D. Konfigurasi Nginx Reverse Proxy (SSL & File Upload)
```nginx
server {
    listen 80;
    server_name sewa.kala.id;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name sewa.kala.id;

    # SSL Certificate (Certbot Let's Encrypt)
    ssl_certificate /etc/letsencrypt/live/sewa.kala.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sewa.kala.id/privkey.pem;

    # Batas ukuran upload bukti transfer
    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## 7. Rencana Kerja Implementasi (Sprint Backlog)

1. **Sprint 1: Konfigurasi Proxmox & Setup Database**
   * Pembuatan container LXC MySQL & konfigurasi *user grant* privat.
   * Inisialisasi skema Prisma, pembuatan tabel, dan penyemaian data awal (*seeding*) untuk 8 unit fisik aset.
2. **Sprint 2: Pembuatan Availability Engine (API Real-time)**
   * Pembuatan algoritma pengecekan ketersediaan bentrok tanggal pada endpoint `/api/inventory/check`.
   * Pengecekan status siap pakai unit fisik terhadap tanggal yang diminta.
3. **Sprint 3: Pembangunan Form Pemesanan Publik (Clean UI)**
   * Pembangunan halaman formulir 3-langkah dengan Next.js App Router dan Tailwind CSS.
   * Integrasi QRIS display, upload bukti transfer multipart, dan penyimpanan pesanan berbasis Prisma `$transaction`.
   * Integrasi generator URL WhatsApp konfirmasi.
4. **Sprint 4: Dashboard Admin & Kontrol Aset**
   * Pembuatan tabel Pesanan Masuk, Data Transaksi, dan Pratinjau Modal Bukti Transfer.
   * Pembuatan sakelar status pemeliharaan unit fisik (`READY` vs `MAINTENANCE`).
   * Otentikasi proteksi rute `/admin/*` via Middleware Next.js.
5. **Sprint 5: Testing Beban, Simulasi Booking Bersamaan & Go-Live**
   * Uji coba pemesanan ganda di tanggal yang sama untuk memastikan ketersediaan unit fisik terkunci secara atomik.
   * Konfigurasi SSL Nginx, integrasi DNS domain `kala.id`, dan backup otomatis Proxmox VE.