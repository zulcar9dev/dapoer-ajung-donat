# PRD — Aplikasi Pencatatan Penjualan Toko Kue

**Status:** Draf MVP, diselaraskan dengan aplikasi aktif (7 Desember 2026). Deployment Railway (Next.js + PostgreSQL) sudah live, termasuk fitur bahan baku, resep/HPP, produksi harian, dan bot Telegram pemindai struk.  
**Bahasa:** Indonesia  
**Platform sasaran:** Web responsif untuk smartphone dan tablet, ditambah bot Telegram untuk pemilik toko

## 1. Ringkasan

Aplikasi ini membantu pemilik toko kue mencatat penjualan harian, pesanan mendatang, stok produk siap jual, biaya, laporan usaha, pembelian bahan baku, resep, harga pokok produksi (HPP), dan produksi harian. Katalog mendukung produk umum; data awal Dapoer Ajung berisi kategori Donat, produk Donat, serta paket 4, 6, 12, dan 24. Aplikasi wajib online. Data disimpan terpusat di PostgreSQL yang di-host di Railway dan dapat diakses dari beberapa perangkat setelah pengguna masuk.

Pembelian bahan baku dapat dicatat dengan mengirim foto struk ke bot Telegram. Bot membaca struk memakai model vision melalui OpenRouter, menyaring item yang bukan bahan kue, menampilkan pratinjau, lalu menunggu konfirmasi pemilik sebelum menyimpan. Master bahan baku, harga pokok, dan stok diperbarui otomatis dari pembelian yang dikonfirmasi. Resep produk dan produksi harian dipakai untuk menghitung HPP per pcs.

MVP tetap berfokus pada pencatatan yang cepat dan mudah, bukan pada akuntansi lengkap. Integrasi pihak ketiga dibatasi pada Telegram Bot API dan OpenRouter untuk pemindaian struk; belum ada integrasi pembayaran, kurir, atau layanan akuntansi.

## 2. Masalah yang ingin diselesaikan

Pencatatan manual membuat pemilik sulit mengetahui penjualan hari ini, stok yang tersisa, pesanan yang harus disiapkan, dan perkiraan laba harian. Catatan juga tidak mudah diakses bersama dari beberapa perangkat.

Selain itu, pemilik sering tidak mengetahui harga pokok bahan terbaru dan HPP per pcs karena nota pembelian bahan hanya berupa kertas. Akibatnya harga jual dan margin tidak dapat diperiksa dengan cepat, sementara mencatat setiap item struk secara manual memakan waktu.

## 3. Tujuan MVP

1. Memudahkan pencatatan transaksi produk satuan dan paket, dimulai dari donat.
2. Mencatat pesanan untuk diambil atau dikirim pada waktu mendatang.
3. Menampilkan stok per produk dalam satuan yang sesuai dan menguranginya saat penjualan dicatat.
4. Menampilkan ringkasan penjualan dan perkiraan laba harian.
5. Menyediakan data yang sama di beberapa perangkat saat terhubung ke internet.
6. Mencatat pembelian bahan baku dari foto struk melalui bot Telegram, dengan konfirmasi pemilik sebelum data disimpan.
7. Menghitung HPP per pcs dari resep dan harga pokok bahan, serta mencatat produksi harian dan pemakaian bahan.

### Ukuran keberhasilan MVP

- Pengguna dapat mencatat transaksi rutin dengan cepat dan tanpa langkah yang membingungkan.
- Stok tidak pernah menjadi negatif akibat transaksi yang disimpan, termasuk saat beberapa perangkat digunakan bersamaan.
- Ringkasan penjualan dan biaya dapat dicocokkan dengan catatan harian toko.
- Pesanan yang diubah atau dibatalkan tidak menyebabkan pengurangan atau pengembalian stok ganda.
- Struk yang dipindai tidak mengubah data apa pun sebelum pemilik menekan tombol konfirmasi.
- HPP per pcs konsisten dengan resep dan harga pokok bahan; produksi mengurangi stok bahan sesuai resep.

### Bukan tujuan MVP

- Tetap beroperasi tanpa internet.
- Mengintegrasikan HPP ke laporan laba dan laporan penjualan (HPP baru tampil di menu Dapur).
- Menghitung laba per produk secara otomatis di laporan berdasarkan HPP.
- Mengelola pembelian bahan dan koreksi item struk sepenuhnya lewat antarmuka web.
- Mengonversi isi kemasan secara otomatis (mis. 1 pack = 1 kg) atau menyediakan tabel konversi satuan manual.
- Integrasi otomatis dengan kurir, pembayaran, atau layanan akuntansi.
- Pengelolaan banyak cabang toko.

## 4. Pengguna dan asumsi

- Pengguna utama adalah pemilik toko.
- Aplikasi digunakan melalui smartphone atau tablet; bot Telegram dipakai pemilik untuk memindai struk pembelian bahan.
- Satu toko memiliki satu ruang data bersama yang dapat dibuka dari beberapa perangkat setelah pengguna masuk.
- Pengguna masuk dengan email dan kata sandi. Beberapa perangkat memakai akun yang sama untuk mengakses toko.
- Aplikasi saat ini belum menyediakan pengelolaan anggota atau hak akses kasir. Walau skema backend memiliki peran owner/staff, pembatasan hak akses berdasarkan peran belum diterapkan pada fungsi bisnis.
- Bot Telegram hanya menerima perintah dari chat pemilik yang terdaftar pada `TELEGRAM_OWNER_CHAT_ID`. Bila variabel itu kosong (mode setup awal), bot menerima chat mana pun dan menampilkan chat ID melalui perintah `/id`.
- Bot menulis data atas nama pemilik toko yang ditentukan `TELEGRAM_OWNER_USER_ID`, atau user pertama di database bila variabel itu kosong.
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

Pengelolaan stok ini merupakan catatan stok sederhana untuk produk siap jual. Stok bahan baku dan pemakaiannya untuk produksi dikelola terpisah pada bagian 5.7–5.9.

