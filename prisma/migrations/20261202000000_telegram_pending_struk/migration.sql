-- ===========================================================================
-- Migrasi: Penyimpanan sementara hasil scan struk Telegram
-- Callback query Telegram bersifat stateless, sehingga item hasil OCR harus
-- disimpan dulu agar tombol "Konfirmasi & Simpan" bisa menulis pembelian.
-- ===========================================================================

create table public.telegram_pending_struk (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null,
  message_id bigint,
  file_url text not null default '',
  items jsonb not null default '[]'::jsonb,
  total_harga integer not null default 0 check (total_harga >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'saving', 'saved', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index telegram_pending_struk_chat_idx
  on public.telegram_pending_struk (chat_id, created_at desc);

create index telegram_pending_struk_status_idx
  on public.telegram_pending_struk (status, created_at desc);

create trigger telegram_pending_struk_set_updated_at
  before update on public.telegram_pending_struk
  for each row execute function public.set_updated_at();
