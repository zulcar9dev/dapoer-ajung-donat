# Product Requirements Document (PRD)

## Aplikasi Kalkulator HPP, Harga Jual, dan Simulasi Promo

**Nama kerja produk:** Dapoer Ajung Cost & Pricing  
**Acuan kebutuhan:** aplikasi kalkulator HPP F&B seperti KalkuLaku  
**Status:** Draft untuk validasi dan pengembangan  
**Versi dokumen:** 1.0  
**Tanggal:** 7 Desember 2026  
**Bahasa:** Indonesia  

> **Catatan ruang lingkup:** Dokumen ini adalah spesifikasi produk untuk membangun aplikasi kalkulator HPP dan harga jual dengan pola fitur yang dibahas pada percakapan. Dokumen ini bukan dokumentasi internal, spesifikasi resmi, atau hasil reverse engineering kode sumber KalkuLaku. Detail teknis yang tidak diketahui dari aplikasi referensi ditetapkan sebagai rekomendasi desain dan perlu divalidasi saat implementasi.

---

## 1. Ringkasan Produk

Aplikasi web responsif/PWA untuk membantu usaha makanan dan minuman menghitung biaya produksi per batch dan per unit, menetapkan harga jual yang sehat, menghitung biaya kanal penjualan, serta menguji dampak diskon dan paket bundling.

Aplikasi ditujukan untuk usaha F&B skala mikro dan kecil. Implementasi awal difokuskan pada kebutuhan Dapoer Ajung, usaha bakery yang menjual donat, roti, cake/brownies, kue kering, serta paket penjualan.

Aplikasi harus menghasilkan perhitungan yang dapat ditelusuri: pengguna dapat melihat bahan dan biaya apa saja yang membentuk HPP, bagaimana alokasi biaya operasional dihitung, dan bagaimana harga rekomendasi diperoleh.

### 1.1 Masalah yang ingin diselesaikan

1. Pemilik usaha sering hanya menghitung bahan baku utama dan melupakan topping, minyak, kemasan, tenaga kerja, gas, listrik, serta biaya operasional lain.
2. Hasil produksi per batch dapat berubah; biaya per unit menjadi salah ketika jumlah produk layak jual tidak dicatat dengan benar.
3. Perubahan harga bahan baku membuat HPP dan margin produk lama menjadi tidak akurat.
4. Harga jual offline dan marketplace membutuhkan pertimbangan biaya/komisi kanal yang berbeda.
5. Promo diskon atau bundling berisiko mengurangi keuntungan tanpa disadari.
6. Data perhitungan tersebar di catatan, kalkulator, atau spreadsheet sehingga sulit diperbarui dan dibandingkan.

### 1.2 Tujuan produk

- Menghitung HPP Dasar dan HPP Real secara konsisten.
- Menghitung harga jual berdasarkan target margin, bukan sekadar markup.
- Menghitung harga jual kanal online berdasarkan fee yang dapat dikonfigurasi.
- Menampilkan estimasi laba nominal dan margin untuk setiap produk.
- Memperlihatkan dampak perubahan harga bahan baku pada produk terkait.
- Menguji harga paket dan diskon sebelum promo dijalankan.
- Menyediakan ekspor laporan ke CSV yang dapat dibuka di Excel atau Google Sheets.
- Memungkinkan dua pemilik usaha mengakses dan mengelola data yang sama.

### 1.3 Bukan tujuan produk

Versi awal **bukan** aplikasi kasir/POS, akuntansi penuh, pembukuan transaksi harian, payroll, pengadaan otomatis, atau sistem inventaris dengan stock opname. Aplikasi juga tidak mengambil tarif komisi marketplace secara otomatis. Pengguna memasukkan dan memperbarui sendiri tarif yang berlaku pada akun merchant masing-masing.

---

## 2. Pengguna dan Konteks Pemakaian

### 2.1 Persona utama

**Pemilik usaha / pengelola**
- Mengatur bahan baku, resep, biaya operasional, target margin, dan harga jual.
- Membuat atau memperbarui produk dan paket.
- Melihat dashboard serta mengekspor laporan.

**Staf produksi / anggota keluarga yang diberi akses**
- Dapat diberi izin melihat resep dan memasukkan pembaruan harga bahan, sesuai hak akses yang ditetapkan pemilik.
- Tidak boleh menghapus data usaha atau mengubah pengaturan keuangan tanpa izin.

### 2.2 Hak akses awal

Untuk implementasi Dapoer Ajung, dua pemilik (suami dan istri) membutuhkan akses penuh yang setara.

| Peran | Hak akses |
|---|---|
| Owner/Admin | Akses penuh ke pengaturan, bahan, resep, HPP, harga, bundling, ekspor, pengguna, dan riwayat perubahan |
| Editor (opsional) | Tambah/edit bahan dan resep; tidak dapat menghapus usaha, mengelola pengguna, atau mengubah pengaturan kritis |
| Viewer (opsional) | Melihat dashboard, produk, HPP, dan harga tanpa mengubah data |

Pada MVP, sistem boleh dimulai dengan satu peran Owner/Admin dan undangan anggota keluarga sebagai Admin kedua. Struktur peran harus tetap memungkinkan penambahan Editor dan Viewer kemudian.

### 2.3 Perangkat

- Mobile-first: HP Android/iPhone.
- Mendukung tablet dan desktop/laptop.
- Tampilan utama nyaman digunakan pada lebar layar 360 px ke atas.
- Dapat dipasang ke layar utama sebagai PWA bila teknologi deployment mendukung.

---

## 3. Prinsip Produk

