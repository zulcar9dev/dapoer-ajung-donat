# PRD — Aplikasi Pencatatan Penjualan Toko Kue

**Status:** Draf MVP  
**Bahasa:** Indonesia  
**Platform sasaran:** Web responsif untuk smartphone dan tablet

## 1. Ringkasan

Aplikasi ini membantu pemilik toko kue mencatat penjualan harian, pesanan untuk waktu mendatang, stok produk siap jual, biaya harian, dan ringkasan usaha. MVP dimulai dengan produk donat, tetapi katalog dirancang agar produk kue lain dapat ditambahkan tanpa membuat alur atau struktur data baru untuk setiap jenis kue. Aplikasi wajib online. Data disimpan terpusat sehingga dapat diakses dari beberapa perangkat yang terhubung ke akun toko.

MVP berfokus pada pencatatan yang cepat dan mudah, bukan pada akuntansi lengkap, pengelolaan bahan baku, atau integrasi layanan pihak ketiga.

## 2. Masalah yang ingin diselesaikan

Pencatatan manual membuat pemilik sulit mengetahui penjualan hari ini, stok yang tersisa, pesanan yang harus disiapkan, dan perkiraan laba harian. Catatan juga tidak mudah diakses bersama dari beberapa perangkat.

## 3. Tujuan MVP

1. Memudahkan pencatatan transaksi produk satuan dan paket, dimulai dari donat.
2. Mencatat pesanan untuk diambil atau dikirim pada waktu mendatang.
3. Menampilkan stok per produk dalam satuan yang sesuai dan menguranginya saat penjualan dicatat.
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
- Menentukan nama produk, kategori, jenis (satuan atau paket), satuan stok, harga jual, dan status aktif.
- Untuk produk satuan, menetapkan satuan stok, misalnya buah atau potong. Pada MVP, produk donat menggunakan satuan buah.
- Untuk produk paket, menentukan harga dan produk serta jumlah setiap isi paket. Isi paket dapat memakai produk yang stoknya dikelola; stok paket yang tersedia dihitung dari stok produk isinya.
- Memulai MVP dengan kategori Donat. Kategori kue tradisional dan kue modern dapat ditambahkan kemudian tanpa membuat struktur data khusus per kategori.
- Tidak menyediakan pilihan rasa atau topping pada MVP. Produk donat menggunakan satu harga jual; rasa dan topping tidak dicatat sebagai pilihan atau stok terpisah.

Produk yang sudah pernah dipakai dalam transaksi tidak dihapus permanen; produk dapat dinonaktifkan agar riwayat transaksi tetap utuh.

### 5.2 Penjualan langsung

Pengguna dapat:

- Memilih satu atau beberapa produk dan mengatur jumlah.
- Melihat subtotal serta total. Harga per donat sama; harga paket mengikuti harga tetap yang diatur untuk produk paket.
- Mencatat metode pembayaran yang dipakai. MVP dapat menyediakan pilihan tunai, transfer, dan QRIS yang dikelola sebagai pilihan sederhana.
- Menyimpan transaksi dengan waktu pencatatan otomatis.
- Melihat daftar transaksi dan rincian transaksi.

Setiap transaksi yang berhasil disimpan mengurangi stok produk berdasarkan satuan dan jumlah yang dijual. Penjualan paket mengurangi stok setiap produk isi sebanyak jumlah di dalam paket dikalikan jumlah paket. Transaksi yang dibatalkan perlu mengembalikan stok dan tidak dihitung sebagai penjualan.

### 5.3 Pesanan untuk waktu mendatang

Pesanan dapat berisi:

- Produk, jumlah, dan total harga.
- Nama pelanggan dan nomor kontak (opsional).
- Tanggal dan waktu pesanan harus disiapkan atau dipenuhi.
- Jenis pemenuhan: diambil sendiri atau dikirim.
- Alamat untuk pesanan kirim.
- Ongkos kirim yang dibayar pelanggan dan biaya kurir, keduanya dimasukkan manual secara terpisah.
- Catatan pesanan (opsional).
- Status pesanan: **Baru**, **Siap**, **Selesai**, atau **Dibatalkan**.
- Status pembayaran sederhana: **Belum dibayar**, **Dibayar sebagian**, atau **Lunas**, beserta jumlah yang sudah dibayar.
- Pembayaran yang sudah diterima dicatat terpisah dari omzet; omzet pesanan masuk laporan saat pesanan selesai.

Saat pesanan dibuat, aplikasi memeriksa dan mengurangi stok setiap produk yang dipesan agar stok tersebut tidak terjual dua kali. Pesanan yang belum selesai tidak dihitung sebagai penjualan selesai. Saat pesanan ditandai selesai, aplikasi mencatat penjualannya tanpa mengurangi stok untuk kedua kalinya. Pesanan yang dibatalkan tidak menjadi omzet; stok yang sudah dipesan dikembalikan sesuai jumlah produk yang masih layak dijual. Perubahan status dan stok harus dilakukan satu kali secara konsisten.

