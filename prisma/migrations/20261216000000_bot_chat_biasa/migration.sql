-- ===========================================================================
-- Migrasi: Bot chat biasa — izinkan aksi catat_pesanan dari chat Telegram
--
-- Aksi tulis dari chat biasa (catat pesanan) disimpan sebagai usulan
-- telegram_pending_aksi dan baru ditulis lewat RPC create_order setelah
-- pemilik menekan tombol konfirmasi, sama seperti terapkan_harga dan
-- koreksi_stok.
-- ===========================================================================

alter table public.telegram_pending_aksi
  drop constraint if exists telegram_pending_aksi_aksi_check;

alter table public.telegram_pending_aksi
  add constraint telegram_pending_aksi_aksi_check
  check (aksi in ('terapkan_harga', 'koreksi_stok', 'catat_pesanan'));