### 5.5 Biaya harian dan ringkasan laba

- Pengguna dapat mencatat biaya harian dengan jumlah, tanggal, dan keterangan.
- Biaya dapat diubah atau dihapus. Formulir biaya membatasi tanggal maksimal hari ini.
- Ringkasan menampilkan omzet dari transaksi langsung yang selesai dan pesanan yang selesai, total biaya harian, biaya kurir, dan perkiraan laba: **omzet produk + ongkos pelanggan − biaya harian − biaya kurir**.
- Ongkos kirim dicatat dua sisi: jumlah yang dibayar pelanggan dan biaya yang dibayarkan kepada kurir. Keduanya ditampilkan terpisah agar dampaknya terhadap perkiraan laba terlihat.
- Nilai laba adalah perkiraan operasional, bukan laporan akuntansi. HPP produksi belum dikurangkan pada ringkasan laba ini.

### 5.6 Laporan

MVP menyediakan:

- Ringkasan omzet, biaya, dan perkiraan laba pada rentang tanggal.
- Jumlah transaksi selesai.
- Total pembayaran yang diterima per metode (tunai, transfer, dan QRIS); pembayaran uang muka bukan omzet sampai pesanan selesai.
- Jumlah terjual per produk dan kategori.
- Tren omzet harian pada rentang tanggal terpilih.
- Daftar transaksi yang dapat difilter menurut jenis transaksi dan status. Rentang cepat: hari ini, 7 hari, 30 hari, bulan ini, atau tanggal khusus.

Penerimaan uang dihitung dari penjualan langsung pada tanggal transaksi dan pembayaran pesanan pada tanggal pembayaran. Daftar transaksi hanya memuat penjualan langsung serta pesanan berstatus Selesai atau Dibatalkan; pesanan berstatus Baru atau Siap belum masuk daftar tersebut. Omzet pesanan masuk laporan berdasarkan tanggal pesanan diselesaikan. Laporan memakai zona waktu bisnis Asia/Makassar.

HPP, resep, pembelian bahan, dan produksi harian belum ditampilkan pada halaman Laporan. Ringkasan HPP tersedia di menu Dapur.

### 5.7 Bahan baku, pembelian, dan bot Telegram

#### 5.7.1 Master bahan baku

Setiap bahan baku memiliki:

- Nama bahan (minimal 2 karakter), unik per toko tanpa membedakan huruf besar/kecil.
- Satuan (`kg`, `liter`, `pcs`, atau satuan lain seperti `pack`/`tray`).
- Harga pokok per satuan dalam Rupiah bulat.
- Stok tersedia hingga 3 angka desimal, tidak boleh negatif.
- Waktu dibuat dan diperbarui.

Pemilik dapat menambah, mengubah, dan menghapus bahan baku dari menu **Dapur → Bahan baku**. Menghapus bahan baku juga menghapus baris resep yang memakainya; riwayat item pembelian tetap tersimpan dengan tautan bahan menjadi kosong.

#### 5.7.2 Pembelian bahan dari struk

Pembelian bahan mencatat tanggal, total harga, catatan, URL foto struk, pembuat, dan item-itemnya. Setiap item menyimpan nama bahan, jumlah, satuan, harga satuan, subtotal, serta tautan ke master bahan baku bila berhasil dicocokkan.

Saat pembelian disimpan:

- Nama dan satuan dinormalisasi. `g`, `gr`, `gram` dikonversi ke `kg`; `ml` ke `liter`. Satuan lain dipakai apa adanya.
- Harga pokok dihitung per satuan dasar, sehingga 1.000 g dengan harga Rp 20.000 menjadi 1 kg dengan harga Rp 20.000/kg.
- Bahan baru dibuat otomatis dengan stok awal sama dengan jumlah pembelian.
- Bahan yang sudah ada dan satuannya sama menambah stok; harga pokoknya memakai **moving average** berbobot:
  `(stok lama × harga lama + qty baru × harga baru) ÷ (stok lama + qty baru)`.
- Bila satuan pembelian berbeda dari satuan master (mis. master `butir` vs struk `tray`), item tetap disimpan tetapi tidak digabung ke stok/harga. Sistem mengembalikan peringatan agar pemilik menyamakan satuan lebih dulu.
- Setiap pembelian memiliki `client_request_id` unik sehingga klik ganda tidak menyimpan dua kali.

#### 5.7.3 Perilaku bot Telegram

Bot hanya untuk pemilik toko dan memiliki perilaku berikut:

- Menerima foto struk atau dokumen gambar (mime `image/*`, mis. JPG/PNG/WebP). Ukuran maksimum 10 MB; dokumen non-gambar ditolak.
- Perintah teks: `/start` atau `/help` (petunjuk dan chat ID), `/id` (chat ID), `/batal` (membatalkan struk yang menunggu konfirmasi).
- Foto diunduh dari Telegram, lalu dikirim ke OpenRouter sebagai data URL bersama instruksi tetap untuk mengekstrak item dan menandai mana yang bahan kue.
- Hanya item bertanda bahan kue yang dipakai; item lain ditampilkan sebagai daftar diabaikan.
- Bot membalas pratinjau berisi item, total, dan tombol **✅ Konfirmasi & Simpan**, **✏️ Edit**, serta **❌ Batal**. Tombol Edit belum berfungsi; bot menyarankan membatalkan lalu mengirim ulang foto.
- Hasil scan disimpan sementara di `telegram_pending_struk` dengan status `pending`, lalu `saving`, `saved`, atau `cancelled`. Callback Telegram tidak menyimpan state, sehingga tabel ini menjadi sumber kebenaran.
- Konfirmasi menulis pembelian sebagai pemilik toko, menautkan/membuat bahan baku, dan mengubah status menjadi `saved`. Balasan menyebut jumlah bahan baru, bahan diperbarui, item dilewati, serta peringatan satuan.
- Bot mengirim kembali foto struk sebagai lampiran (multipart), bukan URL file Telegram, karena Telegram gagal mengambil URL tersebut.
- Webhook memvalidasi header `X-Telegram-Bot-Api-Secret-Token`. Bila `TELEGRAM_WEBHOOK_SECRET` diisi, request tanpa secret yang benar ditolak dengan HTTP 401.
- Webhook membalas HTTP 200 segera setelah menerima foto; pemrosesan AI dijalankan setelah respons dikirim (`after()`) agar Telegram tidak menganggap webhook timeout dan mengirim ulang update.
- Model vision dicoba berurutan: `OPENROUTER_MODEL` (default produksi: `google/gemini-3.1-flash-lite-preview`), lalu `openrouter/free`, lalu model gratis lain sebagai cadangan. Setiap model memiliki batas waktu 45 detik. API key yang ditolak (401/403) menghentikan percobaan dan dilaporkan ke pemilik.
- Foto struk **tidak** diunduh permanen ke penyimpanan aplikasi. Yang disimpan hanya URL file Telegram pada `pembelian_bahan.file_struk_url` sesuai permintaan. URL tersebut memuat token bot, sehingga tidak boleh ditampilkan ke publik.
- Bot membatasi pesan panjang, menghindari duplikasi item, dan menghapus pesan "sedang membaca" setelah selesai.