Jika jumlah atau produk dalam pesanan diubah, aplikasi mengembalikan alokasi stok lama, memeriksa stok untuk rincian baru, lalu menyimpan perubahan dan alokasi baru secara bersamaan. Jika pesanan dibatalkan setelah mulai disiapkan, pemilik menentukan jumlah setiap produk yang masih layak dijual untuk dikembalikan ke stok; produk yang tidak layak dijual tidak dikembalikan.

### 5.4 Stok produk

- Stok dicatat per produk dalam satuan yang ditetapkan pada produk tersebut.
- Stok produk siap jual yang belum terjual pada akhir hari tetap menjadi stok untuk hari berikutnya.
- Pengguna dapat memasukkan atau menyesuaikan jumlah stok.
- Penjualan langsung mengurangi stok saat transaksi disimpan; pesanan mendatang mengurangi stok produk saat pesanan dibuat.
- Produk paket mengurangi stok setiap produk isi sesuai komposisi paket. Jumlah paket yang dapat dijual mengikuti stok produk isinya.
- Aplikasi menampilkan stok tersedia.
- Jika jumlah yang hendak dijual melebihi stok, aplikasi memberi peringatan dan meminta pengguna memperbaiki jumlah atau stok sebelum menyimpan.
- Riwayat penyesuaian stok menyimpan waktu dan jumlah perubahan.

Pengelolaan stok ini merupakan catatan stok sederhana untuk produk siap jual, bukan sistem produksi atau persediaan bahan baku.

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
- Jumlah terjual per produk dan kategori.
- Total biaya yang dicatat dan perkiraan laba harian.
- Daftar transaksi dan pesanan yang dapat difilter menurut tanggal dan status.

## 6. Alur utama

### Penjualan langsung

1. Pengguna membuka halaman penjualan.
2. Pengguna memilih produk dan jumlah.
3. Aplikasi menghitung total dan memeriksa stok.
4. Pengguna memilih metode pembayaran dan menyimpan transaksi.
5. Aplikasi menyimpan transaksi serta memperbarui stok.
6. Transaksi muncul pada riwayat dan ringkasan laporan.

### Pesanan mendatang

1. Pengguna membuat pesanan, mengisi produk, jumlah, waktu, dan cara pemenuhan.
2. Aplikasi memeriksa lalu mengurangi stok produk saat pesanan dibuat.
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
│ Stok produk                      │
│ … produk perlu perhatian         │
├──────────────────────────────────┤
│ [Catat penjualan] [Buat pesanan] │
└──────────────────────────────────┘
```

#### Penjualan

```text
┌──────────────────────────────────┐
│ Penjualan                        │
├──────────────────────────────────┤
│ [Cari/pilih produk atau paket]   │
│ Produk              Harga  Jumlah│
│ Donat polos         Rp …      …  │
│ [+ Tambah produk]                │
├──────────────────────────────────┤
│ Total                 Rp …       │
│ Pembayaran: [Tunai ▾]            │
│ [Simpan penjualan]               │
└──────────────────────────────────┘
```

Untuk paket, jumlah stok yang dikurangi ditentukan oleh isi paket yang telah diatur pemilik. Aplikasi menampilkan rincian produk yang akan dikeluarkan beserta jumlah dan satuannya, lalu memeriksa stok sebelum penyimpanan.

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
│ Produk/jumlah • pembayaran      │
│ Ongkir pelanggan • biaya kurir  │
│ Status: [Baru ▾]                │
└──────────────────────────────────┘
```

Saat membuat pesanan, aplikasi memeriksa dan mengurangi stok. Detail pesanan menampilkan tindakan untuk mengubah status, mencatat pembayaran, menyelesaikan, atau membatalkan pesanan.

#### Stok

```text
┌──────────────────────────────────┐
│ Stok produk            [+ Ubah]  │
├──────────────────────────────────┤
│ Produk            Stok tersedia  │
│ Donat polos       … buah         │
│ Kue lain          … potong       │
├──────────────────────────────────┤
│ [Sesuaikan stok] [Riwayat stok]  │
└──────────────────────────────────┘
```

Stok yang tersisa tetap dibawa ke hari berikutnya. Penyesuaian stok meminta jumlah dan alasan singkat.

#### Produk, biaya, dan laporan

- **Produk:** daftar produk, kategori, jenis, satuan, harga, komposisi paket, dan status aktif; tersedia tindakan tambah/edit.
- **Biaya:** daftar biaya per tanggal, tombol tambah biaya, jumlah, dan keterangan.
- **Laporan:** pilih rentang tanggal; tampilkan penjualan, metode pembayaran, jumlah terjual per produk/kategori, biaya, ongkos kirim pelanggan, biaya kurir, dan perkiraan laba.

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

