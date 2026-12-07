-- ===========================================================================
-- Migrasi: Kanal penjualan & promo (Fase B)
--
-- Setiap kanal (mis. GoFood, outlet, WhatsApp) punya fee persen + fee tetap.
-- Harga per produk per kanal disimpan sebagai baris produk_harga_kanal
-- (diskon %, margin override opsional, harga daftar override opsional).
-- Harga rekomendasi kanal selalu dihitung live dari HPP Real:
--   harga_transaksi = (hpp_real + fee_tetap) / (1 - fee%/100 - margin%/100)
--   harga_daftar    = harga_transaksi / (1 - diskon%/100)
-- Fee dihitung dari harga setelah diskon (harga bayar). Harga kanal bersifat
-- referensi: POS tetap memakai products.price.
-- ===========================================================================

create table public.kanal_penjualan (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  nama text not null check (char_length(btrim(nama)) >= 2),
  fee_persen numeric(6,2) not null default 0
    check (fee_persen >= 0 and fee_persen <= 90),
  fee_tetap integer not null default 0 check (fee_tetap >= 0),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index kanal_penjualan_store_nama_idx
  on public.kanal_penjualan (store_id, lower(nama));

create trigger kanal_penjualan_set_updated_at
  before update on public.kanal_penjualan
  for each row execute function public.set_updated_at();

create table public.produk_harga_kanal (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  produk_id uuid not null references public.products(id) on delete cascade,
  kanal_id uuid not null references public.kanal_penjualan(id) on delete cascade,
  harga_daftar_override integer
    check (harga_daftar_override is null or harga_daftar_override > 0),
  diskon_persen numeric(6,2) not null default 0
    check (diskon_persen >= 0 and diskon_persen <= 95),
  margin_persen numeric(6,2)
    check (margin_persen is null or (margin_persen >= 0 and margin_persen <= 95)),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint produk_harga_kanal_unique unique (store_id, produk_id, kanal_id)
);

create index produk_harga_kanal_store_idx
  on public.produk_harga_kanal (store_id, kanal_id);

create trigger produk_harga_kanal_set_updated_at
  before update on public.produk_harga_kanal
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helper: hitung harga satu produk di satu kanal (live dari HPP Real)
-- ---------------------------------------------------------------------------

create or replace function public.harga_kanal_internal(
  p_store uuid,
  p_produk uuid,
  p_kanal uuid,
  p_harga_override integer,
  p_diskon numeric,
  p_margin numeric
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_hpp jsonb;
  v_hpp_real integer;
  v_fee_persen numeric;
  v_fee_tetap integer;
  v_target_margin numeric := 30;
  v_margin numeric;
  v_diskon numeric;
  v_pembulatan integer := 500;
  v_valid boolean := false;
  v_transaksi integer := 0;
  v_daftar_rek integer := 0;
  v_daftar integer := 0;
  v_bayar integer := 0;
  v_fee integer := 0;
  v_diterima integer := 0;
  v_margin_rp integer := 0;
  v_margin_persen numeric;
begin
  select fee_persen, fee_tetap
    into v_fee_persen, v_fee_tetap
  from public.kanal_penjualan
  where id = p_kanal and store_id = p_store;

  if not found then
    return null;
  end if;

  v_hpp := public.hpp_produk_internal(p_store, p_produk);
  if v_hpp is null then
    return null;
  end if;

  v_hpp_real := coalesce((v_hpp ->> 'hppRealPerPcs')::integer, 0);

  select target_margin_persen, pembulatan
    into v_target_margin, v_pembulatan
  from public.pengaturan_toko
  where store_id = p_store;

  if not found then
    v_target_margin := 30;
    v_pembulatan := 500;
  end if;

  v_pembulatan := greatest(coalesce(v_pembulatan, 500), 1);
  v_margin := least(greatest(coalesce(p_margin, v_target_margin, 30), 0), 95);
  v_diskon := least(greatest(coalesce(p_diskon, 0), 0), 95);

  v_valid := v_hpp_real > 0 and (v_fee_persen + v_margin) < 99;

  if v_valid then
    v_transaksi := greatest(
      ceil(
        ((v_hpp_real + v_fee_tetap) / (1 - (v_fee_persen + v_margin) / 100.0))
        / v_pembulatan
      ) * v_pembulatan,
      v_hpp_real
    )::integer;

    v_daftar_rek := ceil(
      (v_transaksi / (1 - v_diskon / 100.0)) / v_pembulatan
    )::integer * v_pembulatan;
  end if;

  v_daftar := coalesce(p_harga_override, v_daftar_rek);
  v_bayar := round(v_daftar * (1 - v_diskon / 100.0))::integer;
  v_fee := case
    when v_daftar > 0 then
      greatest(round(v_bayar * v_fee_persen / 100.0), 0)::integer + v_fee_tetap
    else 0
  end;
  v_diterima := v_bayar - v_fee;
  v_margin_rp := v_diterima - v_hpp_real;
  v_margin_persen := case
    when v_bayar > 0 then round(v_margin_rp * 100.0 / v_bayar, 2)
    else null
  end;

  return jsonb_build_object(
    'produkId', p_produk,
    'kanalId', p_kanal,
    'hppRealPerPcs', v_hpp_real,
    'feePersen', v_fee_persen,
    'feeTetap', v_fee_tetap,
    'marginTargetPersen', v_margin,
    'diskonPersen', v_diskon,
    'hargaTransaksiRekomendasi', v_transaksi,
    'hargaDaftarRekomendasi', v_daftar_rek,
    'hargaDaftar', v_daftar,
    'hargaBayar', v_bayar,
    'feeNominal', v_fee,
    'diterima', v_diterima,
    'marginRp', v_margin_rp,
    'marginPersen', v_margin_persen,
    'valid', v_valid
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Helper: dashboard harga kanal untuk semua baris produk x kanal
-- ---------------------------------------------------------------------------

create or replace function public.harga_kanal_dashboard_internal(p_store uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      (
        public.harga_kanal_internal(
          p_store, r.produk_id, r.kanal_id,
          r.harga_daftar_override, r.diskon_persen, r.margin_persen
        )
        || jsonb_build_object(
          'id', r.id,
          'nama', p.name,
          'tipe', p.type,
          'aktifProduk', p.active,
          'namaKanal', k.nama,
          'aktifKanal', k.aktif,
          'hargaDaftarOverride', r.harga_daftar_override,
          'marginPersenOverride', r.margin_persen,
          'aktif', r.aktif
        )
      )
      order by k.nama, p.name
    ),
    '[]'::jsonb
  )
  from public.produk_harga_kanal r
  join public.products p
    on p.id = r.produk_id and p.store_id = p_store
  join public.kanal_penjualan k
    on k.id = r.kanal_id and k.store_id = p_store
  where r.store_id = p_store;
$$;

-- ---------------------------------------------------------------------------
-- Snapshot toko: tambah kanal penjualan, harga kanal, dan dashboard kanal
-- (fungsi disisipkan dari migrasi 20261208 dengan kunci baru di akhir)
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
    ), '[]'::jsonb),
    'kanalPenjualan', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', k.id,
          'nama', k.nama,
          'feePersen', k.fee_persen,
          'feeTetap', k.fee_tetap,
          'aktif', k.aktif,
          'createdAt', k.created_at
        )
        order by k.nama
      )
      from public.kanal_penjualan k
      where k.store_id = p_store
    ), '[]'::jsonb),
    'produkHargaKanal', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', phk.id,
          'produkId', phk.produk_id,
          'kanalId', phk.kanal_id,
          'hargaDaftarOverride', phk.harga_daftar_override,
          'diskonPersen', phk.diskon_persen,
          'marginPersen', phk.margin_persen,
          'aktif', phk.aktif
        )
        order by phk.created_at
      )
      from public.produk_harga_kanal phk
      where phk.store_id = p_store
    ), '[]'::jsonb),
    'hargaKanalDashboard', public.harga_kanal_dashboard_internal(p_store)
  );