### 5.7.4 Kanal penjualan, promo, dan asisten Telegram

- Kanal penjualan (`kanal_penjualan`) punya nama unik per toko, fee persen (0–90%), fee tetap (Rp), dan status aktif. Fee berlaku untuk semua produk di kanal itu.
- Harga per produk per kanal (`produk_harga_kanal`) menyimpan diskon promo (%), margin override opsional, harga daftar manual opsional, dan status aktif; satu pasangan produk–kanal hanya satu baris.
- Harga rekomendasi kanal selalu dihitung live dari HPP Real: `harga_transaksi = (HPP Real + fee_tetap) / (1 − fee%/100 − margin%/100)`, dibulatkan ke kelipatan pembulatan toko, lalu `harga_daftar = harga_transaksi / (1 − diskon%/100)`. Fee nominal dihitung dari harga bayar (setelah diskon): `fee = harga_bayar × fee% + fee_tetap`; yang diterima penjual = harga bayar − fee. Bila fee% + margin ≥ 99% atau HPP Real 0, harga rekomendasi 0 dan baris ditandai tidak valid.
- Harga kanal bersifat referensi: POS tetap memakai `products.price`.
- UI berada di tab Harga & Margin seksi "Kanal & Promo": kelola kanal (tambah/ubah/hapus; kanal yang masih dipakai baris produk tidak bisa dihapus), tambah baris produk×kanal, atur diskon/margin/harga manual, dan hapus baris.
- Asisten Telegram dapat dibaca lewat `/kanal` (daftar kanal) dan `/kanal <nama produk>` (harga per kanal). Perintah tulis `/terapkan` dan `/koreksi` hanya menulis setelah tombol konfirmasi ditekan pada usulan `telegram_pending_aksi` (klaim atomik, kedaluwarsa 1 jam). Rekap pagi dikirim layanan cron Railway terpisah setiap 00:00 UTC (08:00 WITA) ke `POST /api/cron/telegram-recap` dengan Bearer `CRON_SECRET`.

### 5.7.5 Peran tim, audit log, dan POS per kanal

- `store_members.role` berisi `owner`, `admin`, atau `kasir`. Penegakan ada di database: trigger `role_guard` menolak tulisan kasir ke tabel dapur/harga/produk/kanal, dan `reset_demo_data` hanya untuk owner. Admin dapur boleh operasional penuh kecuali reset dan kelola tim.
- Kelola anggota hanya oleh owner lewat `POST /api/anggota` (undang dengan email+nama+kata sandi sementara dan peran admin/kasir, ubah peran, hapus anggota). UI berada di halaman Lainnya seksi "Tim toko".
- `audit_log` mencatat insert/update/delete tabel penting (produk, kategori, bahan, resep, pengaturan, produksi, pembelian, kanal, harga kanal, penjualan, pesanan, biaya, anggota) melalui trigger; UPDATE hanya mencatat kolom yang berubah. Setiap baris menyimpan pelaku (`app.user_id`), sumber (`web`/`telegram` lewat `app.audit_sumber`), dan waktu. Snapshot menyediakan 100 entri terakhir; UI di halaman Lainnya seksi "Log audit".
- POS dapat memilih kanal aktif pada "Sumber penjualan". Bila baris produk×kanal aktif ada, harga satuan memakai harga bayar kanal dari `harga_kanal_internal` (ditolak bila tidak valid); bila tidak ada baris, fallback ke `products.price`. `sales` menyimpan snapshot `kanal_id`, `kanal_nama`, `fee_kanal` (fee% dari total + fee tetap per pcs), dan `diterima`. Hal yang sama berlaku untuk pesanan (`orders` menyimpan snapshot yang sama; fee dihitung dari subtotal produk).
- Resep per produk dapat ber-mode `pcs` atau `batch` (`products.resep_mode`, `batch_yield` = hasil pcs per batch). Baris resep bertipe `bahan` atau `produk` (sub-resep): qty selalu basis mode (per pcs/per batch), HPP per pcs membagi qty dengan yield, dan komponen memakai HPP Real-nya sendiri. Siklus sub-resep dan komponen diri sendiri ditolak. Produksi memotong bahan sesuai qty×hasil/yield dan memotong stok produk komponen (`stock_balances` + mutasi `manual`).
- Impor CSV tersedia untuk bahan baku (Dapur) dan produk satuan (halaman Produk) dengan pratinjau validasi per baris dan unduhan template. Bahan dengan nama sama diperbarui tanpa mengubah stok; produk dengan nama sama dilewati; paket tidak dapat diimpor.
- Chat biasa di bot Telegram diproses berlapis: draf pesanan yang menunggu isian → pencocok lokal Bahasa Indonesia (sinonim, angka kata, parser tanggal/jam relatif WITA, pencocokan nama katalog berskor) → klasifikasi AI yang **digabung** dengan hasil lokal bila masih kurang. AI memakai rantai model teks (env `OPENROUTER_MODEL_TEXT`/`OPENROUTER_MODEL`, lalu `openrouter/free`) dengan timeout dan validasi skema ketat; kegagalan AI tidak menghentikan balasan. Webhook membalas cepat dan memproses chat biasa lewat `after()` seperti foto struk, dengan pesan pemuat dan jaring pengaman menu. Draf pesanan yang kurang data ditanya balik bertahap (produk/jumlah, pelanggan, waktu, alamat) dan tetap hanya tersimpan setelah tombol konfirmasi. Setiap penanganan mencatat baris log `[telegram-natural]` (maksud, sumber lokal/ai/merge) di Railway logs. Bot juga dapat mencatat bahan baku dari **daftar teks** di chat (nama + jumlah + satuan + harga per baris): parser mengonversi gram→kg dan ml→liter, menghitung harga pokok per satuan dasar dari harga per satuan atau total baris, lalu menampilkan pratinjau (baris valid disimpan, baris error ditandai dan dilewati). Penyimpanan menunggu tombol konfirmasi dan menulis lewat `create_pembelian_bahan` sebagai “Dari chat Telegram” (stok bertambah, harga moving average). Jawaban AI `tanya_umum` yang mengklaim keterbatasan di luar sistem (mis. “hanya dapat mengelola data produk…”) ditolak guardrail dan diganti menu/template yang benar.

