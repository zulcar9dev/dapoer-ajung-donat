# PRD — Aplikasi Pencatatan Penjualan Toko Donat

**Status:** Draf MVP  
**Bahasa:** Indonesia  
**Platform sasaran:** Web responsif untuk smartphone dan tablet

## 1. Ringkasan

Aplikasi ini membantu pemilik toko donat mencatat penjualan harian, pesanan untuk waktu mendatang, stok donat siap jual, biaya harian, dan ringkasan usaha. Aplikasi wajib online. Data disimpan terpusat sehingga dapat diakses dari beberapa perangkat yang terhubung ke akun toko.

MVP berfokus pada pencatatan yang cepat dan mudah, bukan pada akuntansi lengkap, pengelolaan bahan baku, atau integrasi layanan pihak ketiga.

## 2. Masalah yang ingin diselesaikan

Pencatatan manual membuat pemilik sulit mengetahui penjualan hari ini, stok yang tersisa, pesanan yang harus disiapkan, dan perkiraan laba harian. Catatan juga tidak mudah diakses bersama dari beberapa perangkat.

## 3. Tujuan MVP

1. Memudahkan pencatatan transaksi donat satuan dan paket.
2. Mencatat pesanan untuk diambil atau dikirim pada waktu mendatang.
3. Menampilkan stok donat siap jual per rasa dan membantu menguranginya saat penjualan dicatat.
4. Menampilkan ringkasan penjualan dan perkiraan laba harian.
5. Menyediakan data yang sama di beberapa perangkat saat terhubung ke internet.

### Ukuran keberhasilan MVP

- Pengguna dapat mencatat transaksi rutin dengan cepat dan tanpa langkah yang membingungkan.
- Stok tidak pernah menjadi negatif akibat transaksi yang disimpan, termasuk saat beberapa perangkat digunakan bersamaan.
- Ringkasan penjualan dan biaya dapat dicocokkan dengan catatan harian toko.
- Pesanan yang diubah atau dibatalkan tidak menyebabkan pengurangan atau pengembalian stok ganda.

### Bukan tujuan MVP

- Tetap beroperasi tanpa internet.
- Menghitung stok bahan baku atau kebutuhan produksi.
- Menghitung laba per produk berdasarkan modal masing-masing produk.
- Integrasi otomatis dengan kurir, pembayaran, atau layanan akuntansi.
- Pengelolaan banyak cabang toko.

## 4. Pengguna dan asumsi

- Pengguna utama adalah pemilik toko.
- Aplikasi digunakan melalui smartphone atau tablet.
- Satu toko memiliki satu ruang data bersama yang dapat dibuka dari beberapa perangkat setelah pengguna masuk.
- MVP memakai akun toko. Pengaturan peran dan hak akses pegawai dapat ditambahkan kemudian.
- Koneksi internet diperlukan untuk masuk, membaca, dan menyimpan data.

## 5. Ruang lingkup fitur MVP

### 5.1 Produk dan harga

Pemilik dapat:

- Menambah, mengubah, dan menonaktifkan produk.
- Menentukan nama produk, jenis (donat satuan atau paket), harga jual, dan status aktif.
- Mengatur daftar rasa donat dan pilihan topping.
- Mengatur paket yang memungkinkan pelanggan memilih rasa donat.

Produk yang sudah pernah dipakai dalam transaksi tidak dihapus permanen; produk dapat dinonaktifkan agar riwayat transaksi tetap utuh.

### 5.2 Penjualan langsung

Pengguna dapat:

- Memilih satu atau beberapa produk, mengatur jumlah, memilih rasa paket, dan memilih topping untuk setiap donat.
- Melihat subtotal serta total. Harga donat sudah termasuk topping.
- Mencatat metode pembayaran yang dipakai. MVP dapat menyediakan pilihan tunai, transfer, dan QRIS yang dikelola sebagai pilihan sederhana.
- Menyimpan transaksi dengan waktu pencatatan otomatis.
- Melihat daftar transaksi dan rincian transaksi.

Setiap transaksi yang berhasil disimpan mengurangi stok donat polos sesuai rasa dan jumlah donat yang dijual, termasuk donat dalam paket. Pilihan topping dicatat per donat, tetapi topping tidak dihitung stoknya pada MVP. Transaksi yang dibatalkan perlu dikembalikan ke stok dan tidak dihitung sebagai penjualan.

### 5.3 Pesanan untuk waktu mendatang

Pesanan dapat berisi:

- Produk, jumlah, dan total harga.
- Rasa yang dipilih untuk setiap donat dalam paket.
- Pilihan topping per donat; harga topping sudah termasuk harga donat.
- Nama pelanggan dan nomor kontak (opsional).
- Tanggal dan waktu pesanan harus disiapkan atau dipenuhi.
- Jenis pemenuhan: diambil sendiri atau dikirim.
- Alamat untuk pesanan kirim.
- Ongkos kirim yang dibayar pelanggan dan biaya kurir, keduanya dimasukkan manual secara terpisah.
- Catatan pesanan (opsional).
- Status pesanan: **Baru**, **Siap**, **Selesai**, atau **Dibatalkan**.
- Status pembayaran sederhana: **Belum dibayar**, **Dibayar sebagian**, atau **Lunas**, beserta jumlah yang sudah dibayar.
- Pembayaran yang sudah diterima dicatat terpisah dari omzet; omzet pesanan masuk laporan saat pesanan selesai.

Saat pesanan dibuat, aplikasi memeriksa dan mengurangi stok donat polos yang dipesan agar stok tersebut tidak terjual dua kali. Pesanan yang belum selesai tidak dihitung sebagai penjualan selesai. Saat pesanan ditandai selesai, aplikasi mencatat penjualannya tanpa mengurangi stok untuk kedua kalinya. Pesanan yang dibatalkan tidak menjadi omzet; stok yang sudah dipesan dikembalikan sesuai jumlah donat yang masih layak dijual. Perubahan status dan stok harus dilakukan satu kali secara konsisten.

Jika jumlah atau rasa pesanan diubah, aplikasi mengembalikan alokasi stok lama, memeriksa stok untuk rincian baru, lalu menyimpan perubahan dan alokasi baru secara bersamaan. Jika pesanan dibatalkan setelah mulai disiapkan, pemilik menentukan jumlah donat yang masih layak dijual untuk dikembalikan ke stok; donat yang tidak layak dijual tidak dikembalikan.

### 5.4 Stok donat polos

- Stok dicatat berdasarkan rasa, dalam satuan jumlah donat polos yang siap diberi topping.
- Donat polos yang belum terjual pada akhir hari tetap menjadi stok untuk hari berikutnya.
- Pengguna dapat memasukkan atau menyesuaikan jumlah stok.
- Penjualan langsung mengurangi stok saat transaksi disimpan; pesanan mendatang mengurangi stok saat pesanan dibuat.
- Pilihan topping dicatat per donat, tetapi topping tidak memiliki pencatatan stok pada MVP.
- Aplikasi menampilkan stok tersedia.
- Jika jumlah yang hendak dijual melebihi stok, aplikasi memberi peringatan dan meminta pengguna memperbaiki jumlah atau stok sebelum menyimpan.
- Riwayat penyesuaian stok menyimpan waktu dan jumlah perubahan.

Pengelolaan stok ini merupakan catatan stok sederhana, bukan sistem produksi atau persediaan bahan baku.

### 5.5 Biaya harian dan ringkasan laba

- Pengguna dapat mencatat biaya harian dengan jumlah, tanggal, dan keterangan.
- Ringkasan harian menampilkan omzet dari transaksi selesai, total biaya yang dicatat, dan perkiraan laba: **omzet dikurangi biaya harian**.
- Ongkos kirim dicatat dua sisi: jumlah yang dibayar pelanggan dan biaya yang dibayarkan kepada kurir. Keduanya ditampilkan terpisah agar dampaknya terhadap perkiraan laba terlihat.
- Nilai laba adalah perkiraan operasional, bukan laporan akuntansi atau laba per produk.

### 5.6 Laporan

MVP menyediakan:

- Ringkasan penjualan hari ini.
- Jumlah transaksi selesai.
- Total penjualan menurut metode pembayaran.
- Total donat terjual per rasa dan produk/paket.
- Total biaya yang dicatat dan perkiraan laba harian.
- Daftar transaksi dan pesanan yang dapat difilter menurut tanggal dan status.

## 6. Alur utama

### Penjualan langsung

1. Pengguna membuka halaman penjualan.
2. Pengguna memilih produk, rasa paket, jumlah, dan topping untuk setiap donat.
3. Aplikasi menghitung total dan memeriksa stok.
4. Pengguna memilih metode pembayaran dan menyimpan transaksi.
5. Aplikasi menyimpan transaksi serta memperbarui stok.
6. Transaksi muncul pada riwayat dan ringkasan laporan.

### Pesanan mendatang

1. Pengguna membuat pesanan, mengisi produk, pilihan rasa dan topping per donat, waktu, dan cara pemenuhan.
2. Aplikasi memeriksa lalu mengurangi stok donat polos saat pesanan dibuat.
3. Untuk pengiriman, pengguna mengisi alamat, ongkos kirim yang dibayar pelanggan, serta biaya kurir secara manual.
4. Pengguna dapat mencatat pembayaran penuh atau sebagian.
5. Pengguna memperbarui status saat pesanan disiapkan dan dipenuhi.
6. Saat selesai, aplikasi mencatat penjualan tanpa mengurangi stok lagi.

### 6.1 Sketsa halaman MVP