1. **Angka harus dapat diaudit.** Setiap hasil HPP dan harga memiliki rincian komponen serta formula.
2. **Tidak menyembunyikan asumsi.** Yield, RB Cost, fee kanal, dan margin target harus terlihat.
3. **Satuan konsisten.** Sistem harus mengonversi satuan pembelian ke satuan resep secara eksplisit.
4. **Harga bahan memiliki riwayat.** Perubahan harga tidak menghapus catatan harga sebelumnya.
5. **Perubahan tidak boleh diam-diam mengganti harga jual.** Sistem menghitung ulang rekomendasi dan meminta persetujuan pengguna sebelum mengubah harga jual yang ditetapkan.
6. **Peringatan lebih baik daripada hasil yang menyesatkan.** Sistem menandai data yang kurang, yield nol, fee yang terlalu tinggi, dan margin negatif.
7. **Perhitungan memakai presisi desimal.** Jangan menggunakan floating-point biner sebagai sumber angka keuangan.

---

## 4. Ruang Lingkup dan Prioritas

### 4.1 MVP — wajib untuk rilis pertama

- Profil usaha dan pengaturan dasar.
- Autentikasi dan dua akun admin.
- Master bahan baku dengan satuan dan riwayat harga.
- Resep/komposisi produk per batch.
- Pencatatan hasil produksi layak jual (yield).
- Kemasan dan biaya langsung.
- Pengaturan RB Cost.
- Perhitungan HPP Dasar dan HPP Real.
- Penetapan harga dan target margin.
- Kalkulator fee kanal penjualan.
- Simulasi diskon dan bundling sederhana.
- Dashboard ringkasan.
- Peringatan dampak perubahan harga bahan.
- Ekspor CSV.
- Riwayat perubahan penting.

### 4.2 Tahap berikutnya — sebaiknya setelah MVP stabil

- Sub-resep (misalnya adonan dasar, glaze, isian, saus).
- Pengelolaan beberapa cabang atau beberapa merek dalam satu akun.
- Impor bahan dan menu dari CSV.
- Perbandingan HPP antarversi resep.
- Biaya tetap bulanan yang dialokasikan berdasarkan kapasitas/volume produksi.
- Simulasi pajak atau biaya kanal tambahan.
- Lampiran foto nota pembelian bahan.
- Laporan tren harga bahan dan margin.
- Integrasi dengan aplikasi pencatatan keuangan atau sistem stok.

### 4.3 Di luar cakupan MVP

- Sinkronisasi transaksi otomatis dari GoFood, GrabFood, atau ShopeeFood.
- Sinkronisasi harga komisi marketplace secara otomatis.
- POS, pembayaran, invoice pelanggan, dan pencatatan kas harian.
- Stock opname dan pergerakan persediaan real-time.
- Akuntansi, neraca, laba rugi, dan laporan pajak.
- Pembelian bahan otomatis dari pemasok.
- Prediksi permintaan berbasis AI.

---

## 5. Alur Pengguna Utama

### 5.1 Alur onboarding

1. Pengguna mendaftar atau menerima undangan ke ruang usaha.
2. Pengguna mengisi nama usaha, mata uang (IDR), zona waktu, dan informasi dasar.
3. Pengguna mengatur metode RB Cost awal.
4. Pengguna membuat kategori produk dan kanal penjualan.
5. Pengguna memasukkan bahan baku beserta ukuran kemasan dan harga beli.
6. Pengguna membuat resep dan mencatat hasil produk layak jual.
7. Sistem menghitung HPP Dasar dan HPP Real.
8. Pengguna menentukan target margin serta harga jual.
9. Pengguna memeriksa dashboard dan mengekspor laporan jika diperlukan.

### 5.2 Alur pembaruan harga bahan

1. Pengguna membuka master bahan.
2. Pengguna memilih bahan dan memasukkan harga/ukuran pembelian terbaru.
3. Sistem menyimpan harga baru dengan tanggal berlaku dan tidak menghapus riwayat lama.
4. Sistem mengidentifikasi semua resep yang menggunakan bahan tersebut.
5. Sistem menghitung simulasi HPP dan harga rekomendasi terbaru.
6. Sistem menampilkan perubahan sebelum/sesudah.
7. Pengguna menyetujui pembaruan harga bahan dan, secara terpisah, memilih apakah harga jual produk ikut diperbarui.

### 5.3 Alur membuat produk

1. Pilih **Tambah Produk**.
2. Masukkan nama, kategori, satuan penjualan, dan deskripsi opsional.
3. Masukkan komposisi bahan dan jumlah pemakaian per batch.
4. Masukkan biaya langsung lain (bila ada).
5. Masukkan kemasan per batch atau per unit.
6. Masukkan jumlah hasil produksi layak jual.
7. Simpan resep.
8. Sistem menghitung HPP per batch, HPP per unit, RB Cost, dan HPP Real.
9. Pengguna menetapkan target margin dan harga jual.

### 5.4 Alur membuat bundling

1. Pilih **Buat Paket**.
2. Masukkan nama paket.
3. Pilih produk dan jumlah masing-masing produk.
4. Masukkan biaya kemasan khusus paket.
5. Sistem menjumlahkan HPP semua komponen.
6. Pengguna memasukkan harga normal atau diskon.
7. Sistem menghitung laba, margin, dan status kelayakan promo.
8. Pengguna menyimpan paket.

---

## 6. Persyaratan Fungsional

Prioritas: **P0** = wajib MVP; **P1** = penting tahap berikutnya; **P2** = nice-to-have.

### FR-001 — Profil usaha dan pengaturan dasar (P0)

Sistem harus memungkinkan pengguna mengatur:
- Nama usaha dan logo (opsional).
- Mata uang IDR.
- Format angka dan pembulatan harga.
- Zona waktu usaha.
- Persentase atau metode RB Cost.
- Target margin default.
- Kanal penjualan yang digunakan.

**Kriteria penerimaan**
- Pengaturan tersimpan dan digunakan pada sesi berikutnya.
- Nilai persentase divalidasi dalam rentang yang masuk akal.
- Sistem menampilkan satuan mata uang yang konsisten.

### FR-002 — Pengguna dan hak akses (P0)

Sistem harus mendukung setidaknya dua pengguna admin dalam satu ruang usaha.