### 5.8 Resep dan HPP

- Pemilik memilih produk satuan, lalu menambahkan bahan baku beserta qty per pcs.
- Satu pasangan produk–bahan hanya boleh muncul sekali; menyimpan ulang memperbarui qty.
- Qty per pcs harus lebih dari nol dan boleh desimal (hingga 3 angka), mis. `0,2` pack untuk 200 g.
- Produk dan bahan baku divalidasi harus milik toko yang sedang dipakai, sehingga data toko lain tidak dapat dirujuk.
- HPP per pcs dihitung dari harga pokok bahan saat ini:
  `HPP = Σ(qty per pcs × harga pokok per satuan)`, dibulatkan ke Rupiah.
- Halaman resep menampilkan rincian per bahan, total HPP per pcs, harga jual produk, margin per pcs, dan persentase margin.
- Bila resep sudah diisi tetapi HPP masih nol karena semua harga bahan 0, halaman menampilkan peringatan.

### 5.9 Produksi harian

- Pemilik mencatat tanggal, produk, jumlah hasil (pcs), dan catatan opsional.
- Satu produk hanya memiliki satu catatan per tanggal; menyimpan ulang pada tanggal yang sama memperbarui catatan tersebut.
- Saat produksi dicatat, sistem menghitung HPP per pcs dari resep dan menyimpan **snapshot** `hpp_per_pcs` serta `total_hpp` pada baris produksi. Nilai ini tidak berubah ketika harga bahan berubah kemudian.
- Stok bahan baku berkurang sebesar `qty per pcs × jumlah hasil` untuk setiap bahan pada resep.
- Jika stok tidak mencukupi, stok dihentikan di 0 dan sistem mengembalikan peringatan berisi kebutuhan dan stok tersedia. Produksi tetap tercatat.
- Saat catatan produksi tanggal yang sama diubah, pemakaian bahan dari catatan lama dikembalikan lebih dulu, lalu pemakaian baru diterapkan, sehingga tidak terjadi pemotongan ganda.
- Halaman produksi menampilkan ringkasan produksi hari ini, total HPP hari ini, riwayat 90 hari terakhir, serta rincian HPP per catatan.
- Bahan baku hanya berubah melalui pembelian yang dikonfirmasi, penyesuaian manual di menu Dapur, dan pemakaian produksi; tidak ada pembelian otomatis dari produksi.

### 5.10 Menu Dapur

Menu **Dapur** tersedia di navigasi kelola (sidebar dan halaman Lainnya) dan memiliki empat tab:

1. **Bahan baku** — daftar nama, satuan, harga pokok, stok, nilai stok, penanda harga Rp 0 atau stok kosong; tambah, ubah, hapus.
2. **Resep & HPP** — pilih produk, susun komposisi, lihat HPP per pcs dan margin; tambah, ubah qty, hapus baris resep.
3. **Produksi** — form catat produksi, ringkasan hari ini, riwayat, dan peringatan stok kurang.
4. **Harga & Margin** — pengaturan toko (target margin, RB, pembulatan), biaya langsung+kemasan per produk, dashboard margin, ekspor CSV, riwayat perubahan harga, serta seksi Kanal & Promo (§5.7.4).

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

### Pembelian bahan lewat bot Telegram

1. Pemilik mengirim foto struk pembelian ke bot.
2. Bot mengunduh foto, memanggil model vision melalui OpenRouter, dan menormalkan hasilnya.
3. Bot menyaring item non-bahan kue dan menyimpan hasil sementara di `telegram_pending_struk`.
4. Bot menampilkan pratinjau item, total, foto struk, dan tombol konfirmasi.
5. Pemilik menekan **Konfirmasi & Simpan** (atau membatalkan).
6. Server menulis pembelian, membuat/memperbarui master bahan baku dengan moving average, dan menautkan item.
7. Bot membalas ringkasan: jumlah bahan baru, bahan diperbarui, item dilewati, dan peringatan satuan.

### Resep dan produksi

1. Pemilik membuka **Dapur → Resep & HPP** dan memilih produk.
2. Pemilik menambahkan bahan serta qty per pcs; sistem menampilkan HPP dan margin.
3. Pemilik membuka **Dapur → Produksi**, mengisi tanggal, produk, dan jumlah hasil.
4. Sistem menghitung HPP, menyimpan snapshot, memotong stok bahan, dan menampilkan peringatan bila stok kurang.
5. Ringkasan HPP harian dan riwayat produksi dapat dilihat pada tab Produksi.

