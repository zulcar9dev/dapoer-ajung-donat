# PRD — Aplikasi Pencatatan Penjualan Toko Kue

**Status:** Draf MVP, diselaraskan dengan aplikasi aktif (24 November 2026); migrasi deployment ke Railway (app + PostgreSQL) sedang berjalan  
**Bahasa:** Indonesia  
**Platform sasaran:** Web responsif untuk smartphone dan tablet

## 1. Ringkasan

Aplikasi ini membantu pemilik toko kue mencatat penjualan harian, pesanan mendatang, stok produk siap jual, biaya, dan laporan usaha. Katalog mendukung produk umum; data awal Dapoer Ajung berisi kategori Donat, produk Donat, serta paket 4, 6, 12, dan 24. Aplikasi wajib online. Data disimpan terpusat di PostgreSQL yang di-host di Railway dan dapat diakses dari beberapa perangkat setelah pengguna masuk.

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
- Pengguna masuk dengan email dan kata sandi. Beberapa perangkat memakai akun yang sama untuk mengakses toko.
- Aplikasi saat ini belum menyediakan pengelolaan anggota atau hak akses kasir. Walau skema backend memiliki peran owner/staff, pembatasan hak akses berdasarkan peran belum diterapkan pada fungsi bisnis.
- Koneksi internet diperlukan untuk masuk, membaca, dan menyimpan data.

## 5. Ruang lingkup fitur MVP

### 5.1 Produk dan harga

Pemilik dapat:

- Menambah, mengubah, dan menonaktifkan produk.
- Menentukan nama produk, kategori, jenis (satuan atau paket), satuan stok, harga jual, dan status aktif.
- Kategori dapat ditulis saat produk dibuat; kategori yang belum ada dibuat oleh aplikasi.
- Untuk produk satuan, menetapkan satuan stok, misalnya buah atau potong. Pada MVP, produk donat menggunakan satuan buah.
- Untuk produk paket, menentukan harga dan produk serta jumlah setiap isi paket. Isi paket hanya boleh berupa produk satuan yang aktif, bukan paket lain. Stok paket yang tersedia dihitung dari stok produk isinya.
- Memulai MVP dengan kategori Donat. Kategori kue tradisional dan kue modern dapat ditambahkan kemudian tanpa membuat struktur data khusus per kategori.
- Tidak menyediakan pilihan rasa atau topping pada MVP. Produk donat menggunakan satu harga jual; rasa dan topping tidak dicatat sebagai pilihan atau stok terpisah.

Produk tidak dapat dihapus dari antarmuka aplikasi. Pemilik dapat menonaktifkan produk agar produk tidak muncul pada penjualan baru tanpa menghapus riwayat. Jenis dan satuan stok produk dikunci setelah produk dipakai dalam transaksi atau masih memiliki saldo stok. Produk satuan yang menjadi isi paket aktif tidak dapat dinonaktifkan sebelum paket tersebut dinonaktifkan. Nama, kategori, harga, dan keterangan boleh diubah; rincian lama pada transaksi tetap memakai snapshot saat transaksi dibuat.

### 5.2 Penjualan langsung

Pengguna dapat:

- Memilih satu atau beberapa produk dan mengatur jumlah.
- Melihat rincian harga per baris serta total. Harga per donat sama; harga paket mengikuti harga tetap yang diatur untuk produk paket.
- Mencatat metode pembayaran yang dipakai. MVP dapat menyediakan pilihan tunai, transfer, dan QRIS yang dikelola sebagai pilihan sederhana.
- Menyimpan transaksi dengan waktu pencatatan otomatis.
- Melihat daftar transaksi dan rincian transaksi.
- Membatalkan transaksi langsung yang sudah tersimpan; pembatalan tercatat dan mengembalikan stok.

Setiap transaksi yang berhasil disimpan mengurangi stok produk berdasarkan satuan dan jumlah yang dijual. Penjualan paket mengurangi stok setiap produk isi sebanyak jumlah dalam paket dikalikan jumlah paket. Transaksi langsung dapat dibatalkan; stok produk isi dikembalikan dan transaksi tidak dihitung sebagai omzet.