**Kriteria penerimaan**
- Admin dapat mengundang pengguna kedua.
- Kedua admin dapat melihat dan mengubah data usaha.
- Perubahan penting mencatat pengguna, waktu, dan jenis perubahan.
- Pengguna yang tidak berwenang tidak dapat membuka halaman pengaturan admin.

### FR-003 — Master bahan baku (P0)

Setiap bahan memiliki:
- Nama bahan.
- Kategori (misalnya tepung, gula, dairy, topping, minyak, bahan kemasan).
- Satuan pembelian (kg, gram, liter, ml, butir, pack, pcs, dan lainnya).
- Ukuran/kuantitas dalam satu kemasan pembelian.
- Satuan dasar untuk resep.
- Harga pembelian.
- Biaya tambahan pembelian (opsional, misalnya ongkir yang dialokasikan).
- Tanggal harga berlaku.
- Pemasok dan catatan (opsional).
- Status aktif/nonaktif.

Sistem harus menghitung harga per satuan dasar.

**Contoh:** tepung 25 kg seharga Rp300.000 menghasilkan Rp12/gram.

**Kriteria penerimaan**
- Satuan pembelian dapat dikonversi ke satuan resep.
- Sistem menolak ukuran kemasan nol atau negatif.
- Perubahan harga membuat catatan riwayat baru.
- Bahan nonaktif tidak dapat ditambahkan ke resep baru, tetapi tetap terlihat pada resep historis.

### FR-004 — Konversi satuan (P0)

Sistem harus mendukung konversi standar berat, volume, dan hitungan:
- Berat: kg, gram.
- Volume: liter, ml.
- Hitungan: pcs, butir, pack, lembar, botol.

Konversi antarjenis yang tidak setara (misalnya gram ke ml) tidak boleh dilakukan otomatis kecuali pengguna memasukkan faktor konversi khusus untuk bahan tersebut.

**Kriteria penerimaan**
- Sistem menampilkan satuan asal dan tujuan.
- Faktor konversi khusus disimpan pada bahan terkait.
- Sistem tidak mengasumsikan 1 gram sama dengan 1 ml untuk semua bahan.

### FR-005 — Resep dan komposisi produk (P0)

Setiap produk harus memiliki:
- Nama dan kategori.
- Satuan penjualan (pcs, box, slice, jar, dan lain-lain).
- Daftar bahan dan kuantitas per batch.
- Biaya langsung tambahan per batch (opsional).
- Biaya kemasan per unit atau per batch.
- Jumlah hasil produksi total.
- Jumlah produk layak jual.
- Catatan resep.
- Status aktif/nonaktif.

Sistem menghitung biaya bahan berdasarkan harga satuan dasar saat ini dan menyimpan versi kalkulasi.

**Kriteria penerimaan**
- Produk tidak dapat dihitung jika belum memiliki yield layak jual lebih dari nol.
- Sistem menampilkan total biaya per bahan.
- Sistem menunjukkan biaya per batch dan biaya per unit.
- Jika jumlah layak jual berubah, HPP per unit diperbarui.

### FR-006 — HPP Dasar dan HPP Real (P0)

Sistem harus menampilkan secara terpisah:
- Biaya bahan per batch.
- Biaya langsung produksi per batch.
- Biaya kemasan.
- HPP Dasar per unit.
- RB Cost per unit.
- HPP Real per unit.

Formula baku MVP dijelaskan pada Bagian 7.

**Kriteria penerimaan**
- Pengguna dapat membuka rincian pembentuk HPP.
- Sistem memperlihatkan metode dan persentase RB Cost yang digunakan.
- Hasil pembulatan hanya untuk tampilan/harga jual; penyimpanan kalkulasi tetap memakai presisi desimal.

### FR-007 — Metode RB Cost (P0)

MVP mendukung:
1. Persentase dari HPP Dasar per unit.
2. Nominal tetap per unit.

Tahap berikutnya dapat mendukung alokasi biaya operasional bulanan berdasarkan volume produksi.

**Kriteria penerimaan**
- Pengguna dapat mengganti metode RB Cost.
- Perubahan metode menghitung ulang HPP Real seluruh produk aktif.
- Sistem memperingatkan pengguna bahwa perubahan RB Cost berdampak pada seluruh produk.
- Aplikasi menjelaskan biaya mana yang sudah masuk biaya langsung agar tidak dihitung dua kali.

### FR-008 — Target margin dan harga jual (P0)

Pengguna dapat mengatur target margin per produk dan memakai target default dari pengaturan usaha.

Sistem menampilkan:
- HPP Real.
- Harga jual saat ini.
- Harga impas.
- Harga rekomendasi pada target margin.
- Laba nominal.
- Margin aktual.
- Markup sebagai informasi tambahan bila relevan.

**Kriteria penerimaan**
- Margin dan markup diberi label berbeda.
- Sistem menampilkan formula atau penjelasan singkat.
- Sistem menandai harga jual yang menghasilkan laba nol atau negatif.

### FR-009 — Kanal penjualan dan biaya platform (P0)

Pengguna dapat membuat kanal seperti:
- Offline/toko.
- GoFood.
- GrabFood.
- ShopeeFood.
- Kanal lain yang ditambahkan sendiri.

Setiap kanal dapat memiliki:
- Persentase fee/komisi.
- Biaya tetap per item (opsional).
- Catatan dan tanggal berlaku.

Tarif diisi manual oleh pengguna dan bukan diambil otomatis dari platform.

**Kriteria penerimaan**
- Harga rekomendasi berbeda untuk tiap kanal sesuai fee yang diatur.
- Sistem menampilkan jumlah fee rupiah dan hasil bersih.
- Perubahan fee disimpan dalam riwayat.

### FR-010 — Pembulatan harga (P0)

Pengguna dapat memilih pembulatan ke Rp1, Rp100, Rp500, atau Rp1.000, serta pembulatan ke atas sebagai default.