### 6.1 Sketsa halaman MVP

Navigasi utama pada smartphone memakai menu ringkas: **Ringkasan**, **Jual**, **Pesanan**, dan **Lainnya**. Halaman **Lainnya** memuat tautan ke **Stok**, **Produk**, **Dapur**, **Biaya**, dan **Laporan**, serta informasi toko, alat demo, dan tombol keluar. Pada tablet, menu utama dan menu kelola ditampilkan tetap di sisi layar dengan label **Penjualan**.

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

#### Dapur

```text
┌──────────────────────────────────┐
│ Dapur                            │
│ [Bahan baku] [Resep & HPP] [Produksi]
├──────────────────────────────────┤
│ Bahan baku                       │
│ Nama           Harga/Stok        │
│ Tepung         Rp …/kg · … kg    │
│ [+ Tambah]                       │
├──────────────────────────────────┤
│ Resep & HPP                      │
│ Produk: [Donat ▾]                │
│ Bahan          Qty/pcs   Subtotal│
│ HPP per pcs           Rp …       │
│ Harga jual / margin   Rp …       │
├──────────────────────────────────┤
│ Produksi                         │
│ Tanggal • Produk • Jumlah hasil  │
│ Total HPP hari ini    Rp …       │
│ Riwayat produksi 90 hari         │
└──────────────────────────────────┘
```

#### Produk, biaya, laporan, dan bot

- **Produk:** daftar produk dengan kategori, jenis, satuan, harga, komposisi paket, dan status aktif; tersedia tombol tambah, ubah, serta sakelar aktif/nonaktif.
- **Biaya:** daftar biaya per tanggal, ringkasan total, tombol tambah, serta tindakan ubah dan hapus. Formulir membatasi tanggal maksimal hari ini.
- **Dapur:** tiga tab bahan baku, resep & HPP, dan produksi seperti sketsa di atas.
- **Laporan:** pilih rentang tanggal; tampilkan omzet, total biaya, perkiraan laba, pembayaran diterima per metode, tren omzet harian, produk dan kategori terjual, serta daftar transaksi yang bisa difilter.
- **Bot Telegram:** di luar aplikasi web; dipakai untuk mengirim foto struk dan mengonfirmasi pembelian bahan.

Sketsa ini menunjukkan fungsi dan isi halaman secara sederhana. Aplikasi saat ini sudah memiliki layar untuk alur tersebut; sketsa bukan gambaran visual piksel demi piksel.

## 7. Kebutuhan nonfungsional

- **Wajib online:** jika koneksi tidak tersedia, aplikasi memberi pesan yang jelas dan tidak mengklaim perubahan telah tersimpan.
- **Multi-perangkat:** data yang tersimpan harus terlihat di perangkat lain setelah dimuat atau diperbarui.
- **Konsistensi stok:** perubahan stok dan transaksi harus diproses secara aman agar dua perangkat tidak sama-sama menjual stok terakhir. Pembelian bahan mengunci baris bahan baku (`SELECT ... FOR UPDATE`) dan memakai `CHECK (stok_tersedia >= 0)`.
- **Keamanan:** pengguna harus masuk sebelum mengakses data toko; kata sandi disimpan sebagai hash dan sesi disimpan pada cookie HttpOnly/Secure. Akses database hanya dari server, tidak pernah dari browser.
- **Keamanan bot:** webhook memvalidasi secret token Telegram; bot membatasi chat pemilik; kunci OpenRouter dan token bot hanya berada di variabel server. URL file struk memuat token bot dan tidak boleh diekspos ke publik.
- **Ketahanan pemrosesan AI:** model vision dicoba berurutan dengan batas waktu per model; kegagalan satu model tidak langsung menggagalkan pemindaian. Foto dibatasi 10 MB dan hasil duplikat dibuang.
- **Human-in-the-loop:** hasil scan tidak pernah langsung menjadi pembelian; data baru tersimpan setelah pemilik menekan konfirmasi.
- **Kemudahan penggunaan:** tombol utama mudah dijangkau pada layar kecil dan alur pencatatan transaksi dibuat singkat.
- **Kegagalan penyimpanan:** aplikasi menampilkan keberhasilan hanya setelah server mengonfirmasi penyimpanan; pengguna dapat mencoba lagi jika gagal.
- **Zona waktu dan uang:** tanggal operasional memakai Asia/Makassar (WITA); nilai uang disimpan sebagai bilangan bulat Rupiah. Jumlah bahan memakai desimal hingga 3 angka.
- **Pembaruan multi-perangkat:** aplikasi memuat ulang data saat halaman mendapat fokus dan memeriksa perubahan secara berkala (saat ini setiap 30 detik); MVP belum memakai pembaruan realtime. Snapshot toko memuat maksimal 90 hari produksi terakhir.
- **Pemulihan data demo:** fitur reset demo hanya tersedia di development. Route memverifikasi sesi pengguna, lalu menjalankan reset di server melalui Prisma. Reset menghapus penjualan, pesanan, biaya, penghitung kode, pembelian bahan, produksi harian, resep, dan bahan baku; mengembalikan saldo stok ke total pergerakan `opening`, lalu menghapus pergerakan stok lain. Katalog, produk, kategori, dan komposisi paket tidak diubah.

### Arsitektur dan teknologi yang digunakan