### 5.3 Pesanan untuk waktu mendatang

Pesanan dapat berisi:

- Produk, jumlah, dan total harga.
- Nama pelanggan (wajib) dan nomor kontak (opsional).
- Tanggal dan waktu pesanan harus disiapkan atau dipenuhi.
- Jenis pemenuhan: diambil sendiri atau dikirim.
- Alamat untuk pesanan kirim.
- Ongkos kirim yang dibayar pelanggan dan biaya kurir, keduanya dimasukkan manual secara terpisah.
- Catatan pesanan (opsional).
- Status pesanan: **Baru**, **Siap**, **Selesai**, atau **Dibatalkan**. Aplikasi tidak memiliki status terpisah **Sedang disiapkan**.
- Status pembayaran sederhana: **Belum dibayar**, **Dibayar sebagian**, atau **Lunas**, beserta jumlah yang sudah dibayar.
- Pembayaran yang sudah diterima dicatat terpisah dari omzet; omzet pesanan masuk laporan saat pesanan selesai.
- Pesanan dapat ditandai Selesai walaupun belum Lunas; status pembayaran tetap ditampilkan terpisah dan tidak otomatis berubah.

Untuk pesanan ambil sendiri, ongkos kirim dan biaya kurir disimpan 0. Saat pesanan dibuat, aplikasi memeriksa dan mengurangi stok setiap produk yang dipesan agar stok tersebut tidak terjual dua kali. Pesanan yang belum selesai tidak dihitung sebagai penjualan selesai. Saat pesanan ditandai selesai, aplikasi mencatat penjualannya tanpa mengurangi stok untuk kedua kalinya. Pesanan yang dibatalkan tidak menjadi omzet; stok yang sudah dipesan dikembalikan sesuai jumlah produk yang masih layak dijual. Perubahan status dan stok harus dilakukan satu kali secara konsisten.

Pesanan berstatus Baru atau Siap dapat diubah. Perubahan mengembalikan alokasi stok lama, memeriksa kebutuhan stok baru, lalu menyimpan perubahan dan alokasi baru secara atomik. Pesanan dapat dibatalkan dari status Baru atau Siap; saat membatalkan, pengguna menentukan jumlah tiap produk yang masih layak dijual dan dikembalikan ke stok. Pesanan Selesai atau Dibatalkan tidak dapat diubah.

Transisi status yang tersedia: **Baru → Siap, Selesai, atau Dibatalkan**; **Siap → Selesai atau Dibatalkan**. Saat pesanan Selesai, aplikasi mencatat omzet tanpa menahan atau mengurangi stok kembali.

### 5.4 Stok produk

- Stok dicatat per produk dalam satuan yang ditetapkan pada produk tersebut.
- Stok produk siap jual yang belum terjual pada akhir hari tetap menjadi stok untuk hari berikutnya.
- Pengguna dapat memasukkan atau menyesuaikan jumlah stok.
- Penjualan langsung mengurangi stok saat transaksi disimpan; pesanan mendatang mengurangi stok produk saat pesanan dibuat.
- Produk paket mengurangi stok setiap produk isi sesuai komposisi paket. Jumlah paket yang dapat dijual mengikuti stok produk isinya.
- Halaman stok hanya mengizinkan penyesuaian stok produk satuan. Produk paket tidak mempunyai saldo stok sendiri.
- Stok dianggap menipis pada jumlah 8 atau kurang; batas ini tetap dan belum dapat diatur dari aplikasi.
- Aplikasi menampilkan stok tersedia.
- Jika jumlah yang hendak dijual melebihi stok, aplikasi memberi peringatan dan meminta pengguna memperbaiki jumlah atau stok sebelum menyimpan.
- Riwayat penyesuaian stok menyimpan waktu dan jumlah perubahan.

Pengelolaan stok ini merupakan catatan stok sederhana untuk produk siap jual, bukan sistem produksi atau persediaan bahan baku.

