# Dapoer Ajung

Aplikasi pencatatan penjualan, pesanan, stok, biaya, dan laporan untuk toko donat **Dapoer Ajung**. Dibuat mobile-first dengan Next.js, Tailwind CSS, dan shadcn/ui, dengan backend **PostgreSQL** yang di-host di Railway dan diakses melalui **Prisma ORM** dari server.

## Prasyarat

- Node.js 20+
- Database PostgreSQL (Railway atau lokal) beserta string koneksinya (`DATABASE_URL`)
- `AUTH_SECRET` untuk Auth.js

## Menjalankan aplikasi

```bash
cp .env.example .env.local   # lalu isi DATABASE_URL dan AUTH_SECRET
npx prisma migrate deploy    # atau `npx prisma migrate dev` saat pengembangan
npm run seed
npm run dev
```

Buka `http://localhost:3000`.

Akun demo dibuat oleh `npm run seed` mengikuti `SEED_OWNER_EMAIL` dan `SEED_OWNER_PASSWORD` (default: `ajung@dapoer.id` / `dapoer123`).

## Variabel lingkungan

| Variabel | Kegunaan |
| --- | --- |
| `DATABASE_URL` | String koneksi PostgreSQL; hanya dibaca server, tidak pernah ke browser |
| `AUTH_SECRET` | Kunci penandatanganan sesi JWT Auth.js; hanya server |
| `NEXT_PUBLIC_SITE_URL` | URL publik aplikasi untuk metadata/Open Graph |
| `NEXT_PUBLIC_DEMO_MODE` | Menampilkan akun demo, mode offline, dan reset data (khusus development) |
| `NEXT_PUBLIC_DEMO_EMAIL` / `NEXT_PUBLIC_DEMO_PASSWORD` | Akun yang ditampilkan di halaman masuk saat mode demo aktif |
| `APP_TIMEZONE` | Zona waktu laporan, default `Asia/Makassar` |
| `SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD` | Kredensial akun pemilik yang dibuat skrip seed |
| `SEED_STORE_NAME` | Nama toko yang dibuat skrip seed |
| `SEED_OPENING_STOCK` | Jumlah stok awal saat seed (default `96`; isi `0` untuk mulai kosong) |

## Perintah

```bash
npm run dev              # server pengembangan
npm run build            # build produksi
npm run start            # jalankan hasil build
npm run lint             # pemeriksaan ESLint
npm run typecheck        # pemeriksaan TypeScript
npm run seed             # buat akun pemilik + toko + produk awal (idempoten)
npm run test:concurrency # uji acceptance & konkurensi backend
npx prisma migrate deploy # terapkan migrasi skema ke database
npx prisma migrate dev   # buat/terapkan migrasi saat pengembangan
npx prisma generate      # buat Prisma Client
```

## Deployment (Railway)

Produksi berjalan sebagai dua layanan Railway: layanan Next.js dan layanan PostgreSQL.

1. **New Project → Deploy from GitHub**, lalu pilih repositori ini agar auto-deploy berjalan dari Git.
2. **Add PostgreSQL** untuk membuat layanan database pada proyek yang sama.
3. Set **Variables** di layanan Next.js: `DATABASE_URL` (referensikan kredensial PostgreSQL) dan `AUTH_SECRET`, beserta variabel lain yang diperlukan (mis. `NEXT_PUBLIC_SITE_URL`, `APP_TIMEZONE`, `NEXT_PUBLIC_DEMO_MODE=false`). `DATABASE_URL` dan `AUTH_SECRET` tidak boleh dikirim ke browser dan tidak dibaca dari `.env.local` di produksi.
4. **Build & start** ditangani otomatis oleh Railpack (`npm ci` → `postinstall` menjalankan `prisma generate` → `npm run build`). **Start command:** `npm run start`.
5. Migrasi diterapkan otomatis: skrip `start` menjalankan `prisma migrate deploy` sebelum `next start`, jadi skema selalu mutakhir saat aplikasi mulai. Untuk data awal, jalankan `node scripts/seed.mjs` di dalam layanan (mis. `railway ssh --service <nama-layanan> node scripts/seed.mjs`).
6. **Healthcheck:** arahkan ke path `/`.

## Arsitektur data