**Kriteria penerimaan**
- Sistem menampilkan harga sebelum dan sesudah pembulatan.
- Laba dan margin dihitung ulang menggunakan harga setelah pembulatan.

### FR-011 — Simulasi diskon (P0)

Pengguna dapat menguji diskon persentase atau nominal.

Sistem menampilkan:
- Harga sebelum diskon.
- Nilai diskon.
- Harga yang dibayar pelanggan.
- Fee kanal jika berlaku.
- Hasil bersih setelah fee.
- HPP.
- Laba dan margin setelah diskon.

**Kriteria penerimaan**
- Diskon tidak boleh menghasilkan harga negatif.
- Status promo berubah menjadi rugi jika laba setelah diskon negatif.
- Sistem tidak menganggap diskon ditanggung platform kecuali pengguna memilih skenario tersebut.

### FR-012 — Bundling/paket (P0)

Pengguna dapat menggabungkan beberapa produk menjadi satu paket.

Setiap bundling memiliki:
- Nama paket.
- Daftar produk dan kuantitas.
- Kemasan khusus paket.
- Harga normal paket.
- Diskon (opsional).
- Harga jual akhir.
- Kanal penjualan (opsional).

**Kriteria penerimaan**
- HPP paket merupakan jumlah HPP komponen sesuai kuantitas ditambah kemasan/biaya paket.
- Sistem menghitung laba dan margin paket.
- Sistem memberi peringatan jika harga paket di bawah HPP atau margin di bawah ambang minimum yang ditetapkan.

### FR-013 — Notifikasi dampak perubahan bahan (P0)

Ketika harga bahan diperbarui, sistem mengidentifikasi produk dan paket yang terdampak.

**Kriteria penerimaan**
- Pengguna melihat daftar produk terdampak.
- Sistem menampilkan HPP lama dan HPP simulasi baru.
- Harga jual yang sudah dipublikasikan/disimpan tidak diubah tanpa persetujuan pengguna.

### FR-014 — Dashboard (P0)

Dashboard menampilkan:
- Jumlah produk aktif.
- Rata-rata HPP Real.
- Rata-rata margin.
- Produk dengan margin tertinggi dan terendah.
- Produk dengan margin negatif/di bawah batas.
- Bahan yang harganya terakhir berubah.
- Ringkasan produk yang perlu ditinjau ulang.

**Kriteria penerimaan**
- Angka dashboard dihitung dari produk aktif yang mempunyai kalkulasi valid.
- Produk tanpa resep/yield valid tidak masuk ke rata-rata dan ditampilkan sebagai data belum lengkap.
- Label rata-rata menjelaskan bahwa nilai tersebut merupakan rata-rata sederhana, bukan margin gabungan seluruh penjualan.

### FR-015 — Ekspor CSV (P0)

Pengguna dapat mengekspor daftar bahan, produk, HPP, harga jual, kanal, dan bundling ke CSV.

**Kriteria penerimaan**
- File CSV menggunakan UTF-8.
- Nilai rupiah dan persentase dapat dibaca di Excel/Google Sheets.
- Ekspor mengikuti filter yang sedang dipilih bila filter tersedia.
- Sistem tidak mengekspor kata sandi, token, atau data autentikasi.

### FR-016 — Riwayat dan versi kalkulasi (P0)

Sistem menyimpan riwayat perubahan untuk harga bahan, resep, yield, RB Cost, fee kanal, dan harga jual.

**Kriteria penerimaan**
- Pengguna dapat mengetahui siapa yang mengubah data dan kapan.
- Pengguna dapat membandingkan kalkulasi sebelumnya dengan kalkulasi terbaru.
- Versi lama tetap dapat dibaca meskipun tidak lagi menjadi versi aktif.

### FR-017 — Sub-resep (P1)

Sistem dapat membuat komponen resep yang digunakan ulang, seperti adonan dasar, glaze, topping campuran, atau isian.

### FR-018 — Lampiran bukti pembelian (P1)

Pengguna dapat melampirkan foto nota pada perubahan harga bahan. Lampiran hanya menjadi bukti pendukung; aplikasi tidak wajib membaca nota dengan OCR pada MVP.

### FR-019 — Impor CSV (P1)

Pengguna dapat mengimpor bahan/menu dari template CSV dengan validasi dan pratinjau sebelum data disimpan.

---

## 7. Aturan Bisnis dan Formula Perhitungan

Bagian ini menjadi sumber kebenaran untuk implementasi. Semua kalkulasi harus dilakukan di server atau satu modul kalkulasi bersama yang diuji otomatis, bukan dibuat terpisah-pisah pada setiap halaman.

### 7.1 Harga bahan per satuan dasar

```text
harga_per_satuan_dasar = (harga_pembelian + biaya_tambahan_teralokasi)
                         / jumlah_satuan_dasar_dalam_kemasan
```

Contoh:
- Tepung 25 kg = 25.000 gram.
- Harga pembelian = Rp300.000.
- Harga per gram = Rp300.000 / 25.000 = Rp12.

### 7.2 Biaya bahan per batch

```text
biaya_bahan_batch = SUM(kuantitas_bahan_dalam_satuan_dasar
                         x harga_per_satuan_dasar)
```

### 7.3 Biaya kemasan

Kemasan dapat dicatat per batch atau per unit.

```text
biaya_kemasan_per_unit = total_biaya_kemasan_batch / yield_layak_jual
```

Jika kemasan melekat pada satu produk, masukkan kemasan tersebut satu kali saja. Hindari memasukkan kemasan yang sama sekaligus dalam biaya bahan dan biaya kemasan.

### 7.4 HPP Dasar per unit

```text
biaya_produksi_batch = biaya_bahan_batch + biaya_langsung_produksi_batch

hpp_dasar_per_unit = (biaya_produksi_batch / yield_layak_jual)
                     + biaya_kemasan_per_unit
```