Navigasi utama pada smartphone menggunakan menu ringkas: **Ringkasan**, **Penjualan**, **Pesanan**, dan **Lainnya**. Bagian **Lainnya** berisi **Stok**, **Produk**, **Biaya**, dan **Laporan**. Pada tablet, menu dapat ditampilkan tetap di sisi layar.

#### Ringkasan

```text
┌──────────────────────────────────┐
│ Ringkasan              Hari ini  │
├──────────────────────────────────┤
│ Penjualan       Biaya      Laba  │
│ Rp …            Rp …       Rp …  │
├──────────────────────────────────┤
│ Pesanan hari ini                 │
│ Baru …   Siap …   Perlu dikirim …│
├──────────────────────────────────┤
│ Stok donat polos                 │
│ Rasa A …   Rasa B …   Lihat stok │
├──────────────────────────────────┤
│ [Catat penjualan] [Buat pesanan] │
└──────────────────────────────────┘
```

#### Penjualan

```text
┌──────────────────────────────────┐
│ Penjualan                        │
├──────────────────────────────────┤
│ [Cari/pilih donat atau paket]    │
│ Item      Rasa   Topping   Jumlah│
│ Donat     …      …         …     │
│ [+ Tambah donat]                 │
├──────────────────────────────────┤
│ Total                 Rp …       │
│ Pembayaran: [Tunai ▾]            │
│ [Simpan penjualan]               │
└──────────────────────────────────┘
```

Untuk paket, pengguna memilih rasa setiap donat. Topping dapat dipilih per donat. Aplikasi menampilkan total donat per rasa dan memeriksa stok sebelum penyimpanan.

#### Pesanan

```text
┌──────────────────────────────────┐
│ Pesanan       [Hari ini ▾] [+]   │
├──────────────────────────────────┤
│ Baru                            │
│ Nama • jam • ambil/kirim • total │
│ Siap                            │
│ Nama • jam • alamat • total      │
├──────────────────────────────────┤
│ Detail pesanan                  │
│ Item/rasa/topping • pembayaran  │
│ Ongkir pelanggan • biaya kurir  │
│ Status: [Baru ▾]                │
└──────────────────────────────────┘
```

Saat membuat pesanan, aplikasi memeriksa dan mengurangi stok. Detail pesanan menampilkan tindakan untuk mengubah status, mencatat pembayaran, menyelesaikan, atau membatalkan pesanan.

#### Stok

```text
┌──────────────────────────────────┐
│ Stok donat polos       [+ Ubah]  │
├──────────────────────────────────┤
│ Rasa              Tersedia      │
│ Rasa A                …          │
│ Rasa B                …          │
│ Rasa C                …          │
├──────────────────────────────────┤
│ [Sesuaikan stok] [Riwayat stok]  │
└──────────────────────────────────┘
```

Stok yang tersisa tetap dibawa ke hari berikutnya. Penyesuaian stok meminta jumlah dan alasan singkat.

#### Produk, biaya, dan laporan

- **Produk:** daftar donat/paket, harga, rasa, pilihan topping, dan status aktif; tersedia tindakan tambah/edit.
- **Biaya:** daftar biaya per tanggal, tombol tambah biaya, jumlah, dan keterangan.
- **Laporan:** pilih rentang tanggal; tampilkan penjualan, metode pembayaran, jumlah terjual per rasa/produk, biaya, ongkos kirim pelanggan, biaya kurir, dan perkiraan laba.

Sketsa ini menunjukkan isi dan urutan informasi, bukan desain visual final.

Sketsa halaman akan dilanjutkan ke desain visual final sebelum implementasi.

## 7. Kebutuhan nonfungsional

- **Wajib online:** jika koneksi tidak tersedia, aplikasi memberi pesan yang jelas dan tidak mengklaim perubahan telah tersimpan.
- **Multi-perangkat:** data yang tersimpan harus terlihat di perangkat lain setelah dimuat atau diperbarui.
- **Konsistensi stok:** perubahan stok dan transaksi harus diproses secara aman agar dua perangkat tidak sama-sama menjual stok terakhir.
- **Keamanan:** pengguna harus masuk sebelum mengakses data toko; koneksi dan data akun dilindungi dengan praktik keamanan yang sesuai.
- **Kemudahan penggunaan:** tombol utama mudah dijangkau pada layar kecil dan alur pencatatan transaksi dibuat singkat.
- **Kegagalan penyimpanan:** aplikasi menampilkan keberhasilan hanya setelah server mengonfirmasi penyimpanan; pengguna dapat mencoba lagi jika gagal.

## 8. Kriteria penerimaan MVP

