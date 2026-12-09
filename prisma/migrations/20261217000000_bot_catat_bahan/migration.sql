-- ===========================================================================
-- Migrasi: Bot chat biasa — aksi catat_bahan dari daftar teks
--
-- Pengguna dapat mengirim daftar bahan baku sebagai teks (nama + jumlah +
-- satuan + harga). Usulan disimpan sebagai telegram_pending_aksi
-- 'catat_bahan' dan baru ditulis lewat RPC create_pembelian_bahan setelah
-- pemilik menekan tombol konfirmasi.
-- ===========================================================================

alter table public.telegram_pending_aksi
  drop constraint if exists telegram_pending_aksi_aksi_check;

alter table public.telegram_pending_aksi
  add constraint telegram_pending_aksi_aksi_check
  check (aksi in ('terapkan_harga', 'koreksi_stok', 'catat_pesanan', 'catat_bahan'));