`yield_layak_jual` adalah jumlah unit yang benar-benar dapat dijual, bukan jumlah adonan teoritis atau jumlah produk sebelum produk gagal/rusak.

### 7.5 RB Cost

**Metode persentase:**

```text
rb_cost_per_unit = hpp_dasar_per_unit x rb_cost_percentage
```

**Metode nominal tetap:**

```text
rb_cost_per_unit = rb_cost_fixed_amount
```

### 7.6 HPP Real

```text
hpp_real_per_unit = hpp_dasar_per_unit + rb_cost_per_unit
```

### 7.7 Harga jual dengan target margin

Margin adalah laba dibagi harga jual. Margin berbeda dari markup.

```text
harga_jual_sebelum_pembulatan = hpp_real / (1 - target_margin)
laba = harga_jual - hpp_real
margin_aktual = laba / harga_jual
markup = laba / hpp_real
```

Validasi: `target_margin` harus lebih besar atau sama dengan 0 dan kurang dari 1.

### 7.8 Harga jual kanal dengan fee persentase

Misalkan:
- `H` = HPP Real per unit.
- `F` = fee kanal sebagai persentase dari jumlah yang dibayar pelanggan.
- `M` = target margin laba terhadap jumlah yang dibayar pelanggan.
- `C` = biaya tetap kanal per unit.
- `D` = diskon persentase yang ditanggung penjual.

Harga transaksi minimum sebelum diskon untuk mencapai margin target:

```text
harga_transaksi_target = (H + C) / (1 - F - M)
harga_daftar_target = harga_transaksi_target / (1 - D)
```

Syarat: `F + M < 1` dan `D < 1`. Jika syarat tidak terpenuhi, tampilkan pesan bahwa target tidak dapat dicapai dengan parameter tersebut.

Fee dihitung dari harga yang benar-benar dibayar pelanggan setelah diskon, kecuali pengaturan kanal secara eksplisit menentukan dasar perhitungan berbeda. MVP menggunakan dasar ini.

### 7.9 Simulasi promo

```text
harga_dibayar = harga_daftar x (1 - diskon)
fee_platform = (harga_dibayar x fee_percentage) + biaya_tetap
hasil_bersih = harga_dibayar - fee_platform
laba_setelah_fee = hasil_bersih - hpp_real
margin_terhadap_harga_dibayar = laba_setelah_fee / harga_dibayar
```

Untuk penjualan offline tanpa fee, `fee_percentage` dan `biaya_tetap` bernilai nol.

### 7.10 HPP bundling

```text
hpp_paket = SUM(hpp_real_produk x kuantitas_produk)
            + biaya_kemasan_paket
            + biaya_langsung_paket
```

Diskon dan fee kanal diterapkan setelah HPP paket dihitung.

### 7.11 Pembulatan

Harga rekomendasi dibulatkan sesuai konfigurasi. Default yang disarankan adalah pembulatan ke atas agar pembulatan tidak tanpa sengaja menurunkan margin.

```text
harga_bulat = CEILING(harga_hasil / kelipatan_pembulatan)
              x kelipatan_pembulatan
```

Margin aktual harus dihitung ulang dari harga yang sudah dibulatkan.

### 7.12 Contoh uji hitung

Ilustrasi:
- HPP Dasar = Rp6.500.
- RB Cost = 35% x Rp6.500 = Rp2.275.
- HPP Real = Rp8.775.
- Target margin offline = 30%.

```text
Harga jual = 8.775 / (1 - 0,30)
           = Rp12.535,71
Harga setelah pembulatan ke atas Rp500 = Rp13.000
Laba = Rp13.000 - Rp8.775 = Rp4.225
Margin aktual = Rp4.225 / Rp13.000 = 32,5%
```

Untuk kanal dengan fee 20%, target margin 30%, tanpa diskon dan tanpa biaya tetap:

```text
Harga transaksi target = 8.775 / (1 - 0,20 - 0,30)
                       = Rp17.550
```

Jika penjual memberi diskon 10% yang ditanggung sendiri:

```text
Harga daftar target = 17.550 / (1 - 0,10)
                     = Rp19.500
```

Angka ini hanya simulasi matematika. Tarif fee aktual harus dimasukkan pengguna berdasarkan perjanjian/akun merchant masing-masing.

---

## 8. Struktur Menu dan Halaman

### 8.1 Navigasi utama

1. Dashboard
2. Produk & Resep
3. Bahan Baku
4. Bundling / Paket
5. Kalkulator Harga
6. Kanal Penjualan
7. Laporan / Ekspor
8. Pengaturan

### 8.2 Dashboard

Komponen:
- Kartu total produk aktif.
- Kartu rata-rata HPP Real.
- Kartu rata-rata margin.
- Daftar produk margin rendah.
- Daftar bahan dengan perubahan harga terbaru.
- Tindakan cepat: tambah bahan, tambah produk, buat paket.

### 8.3 Halaman Bahan Baku

Komponen:
- Pencarian dan filter kategori.
- Tabel/kartu nama bahan, harga beli, ukuran kemasan, harga per satuan dasar, tanggal pembaruan.
- Form tambah/edit bahan.
- Detail riwayat harga.
- Daftar resep terdampak saat harga diperbarui.

### 8.4 Halaman Produk & Resep

Komponen:
- Daftar produk dan kategori.
- Status kelengkapan resep.
- Form resep per batch.
- Pemilih bahan dan jumlah pemakaian.
- Input yield total dan yield layak jual.
- Input biaya langsung dan kemasan.
- Panel rincian HPP.
- Panel penetapan harga dan margin.

### 8.5 Halaman Kalkulator Harga

Komponen:
- Pemilihan produk.
- Pemilihan kanal.
- Target margin.
- Fee kanal.
- Diskon.
- Pembulatan.
- Hasil harga rekomendasi dan simulasi laba.

### 8.6 Halaman Bundling