- **Frontend:** Next.js App Router 16.4.5, React 19.3, TypeScript 5, Tailwind CSS 4.
- **State dan data UI:** TanStack Query untuk snapshot dan sinkronisasi berkala; Zustand untuk keranjang penjualan.
- **Backend:** PostgreSQL yang di-host di Railway. Logika bisnis tetap berupa fungsi SQL di database (hasil port dari migrasi InsForge tanpa dependensi InsForge, tersimpan di `prisma/migrations`) dan dipanggil dari server melalui Prisma (`$queryRaw`/`$transaction`). Prisma berperan untuk pengelolaan skema dan migrasi (`prisma/schema.prisma`, `prisma migrate`) serta akses data bertipe di server (Route Handlers / Server Actions); browser tidak pernah mengakses database.
- **Autentikasi:** Auth.js (NextAuth v5) dengan Credentials provider (email + kata sandi), kata sandi di-hash dengan Argon2id, sesi berupa cookie JWT dengan `AUTH_SECRET`.
- **Otorisasi:** hanya di lapisan aplikasi (keanggotaan toko diperiksa di server). Tidak memakai Row Level Security.
- **Transaksi stok:** setiap penulisan bisnis berjalan sebagai satu transaksi PostgreSQL di dalam fungsi SQL, mengunci baris stok (`SELECT ... FOR UPDATE`) dan tetap menjaga `CHECK (quantity >= 0)` serta ledger stok yang append-only, sehingga stok tidak pernah negatif walau beberapa perangkat menyimpan bersamaan.
- **Idempotensi:** setiap penjualan/pesanan/pembayaran/pembelian membawa `client_request_id` unik agar permintaan ganda tidak tercatat dua kali. Konfirmasi struk memakai id baris `telegram_pending_struk` sebagai `client_request_id`.
- **Pemisahan dari InsForge:** `auth.uid()` diganti variabel sesi `app.user_id` yang disetel server, dan foreign key `auth.users(id)` diganti tabel milik proyek `public.users(id)`. Policy RLS serta grant ke role `anon`/`authenticated` dihapus.
- **Bot Telegram:** Route Handler `POST /api/telegram/webhook` memvalidasi secret, membalas 200 segera, dan memproses AI melalui `after()` Next.js. Tabel `telegram_pending_struk` menyimpan hasil scan sampai dikonfirmasi. Model vision dipanggil ke OpenRouter dengan rantai fallback, lalu item disaring dan ditampilkan dengan tombol inline.
- **Penyimpanan struk:** hanya URL file Telegram yang disimpan (`pembelian_bahan.file_struk_url`); file tidak diarsipkan ke object storage. Foto dikirim kembali ke chat lewat unggahan multipart.
- **Deployment:** Railway (layanan Next.js + layanan PostgreSQL), auto-deploy dari Git, migrasi skema dengan `prisma migrate deploy` saat start. Lima migrasi telah diterapkan, termasuk migrasi bahan baku/HPP dan backfill pembelian lama.
- **Rahasia:** `DATABASE_URL`, `AUTH_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_OWNER_CHAT_ID`, `TELEGRAM_OWNER_USER_ID`, `OPENROUTER_API_KEY`, dan `OPENROUTER_MODEL` merupakan Railway Variables, tidak pernah dikirim ke browser.
- **Variabel lingkungan bot:** `TELEGRAM_OWNER_CHAT_ID` dapat berisi beberapa chat ID dipisahkan koma; kosong berarti bot terbuka untuk setup awal. `TELEGRAM_OWNER_USER_ID` opsional; bila kosong server memakai user pertama di database.
- **Model default:** `OPENROUTER_MODEL=google/gemini-3.1-flash-lite-preview` (berbayar murah, akurat) dengan fallback otomatis ke `openrouter/free` dan model gratis lain.

### Temuan audit implementasi