### 5.5 Biaya harian dan ringkasan laba

- Pengguna dapat mencatat biaya harian dengan jumlah, tanggal, dan keterangan.
- Biaya dapat diubah atau dihapus. Formulir biaya membatasi tanggal maksimal hari ini.
- Ringkasan menampilkan omzet dari transaksi langsung yang selesai dan pesanan yang selesai, total biaya harian, biaya kurir, dan perkiraan laba: **omzet produk + ongkos pelanggan − biaya harian − biaya kurir**.
- Ongkos kirim dicatat dua sisi: jumlah yang dibayar pelanggan dan biaya yang dibayarkan kepada kurir. Keduanya ditampilkan terpisah agar dampaknya terhadap perkiraan laba terlihat.
- Nilai laba adalah perkiraan operasional, bukan laporan akuntansi atau laba per produk.

### 5.6 Laporan

MVP menyediakan:

- Ringkasan omzet, biaya, dan perkiraan laba pada rentang tanggal.
- Jumlah transaksi selesai.
- Total pembayaran yang diterima per metode (tunai, transfer, dan QRIS); pembayaran uang muka bukan omzet sampai pesanan selesai.
- Jumlah terjual per produk dan kategori.
- Tren omzet harian pada rentang tanggal terpilih.
- Daftar transaksi yang dapat difilter menurut jenis transaksi dan status. Rentang cepat: hari ini, 7 hari, 30 hari, bulan ini, atau tanggal khusus.

Penerimaan uang dihitung dari penjualan langsung pada tanggal transaksi dan pembayaran pesanan pada tanggal pembayaran. Daftar transaksi hanya memuat penjualan langsung serta pesanan berstatus Selesai atau Dibatalkan; pesanan berstatus Baru atau Siap belum masuk daftar tersebut. Omzet pesanan masuk laporan berdasarkan tanggal pesanan diselesaikan. Laporan memakai zona waktu bisnis Asia/Makassar.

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

