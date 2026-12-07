-- ===========================================================================
-- Migrasi: HPP Real & Harga Jual (Phase A)
--
-- Keputusan bisnis:
--   * HPP per pcs = biaya bahan + biaya langsung + biaya kemasan.
--   * RB Cost dihitung dari HPP Dasar (persen) atau nominal tetap, dan boleh
--     dioverride per produk.
--   * HPP Real = HPP Dasar + RB Cost.
--   * Produk paket memakai HPP Real tiap isi paket; RB tidak dihitung ulang.
--   * Harga rekomendasi = ceil(HPP Real / (1 - margin) / pembulatan) x pembulatan.
--   * Harga jual hanya berubah lewat aksi eksplisit dan selalu dicatat.
--   * Stok bahan baku punya buku mutasi append-only agar koreksi manual bisa
--     diaudit (dipakai web dan bot Telegram).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Pengaturan toko (target margin, RB default, pembulatan)
-- ---------------------------------------------------------------------------

create table if not exists public.pengaturan_toko (
  store_id uuid primary key references public.stores(id) on delete cascade,
  target_margin_persen numeric(5,2) not null default 30
    check (target_margin_persen >= 0 and target_margin_persen < 100),
  rb_mode text not null default 'persen'
    check (rb_mode in ('persen', 'nominal')),
  rb_nilai numeric(14,2) not null default 0
    check (rb_nilai >= 0),
  pembulatan integer not null default 500
    check (pembulatan >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Riwayat harga bahan baku (setiap perubahan harga punya jejak)
-- ---------------------------------------------------------------------------

create table if not exists public.bahan_baku_harga (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  bahan_baku_id uuid not null references public.bahan_baku(id) on delete cascade,
  harga integer not null check (harga >= 0),
  sumber text not null default 'manual'
    check (sumber in ('awal', 'pembelian', 'manual', 'koreksi')),
  ref_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists bahan_baku_harga_bahan_idx
  on public.bahan_baku_harga (bahan_baku_id, created_at desc);
create index if not exists bahan_baku_harga_store_idx
  on public.bahan_baku_harga (store_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Buku mutasi stok bahan baku (append-only)
-- ---------------------------------------------------------------------------

create table if not exists public.bahan_baku_stok_mutasi (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  bahan_baku_id uuid not null references public.bahan_baku(id) on delete cascade,
  tanggal date not null default public.business_date(),
  delta numeric(12,3) not null,
  stok_setelah numeric(12,3) not null check (stok_setelah >= 0),
  sumber text not null
    check (sumber in ('awal', 'pembelian', 'produksi', 'koreksi')),
  alasan text not null default '',
  ref_type text,
  ref_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists bahan_baku_stok_mutasi_bahan_idx
  on public.bahan_baku_stok_mutasi (bahan_baku_id, created_at desc);
create index if not exists bahan_baku_stok_mutasi_store_idx
  on public.bahan_baku_stok_mutasi (store_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Biaya langsung, kemasan, dan override RB per produk
-- ---------------------------------------------------------------------------

create table if not exists public.produk_biaya (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  produk_id uuid not null references public.products(id) on delete cascade,
  biaya_langsung_per_pcs integer not null default 0
    check (biaya_langsung_per_pcs >= 0),
  biaya_kemasan_per_pcs integer not null default 0
    check (biaya_kemasan_per_pcs >= 0),
  rb_mode text not null default 'default'
    check (rb_mode in ('default', 'persen', 'nominal')),
  rb_nilai numeric(14,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists produk_biaya_produk_key
  on public.produk_biaya (produk_id);
create index if not exists produk_biaya_store_idx
  on public.produk_biaya (store_id);

-- ---------------------------------------------------------------------------
-- Riwayat harga jual produk (perubahan eksplisit)
-- ---------------------------------------------------------------------------

create table if not exists public.produk_harga_riwayat (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  produk_id uuid not null references public.products(id) on delete cascade,
  harga_lama integer not null check (harga_lama >= 0),
  harga_baru integer not null check (harga_baru >= 0),
  hpp_real integer not null default 0 check (hpp_real >= 0),
  margin_persen numeric(6,2),
  sumber text not null default 'manual'
    check (sumber in ('manual', 'rekomendasi')),
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists produk_harga_riwayat_produk_idx
  on public.produk_harga_riwayat (produk_id, created_at desc);
create index if not exists produk_harga_riwayat_store_idx
  on public.produk_harga_riwayat (store_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Kolom baru pada master bahan baku
-- ---------------------------------------------------------------------------

alter table public.bahan_baku
  add column if not exists kategori text not null default '',
  add column if not exists satuan_beli text not null default '',
  add column if not exists isi_kemasan numeric(12,3) not null default 1
    check (isi_kemasan > 0),
  add column if not exists supplier text not null default '',
  add column if not exists aktif boolean not null default true,
  add column if not exists stok_minimum numeric(12,3) not null default 0
    check (stok_minimum >= 0);

-- ---------------------------------------------------------------------------
-- Kolom baru pada pembelian bahan
-- ---------------------------------------------------------------------------

alter table public.pembelian_bahan
  add column if not exists sumber text not null default 'manual'
    check (sumber in ('manual', 'telegram', 'stok_awal'));

alter table public.pembelian_bahan_item
  add column if not exists satuan_dasar text not null default '',
  add column if not exists isi_kemasan numeric(12,3) not null default 1
    check (isi_kemasan > 0),
  add column if not exists qty_dasar numeric(12,3) not null default 0
    check (qty_dasar >= 0),
  add column if not exists harga_per_satuan_dasar integer not null default 0
    check (harga_per_satuan_dasar >= 0);

-- ---------------------------------------------------------------------------
-- Snapshot HPP pada produksi harian
-- ---------------------------------------------------------------------------

alter table public.produksi_harian
  add column if not exists hpp_dasar_per_pcs integer not null default 0,
  add column if not exists rb_cost_per_pcs integer not null default 0,
  add column if not exists hpp_real_per_pcs integer not null default 0;

-- ---------------------------------------------------------------------------
-- Helper: hitung HPP satu produk (dipakai web, produksi, dan bot)
-- ---------------------------------------------------------------------------

create or replace function public.hpp_produk_internal(p_store uuid, p_produk_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_produk public.products%rowtype;
  v_target_margin numeric := 30;
  v_setting_rb_mode text := 'persen';
  v_setting_rb_nilai numeric := 0;
  v_pembulatan integer := 500;
  v_langsung integer := 0;
  v_kemasan integer := 0;
  v_biaya_rb_mode text := 'default';
  v_biaya_rb_nilai numeric;
  v_bahan numeric := 0;
  v_hpp_dasar integer := 0;
  v_rb integer := 0;
  v_hpp_real integer := 0;
  v_rincian jsonb := '[]'::jsonb;
  v_rb_mode text;
  v_rb_nilai numeric;
  v_komponen jsonb;
begin
  select * into v_produk
  from public.products
  where id = p_produk_id and store_id = p_store;

  if not found then
    return null;
  end if;

  select target_margin_persen, rb_mode, rb_nilai, pembulatan
    into v_target_margin, v_setting_rb_mode, v_setting_rb_nilai, v_pembulatan
  from public.pengaturan_toko
  where store_id = p_store;

  if not found then
    v_target_margin := 30;
    v_setting_rb_mode := 'persen';
    v_setting_rb_nilai := 0;
    v_pembulatan := 500;
  end if;

  select biaya_langsung_per_pcs, biaya_kemasan_per_pcs, rb_mode, rb_nilai
    into v_langsung, v_kemasan, v_biaya_rb_mode, v_biaya_rb_nilai
  from public.produk_biaya
  where produk_id = p_produk_id and store_id = p_store;

  if not found then
    v_langsung := 0;
    v_kemasan := 0;
    v_biaya_rb_mode := 'default';
    v_biaya_rb_nilai := null;
  end if;

  if v_produk.type = 'package' then
    -- Paket: jumlahkan HPP Real tiap isi. RB sudah melekat di isinya.
    select
      coalesce(jsonb_agg(
        jsonb_build_object(
          'produkId', pc.component_id,
          'nama', cp.name,
          'qty', pc.quantity,
          'hppRealPerPcs', round(comp.hpp)::integer,
          'subtotal', round(comp.hpp * pc.quantity)::integer
        )
        order by cp.name
      ), '[]'::jsonb),
      coalesce(sum(comp.hpp * pc.quantity), 0)
    into v_rincian, v_bahan
    from public.product_components pc
    join public.products cp on cp.id = pc.component_id
    cross join lateral (
      select coalesce(
        (public.hpp_produk_internal(p_store, pc.component_id) ->> 'hppRealPerPcs')::numeric,
        0
      ) as hpp
    ) comp
    where pc.package_id = p_produk_id;

    v_rb_mode := 'none';
    v_rb_nilai := 0;
    v_rb := 0;
  else
    select
      coalesce(jsonb_agg(
        jsonb_build_object(
          'bahanBakuId', b.id,
          'nama', b.name,
          'satuan', b.satuan,
          'qtyPerPcs', r.qty_per_pcs,
          'hargaPokokPerSatuan', b.harga_pokok_per_satuan,
          'subtotal', round(r.qty_per_pcs * b.harga_pokok_per_satuan)::integer
        )
        order by b.name
      ), '[]'::jsonb),
      coalesce(sum(r.qty_per_pcs * b.harga_pokok_per_satuan), 0)
    into v_rincian, v_bahan
    from public.resep_produk r
    join public.bahan_baku b on b.id = r.bahan_baku_id
    where r.produk_id = p_produk_id
      and r.store_id = p_store
      and b.aktif;

    v_rb_mode := coalesce(nullif(v_biaya_rb_mode, ''), 'default');

    if v_rb_mode = 'default' then
      v_rb_mode := v_setting_rb_mode;
      v_rb_nilai := v_setting_rb_nilai;
    else
      v_rb_nilai := coalesce(v_biaya_rb_nilai, 0);
    end if;
  end if;

  v_hpp_dasar := greatest(round(v_bahan), 0)::integer + v_langsung + v_kemasan;

  if v_produk.type <> 'package' then
    if v_rb_mode = 'nominal' then
      v_rb := greatest(round(v_rb_nilai), 0)::integer;
    else
      v_rb := greatest(round(v_hpp_dasar * v_rb_nilai / 100), 0)::integer;
    end if;
  end if;

  v_hpp_real := v_hpp_dasar + v_rb;

  return jsonb_build_object(
    'produkId', p_produk_id,
    'nama', v_produk.name,
    'tipe', v_produk.type,
    'hargaJual', v_produk.price,
    'targetMarginPersen', v_target_margin,
    'pembulatan', v_pembulatan,
    'biayaLangsungPerPcs', v_langsung,
    'biayaKemasanPerPcs', v_kemasan,
    'hppDasarPerPcs', v_hpp_dasar,
    'rbCostPerPcs', v_rb,
    'hppRealPerPcs', v_hpp_real,
    'hppPerPcs', v_hpp_real,
    'rbMode', v_rb_mode,
    'rbNilai', v_rb_nilai,
    'marginPersen', case
      when v_produk.price > 0 then round((v_produk.price - v_hpp_real) * 100.0 / v_produk.price, 2)
      else null
    end,
    'rincian', v_rincian
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Helper: harga jual rekomendasi
-- ---------------------------------------------------------------------------

create or replace function public.harga_rekomendasi_internal(
  p_hpp_real integer,
  p_margin numeric,
  p_pembulatan integer
)
returns integer
language sql
immutable
as $$
  select case
    when p_hpp_real <= 0 then 0
    else greatest(
      ceil(
        (p_hpp_real / (1 - (least(greatest(coalesce(p_margin, 30), 0), 95) / 100.0)))
        / greatest(coalesce(p_pembulatan, 1), 1)
      ) * greatest(coalesce(p_pembulatan, 1), 1),
      p_hpp_real
    )::integer
  end;
$$;

-- ---------------------------------------------------------------------------
-- Helper: daftar margin semua produk untuk tab Harga & Margin
-- ---------------------------------------------------------------------------

create or replace function public.margin_dashboard_internal(p_store uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with pengaturan as (
    select
      coalesce((select target_margin_persen from public.pengaturan_toko where store_id = p_store), 30) as margin,
      coalesce((select pembulatan from public.pengaturan_toko where store_id = p_store), 500) as pembulatan
  ),
  items as (
    select
      p.id,
      p.name,
      p.type,
      p.price,
      p.active,
      (public.hpp_produk_internal(p_store, p.id)) as hpp
    from public.products p
    where p.store_id = p_store
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'produkId', i.id,
        'nama', i.name,
        'tipe', i.type,
        'aktif', i.active,
        'hargaJual', i.price,
        'hppDasarPerPcs', coalesce((i.hpp ->> 'hppDasarPerPcs')::integer, 0),
        'rbCostPerPcs', coalesce((i.hpp ->> 'rbCostPerPcs')::integer, 0),
        'hppRealPerPcs', coalesce((i.hpp ->> 'hppRealPerPcs')::integer, 0),
        'marginPersen', (i.hpp ->> 'marginPersen')::numeric,
        'diBawahTarget', case
          when (i.hpp ->> 'marginPersen') is null then false
          else (i.hpp ->> 'marginPersen')::numeric < (select margin from pengaturan)
        end,
        'rekomendasiHarga', public.harga_rekomendasi_internal(
          coalesce((i.hpp ->> 'hppRealPerPcs')::integer, 0),
          (select margin from pengaturan),
          (select pembulatan from pengaturan)
        )
      )
      order by case when i.type = 'single' then 0 else 1 end, i.name
    ),
    '[]'::jsonb
  )
  from items i;
$$;

-- ---------------------------------------------------------------------------
-- Snapshot toko: tambah pengaturan, biaya produk, riwayat, dan margin
-- ---------------------------------------------------------------------------

create or replace function public.get_store_snapshot_internal(p_store uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'storeName', coalesce((select name from public.stores where id = p_store), ''),
    'pengaturan', coalesce((
      select jsonb_build_object(
        'targetMarginPersen', pt.target_margin_persen,
        'rbMode', pt.rb_mode,
        'rbNilai', pt.rb_nilai,
        'pembulatan', pt.pembulatan
      )
      from public.pengaturan_toko pt
      where pt.store_id = p_store
    ), jsonb_build_object(
      'targetMarginPersen', 30,
      'rbMode', 'persen',
      'rbNilai', 0,
      'pembulatan', 500
    )),
    'products', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'category', c.name,
          'type', p.type,
          'unit', p.unit,
          'price', p.price,
          'description', p.description,
          'active', p.active,
          'components', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'productId', pc.component_id,
                'quantity', pc.quantity
              )
              order by cp.name
            )
            from public.product_components pc
            join public.products cp on cp.id = pc.component_id
            where pc.package_id = p.id
          ), '[]'::jsonb)
        )
        order by case when p.type = 'single' then 0 else 1 end, p.name
      )
      from public.products p
      join public.categories c on c.id = p.category_id
      where p.store_id = p_store
    ), '[]'::jsonb),
    'sales', coalesce((
      select jsonb_agg(public.sale_json(s.id) order by s.at desc)
      from public.sales s
      where s.store_id = p_store
    ), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(public.order_json(o.id) order by o.created_at desc)
      from public.orders o
      where o.store_id = p_store
    ), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', e.id,
          'date', e.date,
          'amount', e.amount,
          'note', e.note,
          'createdAt', e.created_at
        )
        order by e.date desc, e.created_at desc
      )
      from public.expenses e
      where e.store_id = p_store
    ), '[]'::jsonb),
    'stocks', coalesce((
      select jsonb_object_agg(sb.product_id, sb.quantity)
      from public.stock_balances sb
      where sb.store_id = p_store
    ), '{}'::jsonb),
    'adjustments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'at', m.at,
          'productId', m.product_id,
          'productName', m.product_name,
          'unit', m.unit,
          'delta', m.delta,
          'reason', m.reason,
          'source', m.source,
          'refCode', m.ref_code
        )
        order by m.at desc
      )
      from public.stock_movements m
      where m.store_id = p_store
    ), '[]'::jsonb),
    'bahanBaku', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', b.id,
          'name', b.name,
          'kategori', b.kategori,
          'satuan', b.satuan,
          'satuanBeli', b.satuan_beli,
          'isiKemasan', b.isi_kemasan,
          'supplier', b.supplier,
          'aktif', b.aktif,
          'stokMinimum', b.stok_minimum,
          'hargaPokokPerSatuan', b.harga_pokok_per_satuan,
          'stokTersedia', b.stok_tersedia,
          'updatedAt', b.updated_at
        )
        order by b.name
      )
      from public.bahan_baku b
      where b.store_id = p_store
    ), '[]'::jsonb),
    'bahanHarga', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', bh.id,
          'bahanBakuId', bh.bahan_baku_id,
          'harga', bh.harga,
          'sumber', bh.sumber,
          'createdAt', bh.created_at
        )
        order by bh.created_at desc
      )
      from public.bahan_baku_harga bh
      where bh.store_id = p_store
        and bh.created_at >= now() - interval '180 days'
    ), '[]'::jsonb),
    'stokMutasi', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sm.id,
          'bahanBakuId', sm.bahan_baku_id,
          'tanggal', sm.tanggal,
          'delta', sm.delta,
          'stokSetelah', sm.stok_setelah,
          'sumber', sm.sumber,
          'alasan', sm.alasan,
          'refType', sm.ref_type,
          'refId', sm.ref_id,
          'createdAt', sm.created_at
        )
        order by sm.created_at desc
      )
      from public.bahan_baku_stok_mutasi sm
      where sm.store_id = p_store
        and sm.created_at >= now() - interval '90 days'
    ), '[]'::jsonb),
    'resep', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'produkId', r.produk_id,
          'bahanBakuId', r.bahan_baku_id,
          'qtyPerPcs', r.qty_per_pcs
        )
        order by r.produk_id, r.created_at
      )
      from public.resep_produk r
      where r.store_id = p_store
    ), '[]'::jsonb),
    'produkBiaya', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'produkId', pb.produk_id,
          'biayaLangsungPerPcs', pb.biaya_langsung_per_pcs,
          'biayaKemasanPerPcs', pb.biaya_kemasan_per_pcs,
          'rbMode', pb.rb_mode,
          'rbNilai', pb.rb_nilai
        )
        order by pb.produk_id
      )
      from public.produk_biaya pb
      where pb.store_id = p_store
    ), '[]'::jsonb),
    'hargaRiwayat', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', pr.id,
          'produkId', pr.produk_id,
          'hargaLama', pr.harga_lama,
          'hargaBaru', pr.harga_baru,
          'hppReal', pr.hpp_real,
          'marginPersen', pr.margin_persen,
          'sumber', pr.sumber,
          'createdAt', pr.created_at
        )
        order by pr.created_at desc
      )
      from public.produk_harga_riwayat pr
      where pr.store_id = p_store
        and pr.created_at >= now() - interval '180 days'
    ), '[]'::jsonb),
    'marginDashboard', public.margin_dashboard_internal(p_store),
    'produksiHarian', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', ph.id,
          'produkId', ph.produk_id,
          'tanggal', ph.tanggal,
          'jumlahHasil', ph.jumlah_hasil,
          'catatan', ph.catatan,
          'hppPerPcs', ph.hpp_per_pcs,
          'totalHpp', ph.total_hpp,
          'hppDasarPerPcs', ph.hpp_dasar_per_pcs,
          'rbCostPerPcs', ph.rb_cost_per_pcs,
          'hppRealPerPcs', ph.hpp_real_per_pcs
        )
        order by ph.tanggal desc, ph.created_at desc
      )
      from public.produksi_harian ph
      where ph.store_id = p_store
        and ph.tanggal >= public.business_date() - 90
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- RPC: pengaturan toko
-- ---------------------------------------------------------------------------