1. Pemilik dapat mengelola produk dengan nama, kategori, jenis, satuan, harga, status aktif, dan komposisi paket bila diperlukan. MVP dimulai dengan kategori Donat dan tidak mengelola rasa atau topping.
2. Pengguna dapat menyimpan transaksi tunai maupun metode pembayaran lain yang tersedia, dengan rincian item dan total yang benar.
3. Transaksi mengurangi stok produk sesuai satuan dan jumlahnya; setiap paket mengurangi stok seluruh produk isi sesuai komposisi paket.
4. Produk satuan dapat memakai satuan stok yang ditentukan pada produknya; paket hanya dapat dijual jika stok semua isi paket mencukupi.
5. Aplikasi menolak atau memberi peringatan sebelum menyimpan penjualan yang melebihi stok.
6. Pengguna dapat membuat, mengubah status, dan membatalkan pesanan dengan informasi pengambilan/pengiriman yang diperlukan.
7. Pesanan mengurangi stok saat dibuat; saat diselesaikan, pesanan masuk laporan tanpa pengurangan stok kedua. Pembatalan mengembalikan stok yang masih layak dijual.
8. Pengguna dapat mencatat biaya harian dan melihat omzet, biaya, serta perkiraan laba harian.
9. Data yang disimpan dari satu perangkat dapat diakses dari perangkat lain setelah tersambung ke internet dan masuk ke akun toko.
10. Saat offline atau server gagal, aplikasi tidak menampilkan transaksi sebagai berhasil tersimpan.
11. Perubahan pesanan mengembalikan alokasi stok lama dan menerapkan alokasi baru satu kali; jika perubahan gagal, pesanan dan stok tetap seperti semula.
12. Jika pesanan dibatalkan setelah mulai disiapkan, pemilik dapat menentukan jumlah setiap produk yang masih layak dijual untuk dikembalikan ke stok.
13. Uji sebelum rilis mencakup kegagalan koneksi/server, dua perangkat yang mencoba menjual stok yang sama, serta perubahan dan pembatalan pesanan.

## 9. Di luar MVP

- Operasi offline dan sinkronisasi setelah perangkat kembali online.
- Stok tepung, gula, minyak, kemasan, dan bahan baku lainnya.
- Resep, perencanaan produksi, dan pencatatan donat kedaluwarsa.
- Laba per produk berdasarkan biaya modal masing-masing produk.
- Integrasi pembayaran, kurir, printer struk, dan marketplace.
- Diskon dan promosi kompleks, program loyalitas, serta pengelolaan pelanggan lengkap.
- Hak akses rinci untuk kasir dan pegawai.
- Banyak cabang dan pemindahan stok antarcabang.

## 10. Rekomendasi pengembangan setelah MVP

1. **Hak akses pegawai dan riwayat aktivitas** jika pegawai mulai memakai aplikasi.
2. **Modal per produk** agar laba dapat dihitung per produk dengan lebih akurat.
3. **Produksi dan stok bahan baku** jika pencatatan stok produk siap jual sudah berjalan baik.
4. **Pengingat pesanan** dan tampilan jadwal pesanan harian.
5. **Ekspor laporan** ke CSV/Excel atau PDF.
6. **Integrasi pembayaran atau kurir** setelah alur manual terbukti sesuai kebutuhan toko.
7. **Dukungan offline** hanya jika kebutuhan lapangan menunjukkan internet sering tidak tersedia; fitur ini memerlukan rancangan sinkronisasi dan penanganan konflik tersendiri.

## 11. Keputusan yang sudah disepakati

- Tidak ada pilihan rasa atau topping dalam MVP; produk donat menggunakan satu harga jual.
- Katalog produk bersifat umum dan memiliki kategori serta satuan stok. MVP dimulai dengan kategori Donat dan satuan buah; produk kue tradisional atau modern dapat ditambahkan kemudian sebagai data produk.
- Produk satuan dan paket tetap didukung. Paket memiliki harga dan komposisi produk yang diatur pemilik; stok dihitung pada setiap produk isi.
- Stok produk siap jual yang belum terjual dibawa ke hari berikutnya.
- **Sudah diputuskan:** stok pesanan dikurangi saat pesanan dibuat dan dikembalikan jika pesanan dibatalkan.
- **Sudah diputuskan:** ongkos kirim dicatat sebagai jumlah yang dibayar pelanggan dan biaya kurir secara terpisah.
- Transaksi yang perlu dikoreksi dibatalkan lalu dibuat transaksi pengganti; riwayat transaksi lama tetap disimpan.
- Uang muka atau pembayaran sebagian dicatat sebagai uang yang sudah diterima; omzet pesanan dihitung saat pesanan selesai.
- Jika pesanan diubah, stok lama dilepas dan stok baru diperiksa serta dialokasikan secara otomatis dalam satu proses.
- Jika pesanan dibatalkan setelah mulai disiapkan, pemilik menentukan jumlah setiap produk yang masih layak dijual untuk dikembalikan ke stok.
- Ukuran keberhasilan MVP mencakup pencatatan cepat, stok akurat, dan laporan yang dapat dicocokkan dengan catatan harian.
- Sketsa akan diteruskan ke desain visual final; seluruh fitur inti direncanakan rilis sebagai satu MVP utuh.
- Sebelum rilis, wajib menguji kegagalan koneksi/server, persaingan stok antarperangkat, serta perubahan dan pembatalan pesanan.
