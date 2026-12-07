-- ===========================================================================
-- Migrasi: Aksi tulis Telegram yang menunggu konfirmasi pemilik
--
-- Bot boleh mengusulkan perubahan (terapkan harga rekomendasi, koreksi stok),
-- tetapi perubahan hanya ditulis setelah tombol konfirmasi ditekan. Karena
-- callback Telegram bersifat stateless, usul aksi disimpan dulu di tabel ini:
--   pending -> processing -> confirmed
--                    \----> failed
--   pending -> cancelled (termasuk kedaluwarsa > 1 jam)
-- Klaim atomik memakai updateMany status='pending' di server sebelum RPC
-- penulisan dipanggil, sehingga tekanan ganda tidak menulis dua kali.
-- ===========================================================================

create table public.telegram_pending_aksi (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null,
  aksi text not null
    check (aksi in ('terapkan_harga', 'koreksi_stok')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'confirmed', 'cancelled', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index telegram_pending_aksi_chat_idx
  on public.telegram_pending_aksi (chat_id, created_at desc);

create index telegram_pending_aksi_status_idx
  on public.telegram_pending_aksi (status, created_at desc);

create trigger telegram_pending_aksi_set_updated_at
  before update on public.telegram_pending_aksi
  for each row execute function public.set_updated_at();