- Katalog mendukung produk satuan dan paket dengan kategori dan satuan stok; MVP/data awal saat ini berfokus pada kategori Donat.
- Aplikasi mendukung satu akun toko yang dipakai lintas perangkat. Belum ada antarmuka mengundang atau mengelola pegawai, dan hak akses owner/staff belum dibedakan pada fungsi bisnis.
- Produk hanya dapat dinonaktifkan, bukan dihapus dari aplikasi.
- **Mode offline:** aplikasi mendeteksi koneksi browser dan menolak perubahan saat offline. Di mode demo tersedia sakelar simulasi offline; transaksi tetap tidak disimpan tanpa koneksi.
- Pada data produksi per 7 Desember 2026: satu kategori Donat, produk Donat, Paket 4, Paket 6, Paket 12, dan Paket Kantor 24. Terdapat 1 pembelian bahan dari struk Telegram senilai Rp 560.610 dengan 12 item. Backfill telah membuat **12 bahan baku** dan menautkan seluruh item pembelian. Belum ada resep maupun produksi harian, sehingga HPP per pcs belum terbentuk.
- **Fitur dapur yang sudah live:** master bahan baku (CRUD), pembelian dari struk dengan konfirmasi, moving average, normalisasi satuan berat/volume, resep dengan qty per pcs, HPP per pcs dan margin, produksi harian dengan snapshot HPP dan pemotongan stok, riwayat produksi 90 hari, serta backfill pembelian lama.
- **Fitur bot yang sudah live:** pemindaian foto/dokumen gambar, penyaringan bahan kue, pratinjau + tombol konfirmasi, pembatalan, perintah `/start`, `/help`, `/id`, `/batal`, validasi secret webhook, pembatasan chat pemilik, dan pengiriman kembali foto struk.
- **Keterbatasan yang diketahui:** belum ada UI web untuk riwayat pembelian bahan atau input pembelian manual; tombol Edit item di bot belum berfungsi; HPP belum masuk laporan laba; satuan item struk mengikuti satuan beli (umumnya `pcs` per pack) sehingga resep memakai pecahan pack; belum ada konversi isi kemasan otomatis atau tabel konversi manual; belum ada input pembelian bahan di luar bot.
- Pembatalan penjualan mengembalikan stok dan mengecualikan transaksi dari omzet, tetapi aplikasi belum mencatat pengembalian dana secara terpisah. Hal yang sama berlaku untuk pesanan yang dibatalkan dan pembayaran yang sudah tercatat pada pesanan tersebut; laporan penerimaan kas karena itu belum dapat merekonsiliasi refund.
- **Perbaikan keamanan yang sudah diterapkan:** akses data hanya melalui server. Fungsi SQL bisnis (hasil port dari migrasi InsForge di `prisma/migrations`) tetap menjadi inti transaksi dan dipanggil dari server melalui Prisma, sedangkan Prisma menangani pengelolaan skema/migrasi serta akses data bertipe. Policy RLS dan grant ke role `anon`/`authenticated` dihapus; `auth.uid()` diganti variabel sesi `app.user_id` yang disetel server dan `auth.users(id)` diganti tabel `public.users(id)`. Keanggotaan toko diperiksa di lapisan aplikasi sebelum setiap operasi, dan route reset demo memverifikasi sesi pengguna sebelum menjalankan reset.
- `save_resep_produk` dan `save_produksi_harian` memverifikasi bahwa produk dan bahan baku benar-benar milik toko pengguna, menutup celah rujukan lintas toko.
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
16. Reset data demo tidak dapat dijalankan pengguna biasa di production; fitur ini hanya tersedia di development dan setelah sesi pengguna diverifikasi, serta reset dijalankan di server melalui Prisma. Reset ikut membersihkan pembelian bahan, resep, bahan baku, dan produksi harian. Akses database tetap hanya dari server.
17. Uji sebelum rilis mencakup kegagalan koneksi/server, dua perangkat yang mencoba menjual stok yang sama, serta perubahan dan pembatalan pesanan.
18. Webhook Telegram menolak request tanpa secret yang benar (HTTP 401) dan hanya memproses chat pemilik. Perintah `/id` menampilkan chat ID.
19. Mengirim foto struk menampilkan pratinjau item, total, dan tombol; tidak ada pembelian yang tersimpan sebelum **Konfirmasi & Simpan** ditekan. **Batal** tidak mengubah data.
20. Konfirmasi struk menyimpan pembelian, membuat/memperbarui bahan baku, menambah stok, dan menautkan item. Klik ganda tidak menyimpan dua pembelian.
21. Konversi `g → kg` dan `ml → liter` benar; harga pokok tersimpan per satuan dasar. Pembelian berulang memakai moving average yang benar. Satuan yang berbeda tidak digabung dan dilaporkan sebagai peringatan.
22. HPP per pcs sama dengan jumlah (qty per pcs × harga pokok bahan) dan tampil di menu Dapur beserta margin terhadap harga jual.
23. Mencatat produksi menyimpan snapshot HPP, mengurangi stok bahan sebesar kebutuhan resep, dan tidak membuat stok negatif; kekurangan stok dilaporkan. Mengubah catatan tanggal yang sama tidak memotong stok dua kali.
24. Membatalkan atau menghapus bahan/resep tidak merusak riwayat pembelian; biaya dan data penjualan tetap konsisten.
25. Pembelian lama yang belum memiliki master bahan baku ikut di-backfill satu kali tanpa duplikasi saat fungsi dijalankan ulang.
26. Kanal dengan fee 20% + Rp1.000, HPP Real Rp2.295, target margin 30%, dan diskon 20% menghasilkan harga transaksi Rp7.000, harga daftar rekomendasi Rp9.000, harga bayar Rp7.200, fee Rp2.440, diterima Rp4.760, dan margin 34,24%.
27. Harga daftar manual mengabaikan harga daftar rekomendasi, tetapi diskon dan fee tetap dihitung dari harga bayar setelah diskon.
28. Kanal yang masih dipakai baris produk tidak dapat dihapus; baris produk×kanal yang sama tidak terduplikasi saat disimpan ulang.
29. Harga kanal tidak mengubah `products.price` maupun POS; mengubah HPP Real, fee, diskon, atau margin langsung tercermin pada hitungan (live).
30. Kasir tidak dapat menulis bahan baku, pengaturan toko, atau harga (RPC ditolak, baris tidak dibuat); admin dapat menulis data dapur tetapi ditolak saat reset demo; owner dapat melakukan keduanya. Hanya owner yang dapat mengundang/mengubah peran/menghapus anggota.
31. Perubahan harga produk lewat Telegram tercatat di audit log dengan sumber `telegram` dan nilai `dari`/`ke` yang benar; perubahan lewat web bersumber `web`.
32. Penjualan POS via kanal GoFood (fee 20% + Rp1.000) untuk 2 Donat ber-harga bayar kanal Rp7.200 menghasilkan total Rp14.400, fee Rp4.880, diterima Rp9.520, dan nama kanal tersimpan pada transaksi.
33. Resep batch 50 pcs berisi tepung 5 kg dan glaze 25 pcs (HPP Real glaze Rp810, biaya langsung+kemasan Rp500/pcs) menghasilkan HPP Real Rp2.842/pcs; produksi 100 pcs memotong tepung 10 kg dan stok glaze 50 pcs.
34. Siklus sub-resep (glaze memakai donat yang memakai glaze) dan komponen diri sendiri ditolak; impor CSV dengan baris tidak valid menampilkan error per baris dan hanya baris valid yang disimpan.
35. Pesanan via kanal GoFood untuk 2 Donat menghasilkan total Rp14.400, fee Rp4.880, diterima Rp9.520; mengubah pesanan menjadi 1 pcs menghasilkan total Rp7.200 dan diterima Rp4.760.
36. Chat biasa "pesan sepuluh donat gula untuk Bu Rina besok jam 3 sore" dipahami lokal sebagai pesanan 10 Donat Gula untuk Bu Rina besok 15:00 WITA tanpa perlu AI; kalimat tidak dikenal tetap dibalas menu yang berguna, bukan diam.

## 9. Di luar MVP

- Operasi offline dan sinkronisasi setelah perangkat kembali online.
- Antarmuka web untuk riwayat pembelian bahan dan input pembelian manual di luar bot Telegram.
- Mengedit item hasil scan langsung di chat (tombol Edit belum berfungsi).
- Konversi otomatis isi kemasan (mis. 1 pack = 1 kg) dan tabel konversi satuan manual (mis. 1 tray = 30 butir).
- Integrasi HPP ke laporan laba, laporan penjualan, atau laba per produk otomatis.
- Pencatatan produk kedaluwarsa dan penilaian persediaan (FIFO/average cost lanjutan).
- Integrasi pembayaran, kurir, printer struk, dan marketplace.
- Diskon dan promosi kompleks, program loyalitas, serta pengelolaan pelanggan lengkap.
- Hak akses rinci untuk kasir dan pegawai.
- Banyak cabang dan pemindahan stok antarcabang.

