# Dapoer Ajung

Aplikasi pencatatan penjualan, pesanan, stok, biaya, dan laporan untuk toko donat **Dapoer Ajung**. Dibuat mobile-first dengan Next.js, Tailwind CSS, dan shadcn/ui, dengan backend [InsForge](https://insforge.dev) (Postgres, Auth, dan RLS).

## Menjalankan aplikasi

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

Akun demo (dibuat oleh `npm run seed`):

- Email: `ajung@dapoer.id`
- Kata sandi: `dapoer123`

## Perintah

```bash
npm run dev              # server pengembangan
npm run seed             # buat akun pemilik + toko + produk awal (idempoten)
npm run test:concurrency # uji acceptance & konkurensi backend
npm run lint             # pemeriksaan ESLint
npx tsc --noEmit         # pemeriksaan TypeScript
npm run build            # build produksi
npm run start            # jalankan hasil build
```

## Deployment

Produksi di-host melalui InsForge Deployments (Vercel):

- URL: <https://enx2s6vm.insforge.site>
- Deploy ulang: `npx -y @insforge/cli deployments deploy .`
- Cek status: `npx -y @insforge/cli deployments status <id>`
- Env produksi dikelola dengan `npx -y @insforge/cli deployments env set <KEY> <value>`. Jangan mengandalkan `.env.local` karena file `.env*` tidak ikut diunggah.
- Wajib: `NEXT_PUBLIC_INSFORGE_URL`, `NEXT_PUBLIC_INSFORGE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, dan `NEXT_PUBLIC_DEMO_MODE=false`. `INSFORGE_API_KEY` tidak dipakai runtime dan tidak boleh disetel di deployment.

## Setup backend InsForge

1. Buat/link proyek InsForge, lalu salin kredensial ke `.env.local` (lihat `.env.example`).
2. Terapkan migration di folder `migrations/` secara berurutan melalui InsForge CLI (`insforge db migrations apply` atau alur proyek yang dipakai).
3. Jalankan `npm run seed` untuk membuat akun pemilik, toko, kategori, produk, dan stok awal. Jumlah stok awal diatur lewat `SEED_OPENING_STOCK` (default `96`); isi `0` jika ingin mulai dengan stok kosong.
4. Jalankan `npm run test:concurrency` untuk memastikan RPC bisnis, stok, dan idempotency berjalan benar. Uji ini memakai `INSFORGE_API_KEY` untuk mereset data demo di akhir, jadi jalankan hanya pada environment uji.

Variabel lingkungan penting:

| Variabel | Kegunaan |
| --- | --- |
| `NEXT_PUBLIC_INSFORGE_URL` | URL proyek InsForge |
| `NEXT_PUBLIC_INSFORGE_ANON_KEY` | Kunci publik untuk browser |
| `INSFORGE_API_KEY` | Hanya server/seed, jangan dipakai di browser |
| `NEXT_PUBLIC_SITE_URL` | URL publik aplikasi untuk metadata/Open Graph (`NEXT_PUBLIC_APP_URL` masih didukung sebagai alias) |
| `NEXT_PUBLIC_DEMO_MODE` | Menampilkan akun demo, mode offline, dan reset data (khusus development) |
| `NEXT_PUBLIC_DEMO_EMAIL` / `NEXT_PUBLIC_DEMO_PASSWORD` | Akun yang ditampilkan di halaman masuk saat mode demo aktif |
| `APP_TIMEZONE` | Zona waktu laporan, default `Asia/Makassar` |

## Arsitektur data

- Browser memanggil RPC InsForge yang ditandai `SECURITY DEFINER`; akses tulis langsung ke tabel dicabut.
- Autentikasi memakai cookie sesi InsForge lewat route `/api/auth/*`; Server Component memverifikasi sesi sebelum merender halaman.
- Server menghitung ulang harga dan total. Klien hanya mengirim `productId` dan `quantity`.
- Setiap penjualan/pesanan/pembayaran membawa `client_request_id` agar permintaan ganda tidak tercatat dua kali.
- Stok dikunci dengan `SELECT ... FOR UPDATE`, dicatat di ledger `stock_movements` yang append-only, dan dilindungi `CHECK (quantity >= 0)`.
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

Reset hanya tersedia di development (`NEXT_PUBLIC_DEMO_MODE=true`). Menu **Lainnya → Reset data demo** membersihkan transaksi uji dan mengembalikan stok ke stok awal; produk dan akun tetap ada. Di production tombol ini disembunyikan dan route `/api/dev/reset` mengembalikan 404.

Aplikasi bersifat online-only: perubahan hanya dianggap berhasil setelah server mengonfirmasi. Mode offline demo tersedia di halaman **Lainnya** untuk menguji penolakan perubahan.