Komponen:
- Daftar paket.
- Pemilih produk dan kuantitas.
- Biaya kemasan khusus.
- Harga normal/diskon.
- Ringkasan HPP, fee, laba, margin, dan status promo.

### 8.7 Halaman Laporan

Komponen:
- Filter kategori dan status produk.
- Tabel HPP Dasar, RB Cost, HPP Real, harga jual, laba, margin.
- Ekspor CSV.

### 8.8 Halaman Pengaturan

Komponen:
- Profil usaha.
- RB Cost default.
- Target margin default.
- Aturan pembulatan.
- Daftar kanal dan tarif.
- Pengguna dan hak akses.

---

## 9. Model Data Awal

Model berikut merupakan rancangan logis. Nama tabel/kolom dapat disesuaikan dengan database yang dipilih.

### 9.1 Entitas inti

**businesses**
- id
- name
- currency_code
- timezone
- logo_url
- created_at
- updated_at

**business_members**
- id
- business_id
- user_id
- role
- invited_at
- accepted_at

**ingredients**
- id
- business_id
- name
- category
- purchase_unit
- purchase_quantity
- base_unit
- conversion_factor
- current_purchase_price
- current_extra_cost
- current_cost_per_base_unit
- supplier_name
- is_active
- created_at
- updated_at

**ingredient_price_history**
- id
- ingredient_id
- purchase_quantity
- purchase_unit
- purchase_price
- extra_cost
- effective_date
- note
- created_by
- created_at

**products**
- id
- business_id
- name
- category
- sales_unit
- description
- default_target_margin
- current_list_price
- is_active
- created_at
- updated_at

**recipes**
- id
- product_id
- version_number
- yield_total
- yield_sellable
- direct_batch_cost
- packaging_batch_cost
- packaging_unit_cost
- notes
- is_current
- created_by
- created_at

**recipe_items**
- id
- recipe_id
- ingredient_id
- quantity_in_base_unit
- unit_cost_snapshot
- line_cost_snapshot

**cost_settings**
- id
- business_id
- rb_cost_method
- rb_cost_percentage
- rb_cost_fixed_per_unit
- default_target_margin
- rounding_increment
- rounding_method
- effective_date

**sales_channels**
- id
- business_id
- name
- fee_percentage
- fixed_fee_per_unit
- fee_basis
- effective_date
- is_active

**product_prices**
- id
- product_id
- sales_channel_id
- list_price
- target_margin
- discount_type
- discount_value
- calculated_margin
- effective_date
- created_by

**bundles**
- id
- business_id
- name
- list_price
- discount_type
- discount_value
- special_packaging_cost
- is_active
- created_at
- updated_at

**bundle_items**
- id
- bundle_id
- product_id
- quantity

**calculation_snapshots**
- id
- business_id
- subject_type
- subject_id
- formula_version
- input_snapshot_json
- result_snapshot_json
- created_by
- created_at

**audit_logs**
- id
- business_id
- user_id
- entity_type
- entity_id
- action
- before_json
- after_json
- created_at

### 9.2 Aturan integritas data

- Semua data usaha harus memiliki `business_id`.
- Pengguna hanya boleh mengakses data usaha tempat ia menjadi anggota.
- Data bahan yang sudah digunakan resep tidak boleh dihapus permanen; gunakan status nonaktif/arsip.
- Harga dan resep lama perlu tetap dapat ditelusuri.
- Nilai uang disimpan sebagai tipe decimal/numeric dengan presisi memadai, bukan float.
- Perhitungan historis harus menggunakan snapshot input agar hasil masa lalu tidak berubah ketika harga bahan saat ini diperbarui.

---

## 10. Arsitektur Teknis yang Disarankan

### 10.1 Bentuk aplikasi

- Frontend: web responsif dengan pendekatan PWA.
- Backend: API terautentikasi untuk data usaha, resep, harga, dan kalkulasi.
- Database: PostgreSQL atau database relasional setara.
- Penyimpanan file: object storage untuk logo dan lampiran bukti pembelian pada tahap berikutnya.
- Ekspor: generator CSV di backend.

Jika proyek menggunakan Insforge, gunakan layanan backend/database/auth/storage yang tersedia setelah memvalidasi kemampuan dan batasan aktualnya. Jangan mengasumsikan setiap fitur sudah tersedia tanpa pengujian integrasi.

### 10.2 Prinsip backend

- Semua operasi membaca/menulis data harus memvalidasi keanggotaan pengguna pada `business_id`.
- Kalkulasi HPP dan harga harus berada pada satu modul/service bersama.
- Validasi input dilakukan di frontend dan backend.
- Perubahan harga bahan harus menghasilkan daftar produk terdampak.
- Operasi yang mengubah beberapa data sekaligus sebaiknya memakai transaksi database.
- Simpan versi formula agar perubahan formula di masa depan tidak mengubah interpretasi snapshot lama.

### 10.3 Contoh kelompok API

```text
POST   /api/businesses
GET    /api/businesses/current
PATCH  /api/businesses/current

GET    /api/ingredients
POST   /api/ingredients
GET    /api/ingredients/:id
PATCH  /api/ingredients/:id
POST   /api/ingredients/:id/price-history
GET    /api/ingredients/:id/affected-products

GET    /api/products
POST   /api/products
GET    /api/products/:id
PATCH  /api/products/:id
POST   /api/products/:id/recipes
GET    /api/products/:id/calculation
POST   /api/products/:id/recalculate

GET    /api/channels
POST   /api/channels
PATCH  /api/channels/:id

GET    /api/bundles
POST   /api/bundles
PATCH  /api/bundles/:id
POST   /api/bundles/:id/simulate

GET    /api/reports/costing.csv
GET    /api/audit-logs
```

Nama endpoint adalah rekomendasi awal dan bukan kontrak API final.

### 10.4 Keamanan