- Browser tidak pernah mengakses database secara langsung; semua operasi data melewati Route Handler / Server Action di server yang memakai Prisma Client. Prisma menangani skema/migrasi (`prisma/schema.prisma`) dan akses data bertipe, sedangkan penulisan bisnis atomik memanggil fungsi SQL di PostgreSQL.
- Autentikasi memakai Auth.js (NextAuth v5) dengan Credentials provider; kata sandi di-hash dengan Argon2id dan sesi disimpan pada cookie JWT.
- Otorisasi hanya di lapisan aplikasi: keanggotaan toko diperiksa di server sebelum setiap operasi. Tidak memakai Row Level Security.
- Penyesuaian dari InsForge: `auth.uid()` diganti variabel sesi `app.user_id` yang disetel server dan `auth.users(id)` diganti tabel milik proyek `public.users(id)`; policy RLS serta grant ke role `anon`/`authenticated` dihapus.
- Server menghitung ulang harga dan total. Klien hanya mengirim `productId` dan `quantity`.
- Setiap penjualan/pesanan/pembayaran membawa `client_request_id` unik agar permintaan ganda tidak tercatat dua kali.
- Logika bisnis berjalan sebagai fungsi SQL di PostgreSQL (hasil port dari migrasi InsForge di `prisma/migrations`) yang dipanggil dari server melalui Prisma (`$queryRaw`/`$transaction`). Setiap penulisan berjalan dalam satu transaksi PostgreSQL, saldo stok dikunci dengan `SELECT ... FOR UPDATE`, dicatat di ledger `stock_movements` yang append-only, dan dilindungi `CHECK (quantity >= 0)`, sehingga stok tidak pernah negatif walau beberapa perangkat menulis bersamaan.
- Snapshot nama, harga, kategori, satuan, dan komposisi paket disimpan pada item transaksi agar laporan lama tidak berubah saat produk diedit.
- Data disinkronkan antarperangkat: React Query memuat ulang saat jendela kembali aktif dan setiap 30 detik.

## Model produk & stok

- **Produk satuan** memiliki stok sendiri, dicatat dalam satuan produk (misalnya `buah`).
- **Paket** tidak punya stok sendiri. Paket berisi satu atau lebih produk satuan, dan ketersediaannya dihitung dari stok setiap isi paket. Paket tidak boleh berisi paket lain.
- Menjual paket mengurangi stok setiap produk isi sesuai komposisi × jumlah paket.
- Pesanan mengurangi stok saat pesanan dibuat. Menyelesaikan pesanan tidak mengurangi stok lagi. Membatalkan pesanan mengembalikan jumlah per produk yang masih layak dijual.
- Mengubah pesanan melepas alokasi lama, memeriksa alokasi baru, lalu menyimpan perubahan secara atomik.
- Setelah produk dipakai transaksi, tipe dan satuannya dikunci; nama, kategori, harga, deskripsi, dan status tetap bisa diubah.
- Stok tidak pernah boleh negatif.

## Fitur MVP

- **Ringkasan** — omzet hari ini, biaya, laba, pesanan, dan stok tiap produk satuan.
- **Penjualan** — pilih produk satuan atau paket, atur jumlah, keranjang, metode pembayaran, dan riwayat transaksi.
- **Pesanan** — buat, ubah, siapkan, selesaikan, batalkan, serta catat pembayaran/DP pesanan.
- **Stok** — stok per produk satuan dalam satuannya, penyesuaian manual, dan riwayat perubahan per produk.
- **Produk** — kelola produk satuan (nama, kategori, satuan, harga, status aktif) dan paket berbasis komposisi produk. Tanpa pilihan rasa atau topping.
- **Biaya** — catat, ubah, dan hapus biaya harian.
- **Laporan** — rentang tanggal, omzet, biaya, laba, penerimaan per metode, penjualan per produk dan per kategori, serta daftar transaksi.
- **Lainnya** — profil, pintasan pengelolaan, simulasi offline, reset data demo (development), dan keluar.

## Reset data

Reset hanya tersedia di development (`NEXT_PUBLIC_DEMO_MODE=true`). Menu **Lainnya → Reset data demo** membersihkan transaksi uji dan mengembalikan stok ke stok awal; produk dan akun tetap ada. Route memverifikasi sesi pengguna, lalu menjalankan reset di server melalui Prisma: penjualan, pesanan, biaya, dan penghitung kode dihapus, saldo stok dikembalikan ke total pergerakan `opening`, dan pergerakan stok lain dihapus. Di production tombol ini disembunyikan dan route `/api/dev/reset` mengembalikan 404.

Aplikasi bersifat online-only: perubahan hanya dianggap berhasil setelah server mengonfirmasi. Mode offline demo tersedia di halaman **Lainnya** untuk menguji penolakan perubahan.
