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

- **Ringkasan** — omzet hari ini, biaya, laba, pesanan, dan stok tiap produk satuan.
- **Penjualan** — pilih produk satuan atau paket, atur jumlah, keranjang, metode pembayaran, dan riwayat transaksi.
- **Pesanan** — buat, ubah, siapkan, selesaikan, batalkan, serta catat pembayaran/DP pesanan.
- **Stok** — stok per produk satuan dalam satuannya, penyesuaian manual, dan riwayat perubahan per produk.
- **Produk** — kelola produk satuan (nama, kategori, satuan, harga, status aktif) dan paket berbasis komposisi produk. Tanpa pilihan rasa atau topping.
- **Biaya** — catat, ubah, dan hapus biaya harian.
- **Laporan** — rentang tanggal, omzet, biaya, laba, penerimaan per metode, penjualan per produk dan per kategori, serta daftar transaksi.
- **Lainnya** — profil, pintasan pengelolaan, simulasi offline, reset data demo, dan keluar.

## Model produk & stok

- **Produk satuan** memiliki stok sendiri, dicatat dalam satuan produk (misalnya `buah`).
- **Paket** tidak punya stok sendiri. Paket berisi satu atau lebih produk satuan, dan ketersediaannya dihitung dari stok setiap isi paket. Paket tidak boleh berisi paket lain.
- Menjual paket mengurangi stok setiap produk isi sesuai komposisi × jumlah paket.
- Pesanan mengurangi stok saat pesanan dibuat. Menyelesaikan pesanan tidak mengurangi stok lagi. Membatalkan pesanan mengembalikan jumlah per produk yang masih layak dijual.
- Mengubah pesanan melepas alokasi lama, memeriksa alokasi baru, lalu menyimpan perubahan secara atomik.
- Riwayat transaksi menyimpan salinan komposisi paket, sehingga laporan lama tidak berubah saat komposisi paket diedit.
- Stok tidak pernah boleh negatif.

## Catatan data

Saat ini aplikasi memakai API mock (`src/lib/api.ts`) dengan data contoh deterministik (`src/lib/mock-data.ts`). Perubahan disimpan di `localStorage` browser (key `dapoer_demo_db_v3`) agar tetap ada saat halaman dimuat ulang, dan bisa dikembalikan ke data awal lewat menu **Lainnya → Reset data demo**. Semua halaman sudah interaktif dan siap dihubungkan ke API nyata dengan mengganti implementasi di `src/lib/api.ts`.

Batasan penting: data demo hanya tersimpan di browser perangkat yang dipakai. Data **belum tersinkron antarperangkat**, dan dua tab/perangkat yang membuka aplikasi bersamaan bisa saling menimpa perubahan stok. Backend terpusat belum dikerjakan.

Aplikasi bersifat online-only: perubahan hanya dianggap berhasil setelah API mock/server mengonfirmasi. Mode offline demo tersedia di halaman **Lainnya**.