1. Pemilik dapat mengelola daftar rasa, pilihan topping, produk satuan, paket, dan harga.
2. Pengguna dapat menyimpan transaksi tunai maupun metode pembayaran lain yang tersedia, dengan rincian item dan total yang benar.
3. Transaksi mengurangi stok donat polos berdasarkan rasa; paket dengan rasa pilihan mengurangi stok sesuai rasa yang dipilih. Topping dicatat per donat dan tidak mengubah stok atau harga.
4. Aplikasi menolak atau memberi peringatan sebelum menyimpan penjualan yang melebihi stok.
5. Pengguna dapat membuat, mengubah status, dan membatalkan pesanan dengan informasi pengambilan/pengiriman yang diperlukan.
6. Pesanan mengurangi stok saat dibuat; saat diselesaikan, pesanan masuk laporan tanpa pengurangan stok kedua. Pembatalan mengembalikan stok.
7. Pengguna dapat mencatat biaya harian dan melihat omzet, biaya, serta perkiraan laba harian.
8. Data yang disimpan dari satu perangkat dapat diakses dari perangkat lain setelah tersambung ke internet dan masuk ke akun toko.
9. Saat offline atau server gagal, aplikasi tidak menampilkan transaksi sebagai berhasil tersimpan.
10. Perubahan pesanan mengembalikan alokasi stok lama dan menerapkan alokasi baru satu kali; jika perubahan gagal, pesanan dan stok tetap seperti semula.
11. Jika pesanan dibatalkan setelah mulai disiapkan, pemilik dapat menentukan jumlah donat yang masih layak dijual untuk dikembalikan ke stok.
12. Uji sebelum rilis mencakup kegagalan koneksi/server, dua perangkat yang mencoba menjual stok yang sama, serta perubahan dan pembatalan pesanan.

## 9. Di luar MVP

- Operasi offline dan sinkronisasi setelah perangkat kembali online.
- Stok tepung, gula, minyak, kemasan, dan bahan lainnya.
- Resep, perencanaan produksi, dan pencatatan donat kedaluwarsa.
- Laba per rasa/paket berdasarkan biaya modal masing-masing produk.
- Integrasi pembayaran, kurir, printer struk, dan marketplace.
- Diskon dan promosi kompleks, program loyalitas, serta pengelolaan pelanggan lengkap.
- Hak akses rinci untuk kasir dan pegawai.
- Banyak cabang dan pemindahan stok antarcabang.

## 10. Rekomendasi pengembangan setelah MVP

1. **Hak akses pegawai dan riwayat aktivitas** jika pegawai mulai memakai aplikasi.
2. **Modal per produk** agar laba dapat dihitung per rasa atau paket dengan lebih akurat.
3. **Produksi dan stok bahan baku** jika pencatatan stok donat siap jual sudah berjalan baik.
4. **Pengingat pesanan** dan tampilan jadwal pesanan harian.
5. **Ekspor laporan** ke CSV/Excel atau PDF.
6. **Integrasi pembayaran atau kurir** setelah alur manual terbukti sesuai kebutuhan toko.
7. **Dukungan offline** hanya jika kebutuhan lapangan menunjukkan internet sering tidak tersedia; fitur ini memerlukan rancangan sinkronisasi dan penanganan konflik tersendiri.

## 11. Keputusan yang sudah disepakati

- Pelanggan boleh memilih rasa dalam paket; harga paket tetap sama untuk semua pilihan rasa.
- Topping dipilih per donat dari daftar topping yang dikelola pemilik. Harga donat sudah termasuk topping dan stok topping tidak dihitung.
- **Sudah diputuskan:** stok donat polos yang belum terjual dibawa ke hari berikutnya.
- **Sudah diputuskan:** stok pesanan dikurangi saat pesanan dibuat dan dikembalikan jika pesanan dibatalkan.
- **Sudah diputuskan:** ongkos kirim dicatat sebagai jumlah yang dibayar pelanggan dan biaya kurir secara terpisah.
- Transaksi yang perlu dikoreksi dibatalkan lalu dibuat transaksi pengganti; riwayat transaksi lama tetap disimpan.
- Uang muka atau pembayaran sebagian dicatat sebagai uang yang sudah diterima; omzet pesanan dihitung saat pesanan selesai.
- Jika pesanan diubah, stok lama dilepas dan stok baru diperiksa serta dialokasikan secara otomatis dalam satu proses.
- Jika pesanan dibatalkan setelah mulai disiapkan, pemilik menentukan jumlah donat yang masih layak dijual untuk dikembalikan ke stok.
- Ukuran keberhasilan MVP mencakup pencatatan cepat, stok akurat, dan laporan yang dapat dicocokkan dengan catatan harian.
- Sketsa akan diteruskan ke desain visual final; seluruh fitur inti direncanakan rilis sebagai satu MVP utuh.
- Sebelum rilis, wajib menguji kegagalan koneksi/server, persaingan stok antarperangkat, serta perubahan dan pembatalan pesanan.
