-- ===========================================================================
-- Migrasi: Resep batch/yield & sub-resep (Fase C3)
--
-- - products.resep_mode: 'pcs' (lama) | 'batch'; batch_yield = pcs per batch.
--   Mode dipilih per produk. Qty pada baris resep selalu "qty basis":
--   per pcs pada mode pcs, per batch pada mode batch.
-- - resep_produk.tipe: 'bahan' (bahan_baku_id) | 'produk' (produk_komponen_id,
--   sub-resep). Komponen harus produk satuan aktif; siklus ditolak di RPC.
-- - HPP per pcs komponen memakai HPP Real komponen dibagi yield.
-- - Produksi memotong bahan sesuai qty basis x hasil / yield, dan memotong
--   stok produk komponen (stock_balances) bila ada sub-resep.
-- ===========================================================================

alter table public.products
  add column resep_mode text not null default 'pcs'
    check (resep_mode in ('pcs', 'batch')),
  add column batch_yield numeric(12,3)
    check (batch_yield is null or batch_yield > 0);

alter table public.resep_produk rename column qty_per_pcs to qty;

alter table public.resep_produk
  add column tipe text not null default 'bahan'
    check (tipe in ('bahan', 'produk')),
  add column produk_komponen_id uuid
    references public.products(id) on delete cascade;

alter table public.resep_produk
  alter column bahan_baku_id drop not null;

alter table public.resep_produk
  add constraint resep_produk_sumber_check check (
    (tipe = 'bahan' and bahan_baku_id is not null and produk_komponen_id is null)
    or (tipe = 'produk' and produk_komponen_id is not null and bahan_baku_id is null)
  );

drop index if exists public.resep_produk_produk_bahan_key;

create unique index resep_produk_bahan_key
  on public.resep_produk (produk_id, bahan_baku_id) where tipe = 'bahan';

create unique index resep_produk_produk_key
  on public.resep_produk (produk_id, produk_komponen_id) where tipe = 'produk';

-- ---------------------------------------------------------------------------
-- HPP produk: dukung mode batch & baris komponen produk
-- (fungsi disisipkan dari migrasi 20261208)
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
  v_yield numeric := 1;
  v_rincian_bahan jsonb;
  v_bahan_bahan numeric := 0;
  v_rincian_komp jsonb;
  v_bahan_komp numeric := 0;