## 10. Rekomendasi pengembangan setelah MVP

1. **Hak akses pegawai dan riwayat aktivitas** jika pegawai mulai memakai aplikasi.
2. **Integrasi HPP ke laporan laba** dan laba per produk, memakai snapshot HPP produksi.
3. **Riwayat pembelian bahan dan input manual di web**, termasuk koreksi item hasil scan.
4. **Konversi isi kemasan dan tabel konversi satuan** (mis. 1 pack = 1 kg, 1 tray = 30 butir) agar resep lebih alami.
5. **Edit hasil scan di chat** atau layar pratinjau sebelum konfirmasi.
6. **Pengingat pesanan** dan tampilan jadwal pesanan harian.
7. **Ekspor laporan** ke CSV/Excel atau PDF, termasuk rincian HPP.
8. **Integrasi pembayaran atau kurir** setelah alur manual terbukti sesuai kebutuhan toko.
9. **Dukungan offline** hanya jika kebutuhan lapangan menunjukkan internet sering tidak tersedia; fitur ini memerlukan rancangan sinkronisasi dan penanganan konflik tersendiri.
10. **Banyak cabang** dengan pemindahan stok antarcabang.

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
- **Pembelian bahan dicatat lewat bot Telegram** dengan OpenRouter sebagai penyedia vision. Pemilik harus mengonfirmasi hasil scan; tidak ada penyimpanan otomatis dari foto.
- **Bot hanya untuk pemilik toko.** Chat dibatasi `TELEGRAM_OWNER_CHAT_ID`; data ditulis atas nama `TELEGRAM_OWNER_USER_ID` atau user pertama di database.
- **Webhook memakai secret token Telegram** dan membalas 200 segera; pemrosesan AI berjalan setelah respons dikirim agar tidak terjadi retry.
- **Model vision memakai rantai fallback:** model berbayar murah sebagai utama, lalu model gratis otomatis bila gagal atau kena batas.
- **Foto struk hanya disimpan sebagai URL file Telegram**, tidak diunduh/arsipkan ke cloud storage. URL memuat token bot dan diperlakukan sebagai data sensitif.
- **Master bahan baku dibuat otomatis dari item struk** yang dikonfirmasi, dengan nama unik per toko (tanpa membedakan huruf besar/kecil).
- **Harga pokok memakai moving average berbobot** setiap kali pembelian menambah stok bahan yang sama.
- **Satuan berat/volume dinormalisasi:** `g`/`gr`/`gram` → `kg`, `ml` → `liter`. Satuan lain dipakai apa adanya; satuan yang tidak cocok dengan master tidak digabung dan dilaporkan sebagai peringatan.
- **Produksi harian mengurangi stok bahan** sebesar qty resep × jumlah hasil; stok dihentikan di 0 dengan peringatan bila kurang. Perubahan catatan tanggal yang sama mengembalikan pemakaian lama lebih dulu.
- **HPP per pcs disimpan sebagai snapshot** pada produksi (`hpp_per_pcs`, `total_hpp`) agar riwayat tidak berubah saat harga bahan naik.
- **Pembelian lama di-backfill** ke master bahan baku satu kali melalui migrasi; fungsi backfill idempoten.
- **Menu Dapur** menjadi tempat pengelolaan bahan baku, resep/HPP, dan produksi; HPP belum dimasukkan ke laporan laba pada MVP ini.

## 12. Lampiran teknis fitur bahan baku dan Telegram

### Tabel baru

- `bahan_baku` — master bahan, unik per toko berdasarkan nama.
- `pembelian_bahan` — header pembelian, termasuk `file_struk_url`.
- `pembelian_bahan_item` — item pembelian dan tautan opsional ke bahan baku.
- `resep_produk` — qty bahan per pcs untuk setiap produk.
- `produksi_harian` — hasil produksi, snapshot `hpp_per_pcs` dan `total_hpp`.
- `telegram_pending_struk` — hasil scan sementara dan status konfirmasi (`pending`, `saving`, `saved`, `cancelled`).

### Fungsi SQL (dipanggil server melalui Prisma)

- `normalize_satuan`, `satuan_factor` — normalisasi dan faktor konversi satuan.
- `upsert_bahan_baku`, `delete_bahan_baku` — CRUD master bahan.
- `create_pembelian_bahan` — simpan pembelian, buat/perbarui bahan, moving average, peringatan satuan.
- `save_resep_produk`, `delete_resep_produk` — kelola resep dengan validasi toko.
- `save_produksi_harian` — snapshot HPP, pemotongan stok, peringatan kekurangan.
- `hitung_hpp_produk`, `hitung_hpp_harian` — perhitungan HPP per produk dan per tanggal.
- `backfill_bahan_baku_dari_pembelian` — backfill idempoten pembelian lama.
- `get_store_snapshot_internal` — snapshot toko kini memuat `bahanBaku`, `resep`, dan `produksiHarian` (90 hari).

### Rute dan perintah

- Halaman web: `/dapur` (Bahan baku, Resep & HPP, Produksi).
- Webhook: `POST /api/telegram/webhook`.
- Perintah bot: `/start`, `/help`, `/id`, `/batal`.
- Callback tombol: `struk_konfirmasi`, `struk_edit` (belum tersedia), `struk_batal`.

### Variabel lingkungan terkait

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`
- `TELEGRAM_OWNER_CHAT_ID` (opsional, bisa beberapa ID dipisahkan koma)
- `TELEGRAM_OWNER_USER_ID` (opsional)
- `OPENROUTER_API_KEY`
- `OPENROUTER_MODEL` (default produksi: `google/gemini-3.1-flash-lite-preview`)
