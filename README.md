# Dapoer Ajung

Aplikasi pencatatan penjualan, pesanan, stok, biaya, dan laporan untuk toko donat **Dapoer Ajung**. Dibuat mobile-first dengan Next.js, Tailwind CSS, dan shadcn/ui.

## Menjalankan aplikasi

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

Akun demo:

- Email: `ajung@dapoer.id`
- Kata sandi: `dapoer123`

## Perintah

```bash
npm run dev      # server pengembangan
npm run lint     # pemeriksaan ESLint
npx tsc --noEmit # pemeriksaan TypeScript
npm run build    # build produksi
npm run start    # jalankan hasil build
```

## Fitur MVP

- **Ringkasan** — omzet hari ini, biaya, laba, pesanan, dan stok.
- **Penjualan** — pilih produk, atur rasa dan topping per donat, keranjang, metode pembayaran, dan riwayat transaksi.
- **Pesanan** — buat, ubah, siapkan, selesaikan, batalkan, serta catat pembayaran/DP pesanan.
- **Stok** — stok donat polos per rasa, penyesuaian manual, dan riwayat perubahan.
- **Produk** — kelola produk, rasa, topping, dan status aktif.
- **Biaya** — catat, ubah, dan hapus biaya harian.
- **Laporan** — rentang tanggal, omzet, biaya, laba, penerimaan per metode, penjualan per rasa/produk, dan daftar transaksi.
- **Lainnya** — profil, pintasan pengelolaan, simulasi offline, reset data demo, dan keluar.

## Catatan data

Saat ini aplikasi memakai API mock (`src/lib/api.ts`) dengan data contoh deterministik (`src/lib/mock-data.ts`). Perubahan disimpan di `localStorage` browser agar tetap ada saat halaman dimuat ulang, dan bisa dikembalikan ke data awal lewat menu **Lainnya → Reset data demo**. Semua halaman sudah interaktif dan siap dihubungkan ke API nyata dengan mengganti implementasi di `src/lib/api.ts`.

Aplikasi bersifat online-only: perubahan hanya dianggap berhasil setelah API mock/server mengonfirmasi. Mode offline demo tersedia di halaman **Lainnya**.