Navigasi utama pada smartphone memakai menu ringkas: **Ringkasan**, **Jual**, **Pesanan**, dan **Lainnya**. Halaman **Lainnya** memuat tautan ke **Stok**, **Produk**, **Biaya**, dan **Laporan**, serta informasi toko, alat demo, dan tombol keluar. Pada tablet, menu utama dan menu kelola ditampilkan tetap di sisi layar dengan label **Penjualan**.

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
│ Donat               Rp …      …  │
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
│ Donat             … buah         │
│ Kue lain          … potong       │
├──────────────────────────────────┤
│ [Sesuaikan stok] [Riwayat stok]  │
└──────────────────────────────────┘
```

Stok yang tersisa tetap dibawa ke hari berikutnya. Penyesuaian stok meminta jumlah dan alasan singkat.

#### Produk, biaya, dan laporan

- **Produk:** daftar produk dengan kategori, jenis, satuan, harga, komposisi paket, dan status aktif; tersedia tombol tambah, ubah, serta sakelar aktif/nonaktif.
- **Biaya:** daftar biaya per tanggal, ringkasan total, tombol tambah, serta tindakan ubah dan hapus. Formulir membatasi tanggal maksimal hari ini.
- **Laporan:** pilih rentang tanggal; tampilkan omzet, total biaya, perkiraan laba, pembayaran diterima per metode, tren omzet harian, produk dan kategori terjual, serta daftar transaksi yang bisa difilter.

Sketsa ini menunjukkan fungsi dan isi halaman secara sederhana. Aplikasi saat ini sudah memiliki layar untuk alur tersebut; sketsa bukan gambaran visual piksel demi piksel.

## 7. Kebutuhan nonfungsional

- **Wajib online:** jika koneksi tidak tersedia, aplikasi memberi pesan yang jelas dan tidak mengklaim perubahan telah tersimpan.
- **Multi-perangkat:** data yang tersimpan harus terlihat di perangkat lain setelah dimuat atau diperbarui.
- **Konsistensi stok:** perubahan stok dan transaksi harus diproses secara aman agar dua perangkat tidak sama-sama menjual stok terakhir.
- **Keamanan:** pengguna harus masuk sebelum mengakses data toko; kata sandi disimpan sebagai hash dan sesi disimpan pada cookie HttpOnly/Secure. Akses database hanya dari server, tidak pernah dari browser.
- **Kemudahan penggunaan:** tombol utama mudah dijangkau pada layar kecil dan alur pencatatan transaksi dibuat singkat.
- **Kegagalan penyimpanan:** aplikasi menampilkan keberhasilan hanya setelah server mengonfirmasi penyimpanan; pengguna dapat mencoba lagi jika gagal.
- **Zona waktu dan uang:** tanggal operasional memakai Asia/Makassar (WITA); nilai uang disimpan sebagai bilangan bulat Rupiah.
- **Pembaruan multi-perangkat:** aplikasi memuat ulang data saat halaman mendapat fokus dan memeriksa perubahan secara berkala (saat ini setiap 30 detik); MVP belum memakai pembaruan realtime.
- **Pemulihan data demo:** fitur reset demo hanya tersedia di development. Route memverifikasi sesi pengguna, lalu menjalankan reset di server melalui Prisma. Reset menghapus penjualan, pesanan, biaya, dan penghitung kode, mengembalikan saldo stok ke total pergerakan `opening`, lalu menghapus pergerakan stok lain. Katalog, produk, kategori, dan komposisi paket tidak diubah.

### Arsitektur dan teknologi yang digunakan

- **Frontend:** Next.js App Router 16.4.5, React 19.3, TypeScript 5, Tailwind CSS 4.
- **State dan data UI:** TanStack Query untuk snapshot dan sinkronisasi berkala; Zustand untuk keranjang penjualan.
- **Backend:** PostgreSQL yang di-host di Railway. Logika bisnis tetap berupa fungsi SQL di database (hasil port dari migrasi InsForge tanpa dependensi InsForge, tersimpan di `prisma/migrations`) dan dipanggil dari server melalui Prisma (`$queryRaw`/`$transaction`). Prisma berperan untuk pengelolaan skema dan migrasi (`prisma/schema.prisma`, `prisma migrate`) serta akses data bertipe di server (Route Handlers / Server Actions); browser tidak pernah mengakses database.
- **Autentikasi:** Auth.js (NextAuth v5) dengan Credentials provider (email + kata sandi), kata sandi di-hash dengan Argon2id, sesi berupa cookie JWT dengan `AUTH_SECRET`.
- **Otorisasi:** hanya di lapisan aplikasi (keanggotaan toko diperiksa di server). Tidak memakai Row Level Security.
- **Transaksi stok:** setiap penulisan bisnis berjalan sebagai satu transaksi PostgreSQL di dalam fungsi SQL, mengunci baris stok (`SELECT ... FOR UPDATE`) dan tetap menjaga `CHECK (quantity >= 0)` serta ledger stok yang append-only, sehingga stok tidak pernah negatif walau beberapa perangkat menyimpan bersamaan.
- **Idempotensi:** setiap penjualan/pesanan/pembayaran membawa `client_request_id` unik agar permintaan ganda tidak tercatat dua kali.
- **Pemisahan dari InsForge:** `auth.uid()` diganti variabel sesi `app.user_id` yang disetel server, dan foreign key `auth.users(id)` diganti tabel milik proyek `public.users(id)`. Policy RLS serta grant ke role `anon`/`authenticated` dihapus.
- **Deployment:** Railway (layanan Next.js + layanan PostgreSQL), auto-deploy dari Git, migrasi skema dengan `prisma migrate deploy`.
- **Rahasia:** `DATABASE_URL` dan `AUTH_SECRET` merupakan Railway Variables, tidak pernah dikirim ke browser dan tidak dibaca dari `.env.local` di produksi.

### Temuan audit implementasi

- Katalog mendukung produk satuan dan paket dengan kategori dan satuan stok; MVP/data awal saat ini berfokus pada kategori Donat.
- Aplikasi mendukung satu akun toko yang dipakai lintas perangkat. Belum ada antarmuka mengundang atau mengelola pegawai, dan hak akses owner/staff belum dibedakan pada fungsi bisnis.
- Produk hanya dapat dinonaktifkan, bukan dihapus dari aplikasi.
- **Mode offline:** aplikasi mendeteksi koneksi browser dan menolak perubahan saat offline. Di mode demo tersedia sakelar simulasi offline; transaksi tetap tidak disimpan tanpa koneksi.
- Pada saat audit, backend memiliki satu kategori Donat dan produk Donat serta Paket 4, Paket 6, Paket 12, dan Paket Kantor 24. Saldo stok produk Donat di backend adalah 0; belum ada penjualan, pesanan, biaya, atau pergerakan stok. Skrip seed mengatur stok awal default 96, sehingga saldo runtime dapat berbeda dari nilai default seed.
- Pembatalan penjualan mengembalikan stok dan mengecualikan transaksi dari omzet, tetapi aplikasi belum mencatat pengembalian dana secara terpisah. Hal yang sama berlaku untuk pesanan yang dibatalkan dan pembayaran yang sudah tercatat pada pesanan tersebut; laporan penerimaan kas karena itu belum dapat merekonsiliasi refund.
- **Perbaikan keamanan yang sudah diterapkan:** akses data hanya melalui server. Fungsi SQL bisnis (hasil port dari migrasi InsForge di `prisma/migrations`) tetap menjadi inti transaksi dan dipanggil dari server melalui Prisma, sedangkan Prisma menangani pengelolaan skema/migrasi serta akses data bertipe. Policy RLS dan grant ke role `anon`/`authenticated` dihapus; `auth.uid()` diganti variabel sesi `app.user_id` yang disetel server dan `auth.users(id)` diganti tabel `public.users(id)`. Keanggotaan toko diperiksa di lapisan aplikasi sebelum setiap operasi, dan route reset demo memverifikasi sesi pengguna sebelum menjalankan reset.
- Skema Prisma masih perlu penambahan indeks pada sejumlah foreign key agar kueri join tetap cepat. Karena otorisasi hanya dilakukan di lapisan aplikasi (tanpa Row Level Security), setiap Route Handler dan Server Action wajib memeriksa keanggotaan toko. Peninjauan skema dan indeks perlu dilakukan sebagai bagian dari migrasi.
- Validasi tanggal biaya yang tidak boleh melewati hari ini diterapkan pada formulir aplikasi dan juga di dalam fungsi SQL penyimpanan biaya, sehingga pemanggilan langsung ke server tetap ditolak.

## 8. Kriteria penerimaan MVP

1. Pemilik dapat menambah, mengubah, dan menonaktifkan produk dengan nama, kategori, jenis, satuan, harga, status aktif, dan komposisi paket bila diperlukan. Produk tidak dihapus permanen dari antarmuka aplikasi.
2. Pengguna dapat menyimpan transaksi tunai maupun metode pembayaran lain yang tersedia, dengan rincian item dan total yang benar.
3. Transaksi mengurangi stok produk sesuai satuan dan jumlahnya; setiap paket mengurangi stok seluruh produk isi sesuai komposisi paket.
4. Produk satuan dapat memakai satuan stok yang ditentukan pada produknya; paket hanya dapat dijual jika stok semua isi paket mencukupi.
5. Aplikasi menolak atau memberi peringatan sebelum menyimpan penjualan yang melebihi stok.
6. Penjualan langsung yang dibatalkan tidak masuk omzet dan mengembalikan stok isi paket/produk satuan.
7. Pengguna dapat membuat pesanan dengan nama pelanggan wajib, mengubah pesanan berstatus Baru/Siap, menandai Siap/Selesai, dan membatalkan dengan informasi pengambilan/pengiriman yang diperlukan.
8. Pesanan mengurangi stok saat dibuat; saat diselesaikan, pesanan masuk laporan tanpa pengurangan stok kedua. Pembatalan mengembalikan stok yang masih layak dijual.
9. Pesanan yang ditandai Selesai tetap menampilkan status pembayaran aktual dan tidak dianggap Lunas otomatis.
10. Pengguna dapat mencatat, mengubah, dan menghapus biaya harian serta melihat omzet, biaya, dan perkiraan laba.
11. Data yang disimpan dari satu perangkat dapat diakses dari perangkat lain setelah tersambung ke internet dan masuk ke akun toko.
12. Saat offline atau server gagal, aplikasi tidak menampilkan transaksi sebagai berhasil tersimpan.
13. Perubahan pesanan mengembalikan alokasi stok lama dan menerapkan alokasi baru satu kali; jika perubahan gagal, pesanan dan stok tetap seperti semula.
14. Saat pesanan dibatalkan dari status Baru atau Siap, pemilik dapat menentukan jumlah setiap produk yang masih layak dijual untuk dikembalikan ke stok.
15. Zona waktu laporan dan tanggal operasional mengikuti Asia/Makassar; saldo dan laporan uang menggunakan Rupiah.
16. Reset data demo tidak dapat dijalankan pengguna biasa di production; fitur ini hanya tersedia di development dan setelah sesi pengguna diverifikasi, serta reset dijalankan di server melalui Prisma. Akses database tetap hanya dari server.
17. Uji sebelum rilis mencakup kegagalan koneksi/server, dua perangkat yang mencoba menjual stok yang sama, serta perubahan dan pembatalan pesanan.

## 9. Di luar MVP

- Operasi offline dan sinkronisasi setelah perangkat kembali online.
- Stok tepung, gula, minyak, kemasan, dan bahan baku lainnya.
- Resep, perencanaan produksi, dan pencatatan produk kedaluwarsa.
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
- Produk dapat dinonaktifkan tetapi tidak dihapus dari aplikasi; tipe dan satuan dikunci setelah produk digunakan atau masih memiliki saldo stok.
- Stok produk siap jual yang belum terjual dibawa ke hari berikutnya.
- Stok pesanan dikurangi saat pesanan dibuat. Pembatalan Baru/Siap mengembalikan jumlah produk yang dinyatakan masih layak dijual oleh pengguna.
- Pesanan dapat diubah hanya saat status Baru atau Siap. Status yang tersedia adalah Baru, Siap, Selesai, dan Dibatalkan.
- **Sudah diputuskan:** ongkos kirim dicatat sebagai jumlah yang dibayar pelanggan dan biaya kurir secara terpisah.
- Transaksi yang perlu dikoreksi dibatalkan lalu dibuat transaksi pengganti; riwayat transaksi lama tetap disimpan.
- Uang muka atau pembayaran sebagian dicatat sebagai uang yang sudah diterima; omzet pesanan dihitung saat pesanan selesai.
- Jika pesanan diubah, stok lama dilepas dan stok baru diperiksa serta dialokasikan secara otomatis dalam satu proses.
- Ukuran keberhasilan MVP mencakup pencatatan cepat, stok akurat, dan laporan yang dapat dicocokkan dengan catatan harian.
- Sebelum rilis, wajib menguji kegagalan koneksi/server, persaingan stok antarperangkat, serta perubahan dan pembatalan pesanan.
- **Deployment memakai Railway:** layanan Next.js dan layanan PostgreSQL di Railway, dengan auto-deploy dari Git dan migrasi skema `prisma migrate deploy`.
- **Lapisan data memakai Prisma ORM** yang dijalankan di server untuk skema/migrasi dan akses data bertipe, dengan otorisasi di lapisan aplikasi dan tanpa Row Level Security; logika bisnis tetap berada pada fungsi SQL PostgreSQL.
- **Autentikasi memakai Auth.js v5 Credentials** (email + kata sandi, Argon2id, sesi cookie JWT).
- **Migrasi dimulai dari re-seed bersih** katalog/produk/paket baru; data produksi lama tidak diimpor.