- Autentikasi wajib untuk seluruh data usaha.
- Otorisasi berbasis keanggotaan dan peran.
- Terapkan row-level security bila didukung database.
- Jangan menyimpan API key atau secret di frontend.
- Batasi ukuran dan tipe file lampiran.
- Catat tindakan sensitif pada audit log.
- Terapkan backup database berkala dan prosedur pemulihan.

---

## 11. Persyaratan Non-Fungsional

| Area | Persyaratan |
|---|---|
| Responsivitas | Semua fungsi inti dapat dipakai pada HP dan desktop |
| Kinerja | Halaman daftar umum ditargetkan tampil dalam 2,5 detik pada koneksi normal untuk data usaha skala mikro |
| Kalkulasi | Hasil kalkulasi produk standar ditargetkan selesai kurang dari 1 detik setelah data tersedia |
| Akurasi | Perhitungan keuangan menggunakan Decimal/Numeric dan diuji dengan kasus pembanding |
| Keamanan | Data satu usaha tidak boleh terlihat oleh usaha/pengguna lain |
| Keandalan | Kegagalan simpan harus menampilkan pesan dan tidak menghapus input pengguna |
| Auditabilitas | Perubahan harga, resep, biaya, dan pengaturan harus dapat ditelusuri |
| Aksesibilitas | Form memiliki label, pesan validasi, kontras, dan navigasi keyboard yang memadai |
| Lokalisasi | Bahasa Indonesia, IDR, format tanggal Indonesia |
| Backup | Database memiliki backup terjadwal dan proses restore yang diuji |

---

## 12. Validasi dan Penanganan Kesalahan

Sistem wajib menangani setidaknya kondisi berikut:

- Harga pembelian kosong, nol, atau negatif.
- Ukuran kemasan nol atau negatif.
- Faktor konversi tidak tersedia.
- Yield layak jual nol.
- Kuantitas bahan negatif.
- Resep memakai bahan nonaktif.
- Target margin 100% atau lebih.
- Fee kanal ditambah target margin sama dengan atau lebih dari 100%.
- Diskon 100% atau lebih.
- Harga jual di bawah HPP.
- Harga setelah pembulatan lebih rendah daripada harga yang disarankan (tidak boleh terjadi untuk mode pembulatan ke atas).
- Produk paket tidak aktif atau tidak memiliki kalkulasi HPP valid.

Pesan kesalahan harus menjelaskan apa yang perlu diperbaiki, bukan hanya menampilkan “Terjadi kesalahan”.

---

## 13. Kriteria Uji dan Acceptance Test MVP

### AT-001 — Konversi tepung

Diberikan tepung 25 kg seharga Rp300.000 dan tidak ada biaya tambahan, sistem harus menghitung Rp12 per gram.

### AT-002 — HPP per batch

Diberikan biaya bahan Rp150.000, biaya langsung produksi Rp0, yield layak jual 25 unit, dan kemasan Rp500 per unit:
- Biaya produksi per unit = Rp6.000.
- HPP Dasar per unit = Rp6.500.

### AT-003 — RB Cost persentase

Diberikan HPP Dasar Rp6.500 dan RB Cost 35%:
- RB Cost = Rp2.275.
- HPP Real = Rp8.775.

### AT-004 — Harga target margin

Diberikan HPP Real Rp8.775 dan target margin 30%:
- Harga sebelum pembulatan = sekitar Rp12.535,71.
- Jika pembulatan ke atas Rp500, harga = Rp13.000.
- Laba = Rp4.225.
- Margin aktual = 32,5%.

### AT-005 — Harga marketplace

Diberikan HPP Real Rp8.775, fee 20%, target margin 30%, tanpa diskon dan biaya tetap:
- Harga transaksi target = Rp17.550.

### AT-006 — Diskon marketplace

Diberikan parameter AT-005 dan diskon yang ditanggung penjual 10%:
- Harga daftar target = Rp19.500.
- Harga setelah diskon = Rp17.550.
- Fee = Rp3.510.
- Hasil bersih = Rp14.040.
- Laba = Rp5.265.
- Margin terhadap harga yang dibayar = 30%.

### AT-007 — Bundling

Diberikan produk A HPP Rp5.000 sebanyak 2 unit, produk B HPP Rp7.000 sebanyak 1 unit, dan kemasan paket Rp1.000:
- HPP paket = Rp18.000.

### AT-008 — Perubahan harga bahan

Ketika harga bahan dalam resep diperbarui, sistem harus:
- Menyimpan riwayat harga lama dan baru.
- Mengidentifikasi produk terdampak.
- Menampilkan HPP simulasi terbaru.
- Tidak mengubah harga jual tersimpan tanpa persetujuan.

### AT-009 — Isolasi data usaha

Pengguna dari usaha A tidak boleh membaca atau mengubah bahan, produk, resep, dan laporan usaha B.

### AT-010 — Ekspor CSV

Ekspor produk harus memuat setidaknya nama produk, yield, HPP Dasar, RB Cost, HPP Real, harga jual, laba, dan margin.

---

## 14. Analitik Produk

Metrik penggunaan dan kualitas aplikasi yang disarankan:
- Jumlah usaha aktif.
- Jumlah bahan baku yang tersimpan per usaha.
- Jumlah produk dengan resep valid.
- Persentase produk yang memiliki harga jual.
- Jumlah simulasi harga dan bundling.
- Jumlah perubahan harga bahan yang ditinjau.
- Jumlah ekspor CSV.
- Tingkat kegagalan kalkulasi dan penyimpanan.

Jangan mengumpulkan isi resep atau data biaya usaha untuk analitik eksternal tanpa persetujuan pengguna.

---

## 15. Rencana Implementasi Bertahap

### Tahap 0 — Validasi kebutuhan dan formula

- Konfirmasi cara Dapoer Ajung mengukur bahan dan hasil produksi.
- Kumpulkan daftar bahan dan satuan beli.
- Tentukan biaya yang masuk biaya langsung dan biaya yang masuk RB Cost.
- Uji formula dengan 3–5 produk nyata.