begin
  select * into v_produk
  from public.products
  where id = p_produk_id and store_id = p_store;

  if not found then
    return null;
  end if;

  v_yield := case
    when v_produk.resep_mode = 'batch' then greatest(coalesce(v_produk.batch_yield, 1), 0.001)
    else 1
  end;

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
          'qtyPerPcs', r.qty / v_yield,
          'hargaPokokPerSatuan', b.harga_pokok_per_satuan,
          'subtotal', round(r.qty / v_yield * b.harga_pokok_per_satuan)::integer
        )
        order by b.name
      ), '[]'::jsonb),
      coalesce(sum(r.qty / v_yield * b.harga_pokok_per_satuan), 0)
    into v_rincian_bahan, v_bahan_bahan
    from public.resep_produk r
    join public.bahan_baku b on b.id = r.bahan_baku_id
    where r.produk_id = p_produk_id
      and r.store_id = p_store
      and r.tipe = 'bahan'
      and b.aktif;

    select
      coalesce(jsonb_agg(
        jsonb_build_object(
          'produkId', cp.id,
          'nama', cp.name,
          'satuan', cp.unit,
          'qtyPerPcs', r.qty / v_yield,
          'hargaPokokPerSatuan', round(comp.hpp)::integer,
          'subtotal', round(r.qty / v_yield * comp.hpp)::integer
        )
        order by cp.name
      ), '[]'::jsonb),
      coalesce(sum(r.qty / v_yield * comp.hpp), 0)
    into v_rincian_komp, v_bahan_komp
    from public.resep_produk r
    join public.products cp on cp.id = r.produk_komponen_id
    cross join lateral (
      select coalesce(
        (public.hpp_produk_internal(p_store, r.produk_komponen_id) ->> 'hppRealPerPcs')::numeric,
        0
      ) as hpp
    ) comp
    where r.produk_id = p_produk_id
      and r.store_id = p_store
      and r.tipe = 'produk'
      and cp.active;

    v_rincian := coalesce(v_rincian_bahan, '[]'::jsonb) || coalesce(v_rincian_komp, '[]'::jsonb);
    v_bahan := coalesce(v_bahan_bahan, 0) + coalesce(v_bahan_komp, 0);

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
    'resepMode', v_produk.resep_mode,
    'batchYield', v_produk.batch_yield,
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
-- Snapshot toko: tambah resepMode/batchYield produk dan baris resep baru
-- (fungsi disisipkan dari migrasi 20261212)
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
          'resepMode', p.resep_mode,
          'batchYield', p.batch_yield,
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
          'tipe', r.tipe,
          'bahanBakuId', r.bahan_baku_id,
          'produkKomponenId', r.produk_komponen_id,
          'qty', r.qty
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
    'hargaKanalDashboard', public.harga_kanal_dashboard_internal(p_store),
    'peranSaya', public.current_member_role(),
    'anggotaToko', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'userId', m.user_id,
          'email', u.email,
          'nama', u.name,
          'role', m.role,
          'createdAt', m.created_at
        )
        order by
          case when m.role = 'owner' then 0 when m.role = 'admin' then 1 else 2 end,
          u.name
      )
      from public.store_members m
      join public.users u on u.id = m.user_id
      where m.store_id = p_store
    ), '[]'::jsonb),
    'auditLog', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'userId', a.user_id,
          'aksi', a.aksi,
          'entitas', a.entitas,
          'entitasId', a.entitas_id,
          'detail', a.detail,
          'sumber', a.sumber,
          'createdAt', a.created_at
        )
        order by a.created_at desc
      )
      from (
        select *
        from public.audit_log
        where store_id = p_store
        order by created_at desc
        limit 100
      ) a
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- Produksi harian: potong sesuai yield dan stok komponen sub-resep
-- (fungsi disisipkan dari migrasi 20261208)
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
  v_mode text;
  v_yield numeric := 1;
  v_need_int integer;
  v_terpakai_int integer;
  v_stok_komp integer;
  v_stok_final integer;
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

  select resep_mode, coalesce(batch_yield, 1)
  into v_mode, v_yield
  from public.products
  where id = v_produk_id::uuid and store_id = v_store;

  if v_mode is distinct from 'batch' then
    v_yield := 1;
  end if;
  v_yield := greatest(v_yield, 0.001);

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
        select bahan_baku_id, qty
        from public.resep_produk
        where produk_id = v_produk_id::uuid and store_id = v_store and tipe = 'bahan'
      loop
        v_potong := v_resep.qty * v_old_hasil / v_yield;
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

      -- Kembalikan stok komponen sub-resep dari catatan sebelumnya.
      for v_resep in
        select r.produk_komponen_id, r.qty, cp.name, cp.unit
        from public.resep_produk r
        join public.products cp on cp.id = r.produk_komponen_id
        where r.produk_id = v_produk_id::uuid and r.store_id = v_store and r.tipe = 'produk'
      loop
        v_need_int := round(v_resep.qty * v_old_hasil / v_yield)::integer;

        if v_need_int <= 0 then
          continue;
        end if;

        insert into public.stock_balances (store_id, product_id, quantity)
        values (v_store, v_resep.produk_komponen_id, 0)
        on conflict (product_id) do nothing;

        update public.stock_balances
        set quantity = quantity + v_need_int, updated_at = now()
        where product_id = v_resep.produk_komponen_id and store_id = v_store
        returning quantity into v_stok_final;

        insert into public.stock_movements (
          store_id, product_id, product_name, unit, delta, reason,
          source, ref_type, ref_id, ref_code, business_date, created_by
        )
        values (
          v_store, v_resep.produk_komponen_id, v_resep.name, v_resep.unit,
          v_need_int, 'Koreksi produksi sebelumnya', 'manual',
          'manual', v_existing, null, v_tanggal,
          nullif(current_setting('app.user_id', true), '')::uuid
        );
      end loop;

      update public.produksi_harian
      set jumlah_hasil = v_jumlah_hasil,
          catatan = v_catatan,
          hpp_per_pcs = v_hpp_real,
          total_hpp = v_total_hpp,
          hpp_dasar_per_pcs = v_hpp_dasar,
          rb_cost_per_pcs = v_rb,
          hpp_real_per_pcs = v_hpp_real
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
      select b.id, b.name, b.satuan, b.stok_tersedia, r.qty
      from public.resep_produk r
      join public.bahan_baku b on b.id = r.bahan_baku_id
      where r.produk_id = v_produk_id::uuid and r.store_id = v_store and r.tipe = 'bahan'
      for update of b
    loop
      v_potong := v_resep.qty * v_jumlah_hasil / v_yield;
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

    -- Potong stok komponen sub-resep (dibulatkan ke pcs utuh).
    for v_resep in
      select r.produk_komponen_id, r.qty, cp.name, cp.unit
      from public.resep_produk r
      join public.products cp on cp.id = r.produk_komponen_id
      where r.produk_id = v_produk_id::uuid and r.store_id = v_store and r.tipe = 'produk'
    loop
      v_need_int := round(v_resep.qty * v_jumlah_hasil / v_yield)::integer;

      if v_need_int <= 0 then
        continue;
      end if;

      insert into public.stock_balances (store_id, product_id, quantity)
      values (v_store, v_resep.produk_komponen_id, 0)
      on conflict (product_id) do nothing;

      select quantity into v_stok_komp
      from public.stock_balances
      where product_id = v_resep.produk_komponen_id and store_id = v_store
      for update;

      v_terpakai_int := least(v_need_int, coalesce(v_stok_komp, 0));

      if coalesce(v_stok_komp, 0) < v_need_int then
        v_warnings := v_warnings || jsonb_build_object(
          'nama', v_resep.name,
          'pesan', format(
            'Stok komponen kurang: butuh %s pcs, tersedia %s pcs (stok dihentikan di 0).',
            v_need_int,
            coalesce(v_stok_komp, 0)
          )
        );
      end if;

      update public.stock_balances
      set quantity = greatest(0, quantity - v_need_int), updated_at = now()
      where product_id = v_resep.produk_komponen_id and store_id = v_store
      returning quantity into v_stok_final;

      if v_terpakai_int > 0 then
        insert into public.stock_movements (
          store_id, product_id, product_name, unit, delta, reason,
          source, ref_type, ref_id, ref_code, business_date, created_by
        )
        values (
          v_store, v_resep.produk_komponen_id, v_resep.name, v_resep.unit,
          -v_terpakai_int, 'Pemakaian produksi', 'manual',
          'manual', v_existing, null, v_tanggal,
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
-- RPC: save_resep_produk (bahan atau produk komponen, anti-siklus)
-- ---------------------------------------------------------------------------

create or replace function public.save_resep_produk(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_produk_id text;
  v_tipe text;
  v_bahan_baku_id text;
  v_komponen_id text;
  v_qty numeric;
  v_target_type text;
  v_existing uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_produk_id := coalesce(p_input ->> 'produkId', '');
  v_tipe := lower(trim(coalesce(nullif(p_input ->> 'tipe', ''), 'bahan')));
  v_bahan_baku_id := coalesce(p_input ->> 'bahanBakuId', '');
  v_komponen_id := coalesce(p_input ->> 'produkKomponenId', '');
  v_qty := coalesce(
    (p_input ->> 'qty')::numeric,
    (p_input ->> 'qtyPerPcs')::numeric,
    0
  );

  if char_length(v_produk_id) = 0 then
    return public.app_error('VALIDATION', 'Produk wajib dipilih.');
  end if;
  if v_tipe not in ('bahan', 'produk') then
    return public.app_error('VALIDATION', 'Tipe baris resep tidak dikenal.');
  end if;
  if v_qty <= 0 then
    return public.app_error('VALIDATION', 'Qty harus lebih dari nol.');
  end if;

  select type into v_target_type
  from public.products
  where id = v_produk_id::uuid and store_id = v_store;

  if not found then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;
  if v_target_type <> 'single' then
    return public.app_error('VALIDATION', 'Resep hanya untuk produk satuan.');
  end if;

  if v_tipe = 'bahan' then
    if char_length(v_bahan_baku_id) = 0 then
      return public.app_error('VALIDATION', 'Bahan baku wajib dipilih.');
    end if;

    if not exists (
      select 1 from public.bahan_baku
      where id = v_bahan_baku_id::uuid and store_id = v_store and aktif
    ) then
      return public.app_error('NOT_FOUND', 'Bahan baku tidak ditemukan atau tidak aktif.');
    end if;

    select id into v_existing
    from public.resep_produk
    where produk_id = v_produk_id::uuid
      and bahan_baku_id = v_bahan_baku_id::uuid
      and tipe = 'bahan';

    if v_existing is not null then
      update public.resep_produk set qty = v_qty where id = v_existing;
    else
      insert into public.resep_produk (store_id, produk_id, tipe, bahan_baku_id, qty)
      values (v_store, v_produk_id::uuid, 'bahan', v_bahan_baku_id::uuid, v_qty);
    end if;
  else
    if char_length(v_komponen_id) = 0 then
      return public.app_error('VALIDATION', 'Produk komponen wajib dipilih.');
    end if;
    if v_komponen_id = v_produk_id then
      return public.app_error('VALIDATION', 'Produk tidak bisa memakai dirinya sendiri sebagai komponen.');
    end if;

    if not exists (
      select 1 from public.products
      where id = v_komponen_id::uuid and store_id = v_store
        and type = 'single' and active
    ) then
      return public.app_error('VALIDATION', 'Produk komponen harus produk satuan yang aktif.');
    end if;

    if exists (
      with recursive tree(id) as (
        select produk_komponen_id
        from public.resep_produk
        where produk_id = v_komponen_id::uuid
          and store_id = v_store and tipe = 'produk'
        union all
        select r.produk_komponen_id
        from public.resep_produk r
        join tree t on r.produk_id = t.id
        where r.store_id = v_store and r.tipe = 'produk'
      )
      select 1 from tree where id = v_produk_id::uuid
    ) then
      return public.app_error('VALIDATION', 'Siklus resep tidak diperbolehkan.');
    end if;

    select id into v_existing
    from public.resep_produk
    where produk_id = v_produk_id::uuid
      and produk_komponen_id = v_komponen_id::uuid
      and tipe = 'produk';

    if v_existing is not null then
      update public.resep_produk set qty = v_qty where id = v_existing;
    else
      insert into public.resep_produk (store_id, produk_id, tipe, produk_komponen_id, qty)
      values (v_store, v_produk_id::uuid, 'produk', v_komponen_id::uuid, v_qty);
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: mode resep produk (pcs | batch + hasil per batch)
-- ---------------------------------------------------------------------------

create or replace function public.save_mode_resep_produk(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_produk_id text;
  v_mode text;
  v_yield numeric;
  v_type text;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_produk_id := coalesce(p_input ->> 'produkId', '');
  v_mode := lower(trim(coalesce(nullif(p_input ->> 'mode', ''), 'pcs')));
  v_yield := nullif(p_input ->> 'batchYield', '')::numeric;

  if char_length(v_produk_id) = 0 then
    return public.app_error('VALIDATION', 'Produk wajib dipilih.');
  end if;
  if v_mode not in ('pcs', 'batch') then
    return public.app_error('VALIDATION', 'Mode resep harus pcs atau batch.');
  end if;
  if v_mode = 'batch' and (v_yield is null or v_yield <= 0) then
    return public.app_error('VALIDATION', 'Hasil per batch harus lebih dari nol.');
  end if;

  select type into v_type
  from public.products
  where id = v_produk_id::uuid and store_id = v_store;

  if not found then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;
  if v_type <> 'single' then
    return public.app_error('VALIDATION', 'Mode resep hanya untuk produk satuan.');
  end if;

  update public.products
  set resep_mode = v_mode,
      batch_yield = case when v_mode = 'batch' then v_yield else null end,
      updated_at = now()
  where id = v_produk_id::uuid and store_id = v_store;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;
