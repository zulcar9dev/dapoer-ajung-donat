-- ===========================================================================
-- Migrasi: Bahan Baku, Pembelian Bahan, Resep Produk, Produksi Harian
-- Untuk fitur Upload Struk via Telegram + AI Agent
-- ===========================================================================

-- Tabel Bahan Baku
create table public.bahan_baku (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  satuan text not null check (char_length(trim(satuan)) >= 1),
  harga_pokok_per_satuan integer not null check (harga_pokok_per_satuan >= 0),
  stok_tersedia numeric(10,3) not null default 0 check (stok_tersedia >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index bahan_baku_store_name_key
  on public.bahan_baku (store_id, lower(name));
create index bahan_baku_store_idx on public.bahan_baku (store_id);

-- Tabel Pembelian Bahan
create table public.pembelian_bahan (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  tanggal date not null,
  total_harga integer not null check (total_harga >= 0),
  catatan text not null default '',
  file_struk_url text not null default '',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index pembelian_bahan_store_date_idx
  on public.pembelian_bahan (store_id, tanggal);

-- Tabel Item Pembelian Bahan
create table public.pembelian_bahan_item (
  id uuid primary key default gen_random_uuid(),
  pembelian_id uuid not null references public.pembelian_bahan(id) on delete cascade,
  bahan_baku_id uuid references public.bahan_baku(id) on delete set null,
  nama_bahan text not null check (char_length(trim(nama_bahan)) >= 1),
  qty numeric(10,3) not null check (qty > 0),
  satuan text not null check (char_length(trim(satuan)) >= 1),
  harga_satuan integer not null check (harga_satuan >= 0),
  subtotal integer not null check (subtotal >= 0)
);

create index pembelian_bahan_item_pembelian_idx
  on public.pembelian_bahan_item (pembelian_id);

-- Tabel Resep Produk
create table public.resep_produk (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  produk_id uuid not null references public.products(id) on delete cascade,
  bahan_baku_id uuid not null references public.bahan_baku(id) on delete cascade,
  qty_per_pcs numeric(10,3) not null check (qty_per_pcs > 0),
  created_at timestamptz not null default now()
);

create unique index resep_produk_produk_bahan_key
  on public.resep_produk (produk_id, bahan_baku_id);
create index resep_produk_store_idx on public.resep_produk (store_id);

-- Tabel Produksi Harian
create table public.produksi_harian (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  produk_id uuid not null references public.products(id) on delete cascade,
  tanggal date not null,
  jumlah_hasil integer not null check (jumlah_hasil > 0),
  catatan text not null default '',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index produksi_harian_produk_tanggal_key
  on public.produksi_harian (produk_id, tanggal);
create index produksi_harian_store_tanggal_idx
  on public.produksi_harian (store_id, tanggal);

-- Trigger updated_at untuk tabel baru
create trigger bahan_baku_set_updated_at
  before update on public.bahan_baku
  for each row execute function public.set_updated_at();

create trigger pembelian_bahan_set_updated_at
  before update on public.pembelian_bahan
  for each row execute function public.set_updated_at();

-- RPC: upsert_bahan_baku
create or replace function public.upsert_bahan_baku(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_id text;
  v_name text;
  v_satuan text;
  v_harga integer;
  v_stok numeric;
  v_existing uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_name := trim(coalesce(p_input ->> 'name', ''));
  v_satuan := trim(coalesce(p_input ->> 'satuan', 'pcs'));
  v_harga := coalesce((p_input ->> 'hargaPokokPerSatuan')::integer, 0);
  v_stok := coalesce((p_input ->> 'stokTersedia')::numeric, 0);

  if char_length(v_name) < 2 then
    return public.app_error('VALIDATION', 'Nama bahan baku wajib diisi.');
  end if;
  if v_harga < 0 then
    return public.app_error('VALIDATION', 'Harga pokok tidak boleh negatif.');
  end if;

  v_id := coalesce(p_input ->> 'id', '');
  if v_id <> '' then
    select id into v_existing
    from public.bahan_baku
    where id = v_id::uuid and store_id = v_store;
    if v_existing is null then
      return public.app_error('NOT_FOUND', 'Bahan baku tidak ditemukan.');
    end if;
  end if;

  if v_existing is not null then
    update public.bahan_baku
    set name = v_name, satuan = v_satuan, harga_pokok_per_satuan = v_harga,
        stok_tersedia = v_stok, updated_at = now()
    where id = v_existing;
  else
    insert into public.bahan_baku (store_id, name, satuan, harga_pokok_per_satuan, stok_tersedia)
    values (v_store, v_name, v_satuan, v_harga, v_stok);
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- RPC: create_pembelian_bahan
create or replace function public.create_pembelian_bahan(p_input jsonb, p_client_request_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_tanggal date;
  v_total integer := 0;
  v_catatan text := '';
  v_file_struk_url text := '';
  v_items jsonb;
  v_item jsonb;
  v_pembelian_id uuid;
  v_existing uuid;
  v_nama_bahan text;
  v_qty numeric;
  v_satuan text;
  v_harga_satuan integer;
  v_subtotal integer;
  v_bahan_baku_id uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_tanggal := coalesce((p_input ->> 'tanggal')::date, public.business_date());
  v_catatan := trim(coalesce(p_input ->> 'catatan', ''));
  v_file_struk_url := trim(coalesce(p_input ->> 'fileStrukUrl', ''));
  v_items := coalesce(p_input -> 'items', '[]'::jsonb);

  if jsonb_array_length(v_items) = 0 then
    return public.app_error('VALIDATION', 'Minimal satu item pembelian wajib diisi.');
  end if;

  begin
    insert into public.pembelian_bahan (
      store_id, tanggal, total_harga, catatan, file_struk_url, created_by
    )
    values (
      v_store, v_tanggal, 0, v_catatan, v_file_struk_url,
      current_setting('app.user_id', true)::uuid
    )
    returning id into v_pembelian_id;

    for v_item in select * from jsonb_array_elements(v_items) loop
      v_nama_bahan := trim(coalesce(v_item ->> 'namaBahan', ''));
      v_qty := coalesce((v_item ->> 'qty')::numeric, 0);
      v_satuan := trim(coalesce(v_item ->> 'satuan', 'pcs'));
      v_harga_satuan := coalesce((v_item ->> 'hargaSatuan')::integer, 0);
      v_subtotal := round((v_qty * v_harga_satuan)::numeric)::integer;
      v_total := v_total + v_subtotal;

      -- Coba cocokkan dengan bahan baku existing by name
      select id into v_bahan_baku_id
      from public.bahan_baku
      where store_id = v_store and lower(name) = lower(v_nama_bahan)
      limit 1;

      insert into public.pembelian_bahan_item (
        pembelian_id, bahan_baku_id, nama_bahan, qty, satuan,
        harga_satuan, subtotal
      )
      values (
        v_pembelian_id, v_bahan_baku_id, v_nama_bahan, v_qty, v_satuan,
        v_harga_satuan, v_subtotal
      );
    end loop;

    update public.pembelian_bahan
    set total_harga = v_total
    where id = v_pembelian_id;
  exception when others then
    return public.app_error('SERVER', 'Pembelian bahan gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'id', v_pembelian_id,
    'totalHarga', v_total
  );
end;
$$;

-- RPC: save_resep_produk
create or replace function public.save_resep_produk(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$$
declare
  v_store uuid;
  v_produk_id text;
  v_bahan_baku_id text;
  v_qty_per_pcs numeric;
  v_existing uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_produk_id := coalesce(p_input ->> 'produkId', '');
  v_bahan_baku_id := coalesce(p_input ->> 'bahanBakuId', '');
  v_qty_per_pcs := coalesce((p_input ->> 'qtyPerPcs')::numeric, 0);

  if char_length(v_produk_id) = 0 or char_length(v_bahan_baku_id) = 0 then
    return public.app_error('VALIDATION', 'Produk dan bahan baku wajib dipilih.');
  end if;
  if v_qty_per_pcs <= 0 then
    return public.app_error('VALIDATION', 'Qty per pcs harus lebih dari nol.');
  end if;

  select id into v_existing
  from public.resep_produk
  where produk_id = v_produk_id::uuid and bahan_baku_id = v_bahan_baku_id::uuid;

  if v_existing is not null then
    update public.resep_produk
    set qty_per_pcs = v_qty_per_pcs
    where id = v_existing;
  else
    insert into public.resep_produk (store_id, produk_id, bahan_baku_id, qty_per_pcs)
    values (v_store, v_produk_id::uuid, v_bahan_baku_id::uuid, v_qty_per_pcs);
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- RPC: save_produksi_harian
create or replace function public.save_produksi_harian(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$$
declare
  v_store uuid;
  v_produk_id text;
  v_tanggal date;
  v_jumlah_hasil integer;
  v_catatan text := '';
  v_existing uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_produk_id := coalesce(p_input ->> 'produkId', '');
  v_tanggal := coalesce((p_input ->> 'tanggal')::date, public.business_date());
  v_jumlah_hasil := coalesce((p_input ->> 'jumlahHasil')::integer, 0);
  v_catatan := trim(coalesce(p_input ->> 'catatan', ''));

  if char_length(v_produk_id) = 0 then
    return public.app_error('VALIDATION', 'Produk wajib dipilih.');
  end if;
  if v_jumlah_hasil <= 0 then
    return public.app_error('VALIDATION', 'Jumlah hasil harus lebih dari nol.');
  end if;

  select id into v_existing
  from public.produksi_harian
  where produk_id = v_produk_id::uuid and tanggal = v_tanggal;

  if v_existing is not null then
    update public.produksi_harian
    set jumlah_hasil = v_jumlah_hasil, catatan = v_catatan, updated_at = now()
    where id = v_existing;
  else
    insert into public.produksi_harian (store_id, produk_id, tanggal, jumlah_hasil, catatan, created_by)
    values (v_store, v_produk_id::uuid, v_tanggal, v_jumlah_hasil, v_catatan,
            current_setting('app.user_id', true)::uuid);
  end if;

  return jsonb_build_object('ok', true);
end;
$$;