**Hasil:** formula disetujui dan data contoh siap.

### Tahap 1 — Fondasi aplikasi

- Setup project, autentikasi, database, dan ruang usaha.
- Implementasi profil usaha dan dua admin.
- Implementasi master bahan dan riwayat harga.

**Hasil:** pengguna dapat mengelola bahan dengan aman.

### Tahap 2 — Resep dan kalkulasi HPP

- Implementasi produk, resep, konversi satuan, yield.
- Implementasi HPP Dasar, RB Cost, dan HPP Real.
- Tambahkan snapshot dan pengujian formula.

**Hasil:** HPP produk dapat dihitung dan diverifikasi.

### Tahap 3 — Harga jual, kanal, dan promo

- Implementasi margin, harga rekomendasi, pembulatan.
- Implementasi fee kanal, diskon, dan bundling.

**Hasil:** pengguna dapat menetapkan harga dan menguji promo.

### Tahap 4 — Dashboard, ekspor, dan audit

- Implementasi dashboard.
- Implementasi dampak perubahan harga bahan.
- Implementasi CSV dan audit log.
- Pengujian mobile dan keamanan.

**Hasil:** MVP siap digunakan pada operasional terbatas.

### Tahap 5 — Evaluasi setelah pemakaian

- Bandingkan hasil aplikasi dengan hitungan manual.
- Catat perbedaan input dan rumus.
- Prioritaskan sub-resep, lampiran nota, impor data, atau integrasi stok berdasarkan kebutuhan nyata.

---

## 16. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Data resep tidak akurat | HPP keliru | Form wajib yield layak jual dan uji hitung manual |
| Biaya masuk dua kali | Harga terlalu tinggi | Klasifikasi biaya langsung vs RB Cost dan peringatan duplikasi |
| Satuan tidak konsisten | Harga bahan salah | Konversi eksplisit dan validasi satuan |
| Fee marketplace berubah | Harga kanal tidak akurat | Tarif manual dengan tanggal berlaku dan catatan |
| Harga jual berubah tanpa sengaja | Kerugian atau perubahan harga publik | Persetujuan sebelum menerapkan rekomendasi |
| Riwayat harga tertimpa | Sulit audit | Simpan price history dan calculation snapshot |
| Akses data lintas usaha | Kebocoran data | Isolasi tenant dan pengujian otorisasi |
| Fitur terlalu banyak di awal | Pengembangan lambat | Fokus MVP pada bahan, resep, HPP, harga, promo, laporan |

---

## 17. Asumsi dan Keputusan yang Masih Perlu Divalidasi

1. Aplikasi versi pertama dipakai oleh satu usaha, yaitu Dapoer Ajung, tetapi struktur database disiapkan agar dapat mendukung banyak usaha.
2. Dua pemilik mendapat akses Admin penuh.
3. Mata uang awal adalah Rupiah (IDR).
4. Bahasa antarmuka adalah Bahasa Indonesia.
5. Harga bahan dan fee kanal diperbarui manual oleh pengguna.
6. RB Cost MVP menggunakan persentase dari HPP Dasar atau nominal tetap per unit.
7. HPP menggunakan yield layak jual, bukan yield teoritis.
8. Pembulatan harga default dilakukan ke atas.
9. Harga jual yang sudah ditetapkan tidak berubah otomatis akibat perubahan HPP.
10. Fitur stok, kasir, dan pembukuan tidak termasuk MVP.

### Pertanyaan validasi sebelum development dimulai

- Apakah biaya tenaga kerja dihitung per batch, per jam, atau dialokasikan melalui RB Cost?
- Apakah gas dan listrik akan dihitung per batch atau melalui persentase/nominal RB Cost?
- Apakah minyak goreng dihitung berdasarkan taksiran pemakaian per batch atau metode lain?
- Apakah satu resep menghasilkan satu ukuran produk atau beberapa varian ukuran?
- Apakah harga marketplace harus mendukung promo yang sebagian ditanggung platform?
- Apakah produk dengan resep sama tetapi topping berbeda dibuat sebagai produk terpisah atau varian?

---

## 18. Definisi Selesai (Definition of Done)

MVP dianggap selesai apabila:

- Seluruh fitur P0 tersedia dan dapat dipakai melalui HP serta desktop.
- Dua akun admin dapat mengakses ruang usaha yang sama.
- Master bahan mendukung konversi satuan dan riwayat harga.
- Produk dapat dibuat dengan resep, kemasan, biaya langsung, serta yield layak jual.
- HPP Dasar, RB Cost, dan HPP Real cocok dengan acceptance test.
- Harga target margin, fee kanal, diskon, dan bundling lolos acceptance test.
- Perubahan harga bahan menampilkan produk terdampak tanpa mengubah harga jual otomatis.
- CSV dapat dibuka di Excel/Google Sheets.
- Isolasi data dan hak akses telah diuji.
- Terdapat dokumentasi cara penggunaan dan backup database.

---

## 19. Glosarium

| Istilah | Arti |
|---|---|
| HPP | Harga Pokok Produksi atau biaya untuk menghasilkan produk |
| HPP Dasar | Biaya bahan, biaya langsung produksi, dan kemasan sebelum alokasi RB Cost |
| RB Cost | Alokasi biaya operasional usaha ke produk |
| HPP Real | HPP Dasar ditambah RB Cost |
| Yield | Jumlah hasil produksi |
| Yield layak jual | Jumlah hasil produksi yang benar-benar dapat dijual |
| Margin | Laba dibagi harga jual |
| Markup | Laba dibagi HPP/modal |
| Fee kanal | Komisi atau biaya yang dikenakan saluran penjualan |
| Bundling | Paket yang menggabungkan beberapa produk |
| Snapshot | Salinan input dan hasil kalkulasi pada waktu tertentu |

---

**Akhir dokumen PRD — Versi 1.0**