$$;

-- ---------------------------------------------------------------------------
-- RPC: kanal penjualan
-- ---------------------------------------------------------------------------

create or replace function public.upsert_kanal_penjualan(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_id text;
  v_nama text;
  v_fee_persen numeric;
  v_fee_tetap integer;
  v_aktif boolean;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_id := coalesce(p_input ->> 'id', '');
  v_nama := trim(coalesce(p_input ->> 'nama', ''));
  v_fee_persen := coalesce((p_input ->> 'feePersen')::numeric, 0);
  v_fee_tetap := coalesce((p_input ->> 'feeTetap')::integer, 0);
  v_aktif := coalesce((p_input ->> 'aktif')::boolean, true);

  if char_length(v_nama) < 2 then
    return public.app_error('VALIDATION', 'Nama kanal minimal 2 karakter.');
  end if;
  if v_fee_persen < 0 or v_fee_persen > 90 then
    return public.app_error('VALIDATION', 'Fee kanal harus antara 0 dan 90 persen.');
  end if;
  if v_fee_tetap < 0 then
    return public.app_error('VALIDATION', 'Fee tetap tidak boleh negatif.');
  end if;

  begin
    if char_length(v_id) > 0 then
      update public.kanal_penjualan
      set nama = v_nama,
          fee_persen = v_fee_persen,
          fee_tetap = v_fee_tetap,
          aktif = v_aktif,
          updated_at = now()
      where id = v_id::uuid and store_id = v_store;

      if not found then
        return public.app_error('NOT_FOUND', 'Kanal tidak ditemukan.');
      end if;
    else
      insert into public.kanal_penjualan (
        store_id, nama, fee_persen, fee_tetap, aktif
      )
      values (v_store, v_nama, v_fee_persen, v_fee_tetap, v_aktif);
    end if;
  exception when unique_violation then
    return public.app_error('VALIDATION', 'Nama kanal sudah dipakai di toko ini.');
  when others then
    return public.app_error('SERVER', 'Kanal gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

create or replace function public.delete_kanal_penjualan(p_id uuid)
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

  if exists (
    select 1 from public.produk_harga_kanal
    where kanal_id = p_id and store_id = v_store
  ) then
    return public.app_error(
      'VALIDATION',
      'Kanal masih dipakai harga produk. Hapus baris produknya dulu.'
    );
  end if;

  delete from public.kanal_penjualan
  where id = p_id and store_id = v_store;

  if not found then
    return public.app_error('NOT_FOUND', 'Kanal tidak ditemukan.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: harga produk per kanal
-- ---------------------------------------------------------------------------

create or replace function public.save_produk_harga_kanal(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_produk_id text;
  v_kanal_id text;
  v_override integer;
  v_diskon numeric;
  v_margin numeric;
  v_aktif boolean;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_produk_id := coalesce(p_input ->> 'produkId', '');
  v_kanal_id := coalesce(p_input ->> 'kanalId', '');
  v_override := nullif(p_input ->> 'hargaDaftarOverride', '')::integer;
  v_diskon := coalesce((p_input ->> 'diskonPersen')::numeric, 0);
  v_margin := nullif(p_input ->> 'marginPersen', '')::numeric;
  v_aktif := coalesce((p_input ->> 'aktif')::boolean, true);

  if char_length(v_produk_id) = 0 or char_length(v_kanal_id) = 0 then
    return public.app_error('VALIDATION', 'Produk dan kanal wajib dipilih.');
  end if;
  if v_diskon < 0 or v_diskon > 95 then
    return public.app_error('VALIDATION', 'Diskon harus antara 0 dan 95 persen.');
  end if;
  if v_margin is not null and (v_margin < 0 or v_margin > 95) then
    return public.app_error('VALIDATION', 'Margin harus antara 0 dan 95 persen.');
  end if;
  if v_override is not null and v_override <= 0 then
    return public.app_error('VALIDATION', 'Harga daftar manual harus lebih dari nol.');
  end if;

  if not exists (
    select 1 from public.products
    where id = v_produk_id::uuid and store_id = v_store
  ) then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  if not exists (
    select 1 from public.kanal_penjualan
    where id = v_kanal_id::uuid and store_id = v_store
  ) then
    return public.app_error('NOT_FOUND', 'Kanal tidak ditemukan.');
  end if;

  begin
    insert into public.produk_harga_kanal (
      store_id, produk_id, kanal_id,
      harga_daftar_override, diskon_persen, margin_persen, aktif,
      updated_at
    )
    values (
      v_store, v_produk_id::uuid, v_kanal_id::uuid,
      v_override, v_diskon, v_margin, v_aktif,
      now()
    )
    on conflict (store_id, produk_id, kanal_id) do update
    set harga_daftar_override = excluded.harga_daftar_override,
        diskon_persen = excluded.diskon_persen,
        margin_persen = excluded.margin_persen,
        aktif = excluded.aktif,
        updated_at = now();
  exception when others then
    return public.app_error('SERVER', 'Harga kanal gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

create or replace function public.delete_produk_harga_kanal(p_id uuid)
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

  delete from public.produk_harga_kanal
  where id = p_id and store_id = v_store;

  if not found then
    return public.app_error('NOT_FOUND', 'Harga kanal tidak ditemukan.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;
