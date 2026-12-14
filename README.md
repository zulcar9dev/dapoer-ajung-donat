# Dapoer Ajung

Aplikasi pencatatan penjualan, pesanan, stok, biaya, dan laporan untuk toko donat **Dapoer Ajung**. Dibuat mobile-first dengan Next.js, Tailwind CSS, dan shadcn/ui, dengan backend **PostgreSQL** di VPS (Docker Compose) dan diakses melalui **Prisma ORM** dari server.

## Prasyarat

- Node.js 20+
- Database PostgreSQL (di VPS melalui Docker Compose, atau lokal untuk pengembangan) beserta string koneksinya (`DATABASE_URL`)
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
| `DATABASE_URL` | String koneksi PostgreSQL; hanya dibaca server, tidak pernah ke browser. Di produksi VPS dibentuk otomatis oleh Compose dari `POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB` |
| `AUTH_SECRET` | Kunci penandatanganan sesi JWT Auth.js; hanya server. Di VPS dipertahankan sama dengan environment sebelumnya agar sesi lama tetap berlaku |
| `NEXT_PUBLIC_SITE_URL` | URL publik aplikasi untuk metadata/Open Graph |
| `NEXT_PUBLIC_DEMO_MODE` | Menampilkan akun demo, mode offline, dan reset data (khusus development) |
| `NEXT_PUBLIC_DEMO_EMAIL` / `NEXT_PUBLIC_DEMO_PASSWORD` | Akun yang ditampilkan di halaman masuk saat mode demo aktif |
| `APP_TIMEZONE` | Zona waktu laporan, default `Asia/Makassar` |
| `CRON_SECRET` | Bearer token untuk endpoint cron rekap Telegram (`/api/cron/telegram-recap`); boleh sama dengan `TELEGRAM_WEBHOOK_SECRET` |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_WEBHOOK_SECRET` | Kredensial bot Telegram untuk scan struk via webhook |
| `TELEGRAM_OWNER_CHAT_ID` / `TELEGRAM_OWNER_USER_ID` | Batasan chat/pemilik yang diizinkan memakai bot (opsional) |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | API key dan model AI untuk OCR struk Telegram |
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

## Deployment (VPS IDCloudHost + Docker)

Produksi berjalan di satu VPS kecil (2 GB RAM) sebagai Docker Compose: aplikasi Next.js (image GHCR), PostgreSQL internal, dan Caddy sebagai reverse proxy HTTPS otomatis untuk `app.dapoerajung.my.id`. **Build tidak pernah terjadi di VPS** — GitHub Actions membangun image setiap push ke `main` (`.github/workflows/docker.yml`), VPS hanya menarik image jadi (`docker compose pull`).

1. **File produksi** tinggal di folder `deploy/` repo ini (`Dockerfile` di root). Di VPS, salin `deploy/docker-compose.yml`, `deploy/Caddyfile`, dan `deploy/.env.production.example` ke `/opt/dapoer`, lalu buat `.env` dari contoh itu (`chmod 600`) dan isi nilainya (password database, `AUTH_SECRET`, kredensial Telegram/OpenRouter). `DATABASE_URL` dibentuk otomatis oleh Compose dari `POSTGRES_*`.
2. **Build & start:** image memakai Next.js `output: "standalone"`; CMD-nya menjalankan `prisma migrate deploy` lalu `node server.js`. Variabel `NEXT_PUBLIC_*` adalah build-time: diatur sebagai repo **Variables** di GitHub Actions (bawaan workflow: `NEXT_PUBLIC_SITE_URL=https://app.dapoerajung.my.id`), bukan di `.env` VPS.
3. **Migrasi & data awal:** migrasi diterapkan otomatis saat container app mulai. Deploy pertama ke database kosong: restore dump lama ke service `db` **sebelum** menyalakan `app` (urutan lengkap di `deploy/README.md`). Skrip `npm run seed` hanya untuk database pengembangan yang masih kosong.
4. **Webhook & cron:** setelah HTTPS publik aktif, daftarkan webhook Telegram ke `https://app.dapoerajung.my.id/api/telegram/webhook`, dan jadwalkan panggilan `/api/cron/telegram-recap` dari crontab VPS (bukan timer dalam proses). Jadwal backup `pg_dump` juga dicatat di `deploy/README.md`.
5. **Healthcheck:** diarahkan ke path `/` (Compose juga memasang healthcheck Node ke endpoint yang sama).

Panduan langkah demi langkah (salin file, restore dump, webhook, update & rollback, backup terjadwal) ada di [`deploy/README.md`](deploy/README.md).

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