create or replace function public.get_pengaturan_toko()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  insert into public.pengaturan_toko (store_id)
  values (v_store)
  on conflict (store_id) do nothing;

  return jsonb_build_object(
    'ok', true,
    'pengaturan', (
      select jsonb_build_object(
        'targetMarginPersen', pt.target_margin_persen,
        'rbMode', pt.rb_mode,
        'rbNilai', pt.rb_nilai,
        'pembulatan', pt.pembulatan
      )
      from public.pengaturan_toko pt
      where pt.store_id = v_store
    )
  );
end;
$$;

create or replace function public.save_pengaturan_toko(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_margin numeric;
  v_rb_mode text;
  v_rb_nilai numeric;
  v_pembulatan integer;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_margin := coalesce((p_input ->> 'targetMarginPersen')::numeric, 30);
  v_rb_mode := lower(trim(coalesce(nullif(p_input ->> 'rbMode', ''), 'persen')));
  v_rb_nilai := coalesce((p_input ->> 'rbNilai')::numeric, 0);
  v_pembulatan := coalesce((p_input ->> 'pembulatan')::integer, 500);

  if v_margin < 0 or v_margin >= 100 then
    return public.app_error('VALIDATION', 'Target margin harus antara 0 dan 99 persen.');
  end if;
  if v_rb_mode not in ('persen', 'nominal') then
    return public.app_error('VALIDATION', 'Mode RB harus persen atau nominal.');
  end if;
  if v_rb_nilai < 0 then
    return public.app_error('VALIDATION', 'Nilai RB tidak boleh negatif.');
  end if;
  if v_pembulatan < 1 then
    return public.app_error('VALIDATION', 'Pembulatan minimal Rp 1.');
  end if;

  begin
    insert into public.pengaturan_toko (
      store_id, target_margin_persen, rb_mode, rb_nilai, pembulatan, updated_at
    )
    values (v_store, v_margin, v_rb_mode, v_rb_nilai, v_pembulatan, now())
    on conflict (store_id) do update
    set target_margin_persen = excluded.target_margin_persen,
        rb_mode = excluded.rb_mode,
        rb_nilai = excluded.rb_nilai,
        pembulatan = excluded.pembulatan,
        updated_at = now();
  exception when others then
    return public.app_error('SERVER', 'Pengaturan gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: biaya produk
-- ---------------------------------------------------------------------------

create or replace function public.save_produk_biaya(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_produk_id text;
  v_langsung integer;
  v_kemasan integer;
  v_rb_mode text;
  v_rb_nilai numeric;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_produk_id := coalesce(p_input ->> 'produkId', '');
  v_langsung := coalesce((p_input ->> 'biayaLangsungPerPcs')::integer, 0);
  v_kemasan := coalesce((p_input ->> 'biayaKemasanPerPcs')::integer, 0);
  v_rb_mode := lower(trim(coalesce(nullif(p_input ->> 'rbMode', ''), 'default')));
  v_rb_nilai := nullif(p_input ->> 'rbNilai', '')::numeric;

  if char_length(v_produk_id) = 0 then
    return public.app_error('VALIDATION', 'Produk wajib dipilih.');
  end if;
  if v_langsung < 0 or v_kemasan < 0 then
    return public.app_error('VALIDATION', 'Biaya tidak boleh negatif.');
  end if;
  if v_rb_mode not in ('default', 'persen', 'nominal') then
    return public.app_error('VALIDATION', 'Mode RB produk tidak dikenal.');
  end if;
  if v_rb_nilai is not null and v_rb_nilai < 0 then
    return public.app_error('VALIDATION', 'Nilai RB tidak boleh negatif.');
  end if;

  if not exists (
    select 1 from public.products
    where id = v_produk_id::uuid and store_id = v_store
  ) then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  begin
    insert into public.produk_biaya (
      store_id, produk_id, biaya_langsung_per_pcs, biaya_kemasan_per_pcs,
      rb_mode, rb_nilai, updated_at
    )
    values (
      v_store, v_produk_id::uuid, v_langsung, v_kemasan,
      v_rb_mode,
      case when v_rb_mode = 'default' then null else v_rb_nilai end,
      now()
    )
    on conflict (produk_id) do update
    set biaya_langsung_per_pcs = excluded.biaya_langsung_per_pcs,
        biaya_kemasan_per_pcs = excluded.biaya_kemasan_per_pcs,
        rb_mode = excluded.rb_mode,
        rb_nilai = excluded.rb_nilai,
        updated_at = now();
  exception when others then
    return public.app_error('SERVER', 'Biaya produk gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: rekomendasi & penerapan harga jual
-- ---------------------------------------------------------------------------

create or replace function public.rekomendasi_harga_produk(
  p_produk_id uuid,
  p_margin_persen numeric default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_hpp jsonb;
  v_margin numeric;
  v_pembulatan integer;
  v_hpp_real integer;
  v_rekomendasi integer;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_hpp := public.hpp_produk_internal(v_store, p_produk_id);
  if v_hpp is null then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  select coalesce((select target_margin_persen from public.pengaturan_toko where store_id = v_store), 30),
         coalesce((select pembulatan from public.pengaturan_toko where store_id = v_store), 500)
    into v_margin, v_pembulatan;

  if p_margin_persen is not null then
    v_margin := p_margin_persen;
  end if;

  v_hpp_real := coalesce((v_hpp ->> 'hppRealPerPcs')::integer, 0);
  v_rekomendasi := public.harga_rekomendasi_internal(v_hpp_real, v_margin, v_pembulatan);

  return jsonb_build_object(
    'ok', true,
    'produkId', p_produk_id,
    'hppDasarPerPcs', coalesce((v_hpp ->> 'hppDasarPerPcs')::integer, 0),
    'rbCostPerPcs', coalesce((v_hpp ->> 'rbCostPerPcs')::integer, 0),
    'hppRealPerPcs', v_hpp_real,
    'hargaSekarang', coalesce((v_hpp ->> 'hargaJual')::integer, 0),
    'marginPersen', v_margin,
    'pembulatan', v_pembulatan,
    'rekomendasiHarga', v_rekomendasi
  );
end;
$$;

create or replace function public.terapkan_harga_produk(
  p_produk_id uuid,
  p_harga integer default null,
  p_sumber text default 'rekomendasi'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_harga_lama integer;
  v_harga_baru integer;
  v_hpp jsonb;
  v_hpp_real integer;
  v_margin numeric;
  v_sumber text;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  select price into v_harga_lama
  from public.products
  where id = p_produk_id and store_id = v_store
  for update;

  if not found then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  v_hpp := public.hpp_produk_internal(v_store, p_produk_id);
  v_hpp_real := coalesce((v_hpp ->> 'hppRealPerPcs')::integer, 0);
  v_sumber := case when p_sumber = 'manual' then 'manual' else 'rekomendasi' end;

  v_harga_baru := coalesce(p_harga, public.harga_rekomendasi_internal(
    v_hpp_real,
    coalesce((v_hpp ->> 'targetMarginPersen')::numeric, 30),
    coalesce((v_hpp ->> 'pembulatan')::integer, 500)
  ));

  if v_harga_baru is null or v_harga_baru <= 0 then
    return public.app_error('VALIDATION', 'Harga jual harus lebih dari nol.');
  end if;

  v_margin := case
    when v_harga_baru > 0 then round((v_harga_baru - v_hpp_real) * 100.0 / v_harga_baru, 2)
    else null
  end;

  begin
    update public.products
    set price = v_harga_baru, updated_at = now()
    where id = p_produk_id and store_id = v_store;

    insert into public.produk_harga_riwayat (
      store_id, produk_id, harga_lama, harga_baru, hpp_real, margin_persen,
      sumber, created_by
    )
    values (
      v_store, p_produk_id, v_harga_lama, v_harga_baru, v_hpp_real, v_margin,
      v_sumber, nullif(current_setting('app.user_id', true), '')::uuid
    );
  exception when others then
    return public.app_error('SERVER', 'Harga produk gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'hargaBaru', v_harga_baru,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: koreksi stok bahan baku (dengan alasan wajib)
-- ---------------------------------------------------------------------------

create or replace function public.koreksi_stok_bahan(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_bahan_id text;
  v_stok_baru numeric;
  v_alasan text;
  v_bahan public.bahan_baku%rowtype;
  v_delta numeric;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_bahan_id := coalesce(p_input ->> 'bahanBakuId', '');
  v_stok_baru := coalesce((p_input ->> 'stokBaru')::numeric, -1);
  v_alasan := trim(coalesce(p_input ->> 'alasan', ''));

  if char_length(v_bahan_id) = 0 then
    return public.app_error('VALIDATION', 'Bahan baku wajib dipilih.');
  end if;
  if v_stok_baru < 0 then
    return public.app_error('VALIDATION', 'Stok baru tidak boleh negatif.');
  end if;
  if char_length(v_alasan) < 3 then
    return public.app_error('VALIDATION', 'Alasan koreksi wajib diisi (minimal 3 karakter).');
  end if;

  select * into v_bahan
  from public.bahan_baku
  where id = v_bahan_id::uuid and store_id = v_store
  for update;

  if not found then
    return public.app_error('NOT_FOUND', 'Bahan baku tidak ditemukan.');
  end if;

  v_delta := v_stok_baru - v_bahan.stok_tersedia;

  if v_delta = 0 then
    return jsonb_build_object(
      'ok', true,
      'store', public.get_store_snapshot_internal(v_store)
    );
  end if;

  begin
    update public.bahan_baku
    set stok_tersedia = v_stok_baru, updated_at = now()
    where id = v_bahan.id;

    insert into public.bahan_baku_stok_mutasi (
      store_id, bahan_baku_id, tanggal, delta, stok_setelah, sumber,
      alasan, ref_type, created_by
    )
    values (
      v_store, v_bahan.id, public.business_date(), v_delta, v_stok_baru,
      'koreksi', v_alasan, 'koreksi_manual',
      nullif(current_setting('app.user_id', true), '')::uuid
    );
  exception when others then
    return public.app_error('SERVER', 'Koreksi stok gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: upsert_bahan_baku (tambah kolom master + jejak harga)
-- ---------------------------------------------------------------------------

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
  v_kategori text;
  v_satuan_beli text;
  v_isi numeric;
  v_supplier text;
  v_aktif boolean;
  v_stok_min numeric;
  v_existing uuid;
  v_conflict uuid;
  v_harga_lama integer;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_name := trim(coalesce(p_input ->> 'name', ''));
  v_satuan := public.normalize_satuan(coalesce(p_input ->> 'satuan', 'pcs'));
  v_harga := coalesce((p_input ->> 'hargaPokokPerSatuan')::integer, 0);
  v_stok := coalesce((p_input ->> 'stokTersedia')::numeric, 0);
  v_kategori := trim(coalesce(p_input ->> 'kategori', ''));
  v_satuan_beli := trim(coalesce(p_input ->> 'satuanBeli', ''));
  v_isi := coalesce(nullif((p_input ->> 'isiKemasan')::numeric, 0), 1);
  v_supplier := trim(coalesce(p_input ->> 'supplier', ''));
  v_aktif := coalesce((p_input ->> 'aktif')::boolean, true);
  v_stok_min := greatest(coalesce((p_input ->> 'stokMinimum')::numeric, 0), 0);

  if char_length(v_name) < 2 then
    return public.app_error('VALIDATION', 'Nama bahan baku wajib diisi.');
  end if;
  if v_harga < 0 then
    return public.app_error('VALIDATION', 'Harga pokok tidak boleh negatif.');
  end if;
  if v_stok < 0 then
    return public.app_error('VALIDATION', 'Stok tidak boleh negatif.');
  end if;
  if v_isi <= 0 then
    return public.app_error('VALIDATION', 'Isi kemasan harus lebih dari nol.');
  end if;

  v_id := coalesce(p_input ->> 'id', '');
  v_existing := null;

  if v_id <> '' then
    select id into v_existing
    from public.bahan_baku
    where id = v_id::uuid and store_id = v_store;
    if v_existing is null then
      return public.app_error('NOT_FOUND', 'Bahan baku tidak ditemukan.');
    end if;
  end if;

  if v_existing is null then
    select id into v_existing
    from public.bahan_baku
    where store_id = v_store and lower(name) = lower(v_name);
  else
    select id into v_conflict
    from public.bahan_baku
    where store_id = v_store
      and lower(name) = lower(v_name)
      and id <> v_existing;
    if v_conflict is not null then
      return public.app_error('CONFLICT', 'Nama bahan baku sudah dipakai.');
    end if;
  end if;

  begin
    if v_existing is not null then
      select harga_pokok_per_satuan into v_harga_lama
      from public.bahan_baku
      where id = v_existing
      for update;

      update public.bahan_baku
      set name = v_name,
          satuan = v_satuan,
          harga_pokok_per_satuan = v_harga,
          kategori = v_kategori,
          satuan_beli = v_satuan_beli,
          isi_kemasan = v_isi,
          supplier = v_supplier,
          aktif = v_aktif,
          stok_minimum = v_stok_min,
          updated_at = now()
      where id = v_existing;

      if v_harga <> coalesce(v_harga_lama, 0) then
        insert into public.bahan_baku_harga (
          store_id, bahan_baku_id, harga, sumber, created_by
        )
        values (
          v_store, v_existing, v_harga, 'manual',
          nullif(current_setting('app.user_id', true), '')::uuid
        );
      end if;
    else
      insert into public.bahan_baku (
        store_id, name, satuan, harga_pokok_per_satuan, stok_tersedia,
        kategori, satuan_beli, isi_kemasan, supplier, aktif, stok_minimum
      )
      values (
        v_store, v_name, v_satuan, v_harga, v_stok,
        v_kategori, v_satuan_beli, v_isi, v_supplier, v_aktif, v_stok_min
      )
      returning id into v_existing;

      if v_stok > 0 then
        insert into public.bahan_baku_stok_mutasi (
          store_id, bahan_baku_id, tanggal, delta, stok_setelah, sumber,
          alasan, ref_type, created_by
        )
        values (
          v_store, v_existing, public.business_date(), v_stok, v_stok, 'awal',
          'Stok awal bahan', 'bahan_baku',
          nullif(current_setting('app.user_id', true), '')::uuid
        );
      end if;

      if v_harga > 0 then
        insert into public.bahan_baku_harga (
          store_id, bahan_baku_id, harga, sumber, created_by
        )
        values (
          v_store, v_existing, v_harga, 'awal',
          nullif(current_setting('app.user_id', true), '')::uuid
        );
      end if;
    end if;
  exception when others then
    return public.app_error('SERVER', 'Bahan baku gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: create_pembelian_bahan (isi kemasan + riwayat + mutasi)
-- ---------------------------------------------------------------------------

create or replace function public.create_pembelian_bahan(
  p_input jsonb,
  p_client_request_id uuid default null
)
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
  v_sumber text;
  v_supplier text := '';
  v_items jsonb;
  v_item jsonb;
  v_pembelian_id uuid;
  v_nama_bahan text;
  v_qty numeric;
  v_satuan text;
  v_satuan_dasar text;
  v_isi numeric;
  v_qty_dasar numeric;
  v_harga_satuan integer;
  v_harga_dasar integer;
  v_subtotal integer;
  v_bahan_baku_id uuid;
  v_bahan public.bahan_baku%rowtype;
  v_total_qty numeric;
  v_total_nilai numeric;
  v_harga_baru integer;
  v_stok_baru numeric;
  v_valid_items integer;
  v_baru integer := 0;
  v_diperbarui integer := 0;
  v_dilewati integer := 0;
  v_warnings jsonb := '[]'::jsonb;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_tanggal := coalesce((p_input ->> 'tanggal')::date, public.business_date());
  v_catatan := trim(coalesce(p_input ->> 'catatan', ''));
  v_file_struk_url := trim(coalesce(p_input ->> 'fileStrukUrl', ''));
  v_supplier := trim(coalesce(p_input ->> 'supplier', ''));
  v_sumber := case
    when coalesce(p_input ->> 'sumber', '') = 'telegram' then 'telegram'
    when coalesce(p_input ->> 'sumber', '') = 'stok_awal' then 'stok_awal'
    else 'manual'
  end;
  v_items := coalesce(p_input -> 'items', '[]'::jsonb);

  if jsonb_array_length(v_items) = 0 then
    return public.app_error('VALIDATION', 'Minimal satu item pembelian wajib diisi.');
  end if;

  select count(*) into v_valid_items
  from jsonb_array_elements(v_items) as e
  where coalesce((e ->> 'qty')::numeric, 0) > 0
    and char_length(trim(coalesce(e ->> 'namaBahan', ''))) >= 1;

  if v_valid_items = 0 then
    return public.app_error('VALIDATION', 'Tidak ada item pembelian yang valid.');
  end if;

  begin
    insert into public.pembelian_bahan (
      store_id, tanggal, total_harga, catatan, file_struk_url, sumber, created_by
    )
    values (
      v_store, v_tanggal, 0, v_catatan, v_file_struk_url, v_sumber,
      nullif(current_setting('app.user_id', true), '')::uuid
    )
    returning id into v_pembelian_id;

    for v_item in select * from jsonb_array_elements(v_items) loop
      v_nama_bahan := trim(coalesce(v_item ->> 'namaBahan', ''));
      v_qty := coalesce((v_item ->> 'qty')::numeric, 0);
      v_satuan := trim(coalesce(nullif(v_item ->> 'satuan', ''), 'pcs'));
      v_harga_satuan := greatest(coalesce((v_item ->> 'hargaSatuan')::integer, 0), 0);

      if v_qty <= 0 or char_length(v_nama_bahan) < 1 then
        v_dilewati := v_dilewati + 1;
        continue;
      end if;

      v_satuan_dasar := public.normalize_satuan(
        coalesce(nullif(v_item ->> 'satuanDasar', ''), v_satuan)
      );
      v_isi := nullif((v_item ->> 'isiKemasan')::numeric, 0);
      if v_isi is null or v_isi <= 0 then
        v_isi := public.satuan_factor(v_satuan);
      end if;

      v_qty_dasar := v_qty * v_isi;
      v_harga_dasar := greatest(round(v_harga_satuan / v_isi), 0)::integer;
      v_subtotal := round((v_qty * v_harga_satuan)::numeric)::integer;
      v_total := v_total + v_subtotal;

      -- Kunci baris bahan baku bila sudah ada (mencegah race antar perangkat).
      select * into v_bahan
      from public.bahan_baku
      where store_id = v_store and lower(name) = lower(v_nama_bahan)
      for update;

      if not found then
        insert into public.bahan_baku (
          store_id, name, satuan, harga_pokok_per_satuan, stok_tersedia,
          satuan_beli, isi_kemasan, supplier, stok_minimum
        )
        values (
          v_store, v_nama_bahan, v_satuan_dasar, v_harga_dasar, v_qty_dasar,
          v_satuan, v_isi, v_supplier, 0
        )
        returning id, stok_tersedia into v_bahan_baku_id, v_stok_baru;
        v_baru := v_baru + 1;

        insert into public.bahan_baku_stok_mutasi (
          store_id, bahan_baku_id, tanggal, delta, stok_setelah, sumber,
          alasan, ref_type, ref_id, created_by
        )
        values (
          v_store, v_bahan_baku_id, v_tanggal, v_qty_dasar, v_stok_baru,
          'pembelian', 'Pembelian bahan', 'pembelian', v_pembelian_id,
          nullif(current_setting('app.user_id', true), '')::uuid
        );

        if v_harga_dasar > 0 then
          insert into public.bahan_baku_harga (
            store_id, bahan_baku_id, harga, sumber, ref_id, created_by
          )
          values (
            v_store, v_bahan_baku_id, v_harga_dasar, 'pembelian',
            v_pembelian_id, nullif(current_setting('app.user_id', true), '')::uuid
          );
        end if;
      else
        v_bahan_baku_id := v_bahan.id;

        if public.normalize_satuan(v_bahan.satuan) = v_satuan_dasar then
          v_total_qty := v_bahan.stok_tersedia + v_qty_dasar;
          v_total_nilai :=
            v_bahan.stok_tersedia * v_bahan.harga_pokok_per_satuan
            + v_qty_dasar * v_harga_dasar;
          v_harga_baru := case
            when v_total_qty > 0 then round(v_total_nilai / v_total_qty)::integer
            else v_harga_dasar
          end;

          update public.bahan_baku
          set stok_tersedia = v_total_qty,
              harga_pokok_per_satuan = v_harga_baru,
              satuan_beli = case when trim(satuan_beli) = '' then v_satuan else satuan_beli end,
              isi_kemasan = case
                when v_isi > 1 and isi_kemasan <= 1 then v_isi
                else isi_kemasan
              end,
              supplier = case when trim(supplier) = '' then v_supplier else supplier end,
              updated_at = now()
          where id = v_bahan_baku_id
          returning stok_tersedia into v_stok_baru;

          insert into public.bahan_baku_stok_mutasi (
            store_id, bahan_baku_id, tanggal, delta, stok_setelah, sumber,
            alasan, ref_type, ref_id, created_by
          )
          values (
            v_store, v_bahan_baku_id, v_tanggal, v_qty_dasar, v_stok_baru,
            'pembelian', 'Pembelian bahan', 'pembelian', v_pembelian_id,
            nullif(current_setting('app.user_id', true), '')::uuid
          );

          if v_harga_baru <> v_bahan.harga_pokok_per_satuan then
            insert into public.bahan_baku_harga (
              store_id, bahan_baku_id, harga, sumber, ref_id, created_by
            )
            values (
              v_store, v_bahan_baku_id, v_harga_baru, 'pembelian',
              v_pembelian_id, nullif(current_setting('app.user_id', true), '')::uuid
            );
          end if;

          v_diperbarui := v_diperbarui + 1;
        else
          -- Satuan berbeda (mis. master "butir" vs struk "tray"): jangan
          -- digabung otomatis agar stok dan harga tidak salah.
          v_bahan_baku_id := null;
          v_dilewati := v_dilewati + 1;
          v_warnings := v_warnings || jsonb_build_object(
            'nama', v_nama_bahan,
            'pesan', format(
              'Satuan "%s" berbeda dengan master "%s" (%s). Harga/stok tidak diperbarui; samakan satuan di menu Dapur.',
              v_satuan, v_bahan.satuan, v_satuan_dasar
            )
          );
        end if;
      end if;

      insert into public.pembelian_bahan_item (
        pembelian_id, bahan_baku_id, nama_bahan, qty, satuan,
        harga_satuan, subtotal, satuan_dasar, isi_kemasan, qty_dasar,
        harga_per_satuan_dasar
      )
      values (
        v_pembelian_id, v_bahan_baku_id, v_nama_bahan, v_qty, v_satuan,
        v_harga_satuan, v_subtotal, v_satuan_dasar, v_isi, v_qty_dasar,
        v_harga_dasar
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
    'totalHarga', v_total,
    'bahanBakuBaru', v_baru,
    'bahanBakuDiperbarui', v_diperbarui,
    'bahanBakuDilewati', v_dilewati,
    'warnings', v_warnings,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: save_produksi_harian (HPP Real + buku mutasi)
-- ---------------------------------------------------------------------------

create or replace function public.save_produksi_harian(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_produk_id text;
  v_tanggal date;
  v_jumlah_hasil integer;
  v_catatan text := '';
  v_existing uuid;
  v_old_hasil integer := 0;
  v_hpp jsonb;
  v_hpp_dasar integer := 0;
  v_rb integer := 0;
  v_hpp_real integer := 0;
  v_total_hpp integer := 0;
  v_resep record;
  v_potong numeric;
  v_terpakai numeric;
  v_stok_baru numeric;
  v_warnings jsonb := '[]'::jsonb;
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

  if not exists (
    select 1 from public.products
    where id = v_produk_id::uuid and store_id = v_store
  ) then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  v_hpp := public.hpp_produk_internal(v_store, v_produk_id::uuid);
  v_hpp_dasar := coalesce((v_hpp ->> 'hppDasarPerPcs')::integer, 0);
  v_rb := coalesce((v_hpp ->> 'rbCostPerPcs')::integer, 0);
  v_hpp_real := coalesce((v_hpp ->> 'hppRealPerPcs')::integer, 0);

  if v_hpp_real = 0 then
    v_warnings := v_warnings || jsonb_build_object(
      'nama', 'Resep',
      'pesan', 'Resep produk belum diisi atau semua harga bahan masih 0, sehingga HPP Real per pcs = 0.'
    );
  end if;

  v_total_hpp := v_hpp_real * v_jumlah_hasil;

  select id, jumlah_hasil into v_existing, v_old_hasil
  from public.produksi_harian
  where produk_id = v_produk_id::uuid and tanggal = v_tanggal;

  begin
    if v_existing is not null then
      -- Kembalikan pemakaian catatan sebelumnya sebelum menghitung ulang.
      for v_resep in
        select bahan_baku_id, qty_per_pcs
        from public.resep_produk
        where produk_id = v_produk_id::uuid and store_id = v_store
      loop
        v_potong := v_resep.qty_per_pcs * v_old_hasil;
        update public.bahan_baku
        set stok_tersedia = stok_tersedia + v_potong,
            updated_at = now()
        where id = v_resep.bahan_baku_id
        returning stok_tersedia into v_stok_baru;

        if v_potong <> 0 then
          insert into public.bahan_baku_stok_mutasi (
            store_id, bahan_baku_id, tanggal, delta, stok_setelah, sumber,
            alasan, ref_type, ref_id, created_by
          )
          values (
            v_store, v_resep.bahan_baku_id, v_tanggal, v_potong, v_stok_baru,
            'produksi', 'Koreksi produksi sebelumnya', 'produksi', v_existing,
            nullif(current_setting('app.user_id', true), '')::uuid
          );
        end if;
      end loop;

      update public.produksi_harian
      set jumlah_hasil = v_jumlah_hasil,
          catatan = v_catatan,
          hpp_per_pcs = v_hpp_real,
          total_hpp = v_total_hpp,
          hpp_dasar_per_pcs = v_hpp_dasar,
          rb_cost_per_pcs = v_rb,
          hpp_real_per_pcs = v_hpp_real,
          updated_at = now()
      where id = v_existing;
    else
      insert into public.produksi_harian (
        store_id, produk_id, tanggal, jumlah_hasil, catatan,
        hpp_per_pcs, total_hpp, hpp_dasar_per_pcs, rb_cost_per_pcs,
        hpp_real_per_pcs, created_by
      )
      values (
        v_store, v_produk_id::uuid, v_tanggal, v_jumlah_hasil, v_catatan,
        v_hpp_real, v_total_hpp, v_hpp_dasar, v_rb, v_hpp_real,
        nullif(current_setting('app.user_id', true), '')::uuid
      )
      returning id into v_existing;
    end if;

    -- Potong stok sesuai resep. Baris bahan dikunci agar aman antar perangkat.
    for v_resep in
      select b.id, b.name, b.satuan, b.stok_tersedia, r.qty_per_pcs
      from public.resep_produk r
      join public.bahan_baku b on b.id = r.bahan_baku_id
      where r.produk_id = v_produk_id::uuid and r.store_id = v_store
      for update of b
    loop
      v_potong := v_resep.qty_per_pcs * v_jumlah_hasil;
      v_terpakai := least(v_potong, v_resep.stok_tersedia);

      if v_resep.stok_tersedia < v_potong then
        v_warnings := v_warnings || jsonb_build_object(
          'nama', v_resep.name,
          'pesan', format(
            'Stok kurang: butuh %s %s, tersedia %s %s (stok dihentikan di 0).',
            round(v_potong, 3), v_resep.satuan,
            round(v_resep.stok_tersedia, 3), v_resep.satuan
          )
        );
      end if;

      update public.bahan_baku
      set stok_tersedia = greatest(0, stok_tersedia - v_potong),
          updated_at = now()
      where id = v_resep.id
      returning stok_tersedia into v_stok_baru;

      if v_terpakai <> 0 then
        insert into public.bahan_baku_stok_mutasi (
          store_id, bahan_baku_id, tanggal, delta, stok_setelah, sumber,
          alasan, ref_type, ref_id, created_by
        )
        values (
          v_store, v_resep.id, v_tanggal, -v_terpakai, v_stok_baru,
          'produksi', 'Pemakaian produksi', 'produksi', v_existing,
          nullif(current_setting('app.user_id', true), '')::uuid
        );
      end if;
    end loop;
  exception when others then
    return public.app_error('SERVER', 'Produksi harian gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'hppPerPcs', v_hpp_real,
    'hppDasarPerPcs', v_hpp_dasar,
    'rbCostPerPcs', v_rb,
    'hppRealPerPcs', v_hpp_real,
    'totalHpp', v_total_hpp,
    'warnings', v_warnings,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: hitung_hpp_produk (bentuk baru, tetap kompatibel)
-- ---------------------------------------------------------------------------

create or replace function public.hitung_hpp_produk(p_produk_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_hpp jsonb;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_hpp := public.hpp_produk_internal(v_store, p_produk_id);
  if v_hpp is null then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  return jsonb_build_object('ok', true) || v_hpp;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: hitung_hpp_harian (tambah rincian HPP Real)
-- ---------------------------------------------------------------------------

create or replace function public.hitung_hpp_harian(p_tanggal date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_tanggal date;
  v_total integer := 0;
  v_items jsonb := '[]'::jsonb;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_tanggal := coalesce(p_tanggal, public.business_date());

  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', ph.id,
        'produkId', ph.produk_id,
        'namaProduk', p.name,
        'jumlahHasil', ph.jumlah_hasil,
        'hppPerPcs', ph.hpp_per_pcs,
        'hppDasarPerPcs', ph.hpp_dasar_per_pcs,
        'rbCostPerPcs', ph.rb_cost_per_pcs,
        'hppRealPerPcs', ph.hpp_real_per_pcs,
        'totalHpp', ph.total_hpp
      )
      order by p.name
    ), '[]'::jsonb),
    coalesce(sum(ph.total_hpp), 0)::integer
  into v_items, v_total
  from public.produksi_harian ph
  join public.products p on p.id = ph.produk_id
  where ph.store_id = v_store and ph.tanggal = v_tanggal;

  return jsonb_build_object(
    'ok', true,
    'tanggal', v_tanggal,
    'totalHpp', v_total,
    'items', v_items
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: reset_demo_data (ikut membersihkan tabel baru)
-- ---------------------------------------------------------------------------

create or replace function public.reset_demo_data(p_store_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
begin
  v_store := coalesce(p_store_id, public.current_store_id());

  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if not exists (select 1 from public.stores where id = v_store) then
    return public.app_error('NOT_FOUND', 'Toko tidak ditemukan.');
  end if;

  begin
    delete from public.produk_harga_riwayat where store_id = v_store;
    delete from public.produk_biaya where store_id = v_store;
    delete from public.bahan_baku_stok_mutasi where store_id = v_store;
    delete from public.bahan_baku_harga where store_id = v_store;
    delete from public.pengaturan_toko where store_id = v_store;
    delete from public.sales where store_id = v_store;
    delete from public.orders where store_id = v_store;
    delete from public.expenses where store_id = v_store;
    delete from public.code_counters where store_id = v_store;
    delete from public.pembelian_bahan where store_id = v_store;
    delete from public.produksi_harian where store_id = v_store;
    delete from public.resep_produk where store_id = v_store;
    delete from public.bahan_baku where store_id = v_store;

    update public.stock_balances sb
    set quantity = coalesce((
      select sum(m.delta)::integer
      from public.stock_movements m
      where m.store_id = v_store
        and m.product_id = sb.product_id
        and m.source = 'opening'
    ), 0)
    where sb.store_id = v_store;

    delete from public.stock_movements
    where store_id = v_store and source <> 'opening';
  exception when others then
    return public.app_error('SERVER', 'Reset data gagal. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;
