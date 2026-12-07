-- ===========================================================================
-- Migrasi: Audit log & peran anggota (Fase C1)
--
-- 1) audit_log: trigger pada tabel penting mencatat siapa (app.user_id),
--    dari mana (app.audit_sumber: web/telegram), dan apa yang berubah.
--    UPDATE hanya mencatat kolom yang benar-benar berubah (selain updated_at).
-- 2) Peran: store_members.role = owner | admin | kasir.
--    - owner: semua tindakan.
--    - admin: operasional toko & dapur; tidak boleh reset demo.
--    - kasir: hanya penjualan/pesanan/biaya; trigger role_guard menolak
--      tulisan ke tabel dapur, harga, produk, kategori, dan kanal.
--    Penjaga ditegakkan di database sehingga tidak bisa dilewati klien.
-- ===========================================================================

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid,
  aksi text not null,
  entitas text not null,
  entitas_id uuid,
  detail jsonb not null default '{}'::jsonb,
  sumber text not null default 'web',
  created_at timestamptz not null default now()
);

create index audit_log_store_created_idx
  on public.audit_log (store_id, created_at desc);

create index audit_log_store_entitas_idx
  on public.audit_log (store_id, entitas, entitas_id);

alter table public.store_members drop constraint if exists store_members_role_check;
alter table public.store_members
  add constraint store_members_role_check
  check (role in ('owner', 'admin', 'kasir'));

-- ---------------------------------------------------------------------------
-- Peran anggota yang sedang berjalan
-- ---------------------------------------------------------------------------

create or replace function public.current_member_role()
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(
    (
      select m.role
      from public.store_members m
      where m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
        and m.store_id = public.current_store_id()
      limit 1
    ),
    'owner'
  );
$$;

create or replace function public.role_guard()
returns trigger
language plpgsql
as $$
declare
  v_role text := public.current_member_role();
  v_allowed text[] := string_to_array(TG_ARGV[0], ',');
begin
  if not (v_role = any (v_allowed)) then
    raise exception 'FORBIDDEN_ROLE: peran % tidak diizinkan mengubah %', v_role, TG_TABLE_NAME
      using errcode = '42501';
  end if;

  if TG_OP = 'DELETE' then
    return OLD;
  end if;
  return NEW;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'bahan_baku', 'resep_produk', 'produk_biaya', 'pengaturan_toko',
    'produksi_harian', 'pembelian_bahan', 'pembelian_bahan_item',
    'kanal_penjualan', 'produk_harga_kanal',
    'products', 'categories'
  ] loop
    execute format(
      'create trigger %I_role_guard before insert or update or delete on public.%I '
      || 'for each row execute function public.role_guard(''owner,admin'')',
      t, t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit: trigger pencatat perubahan
-- ---------------------------------------------------------------------------

create or replace function public.audit_trigger()
returns trigger
language plpgsql
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_store uuid;
  v_user uuid;
  v_entitas_id uuid;
  v_detail jsonb;
  v_key text;
begin
  v_user := nullif(current_setting('app.user_id', true), '')::uuid;

  if TG_OP = 'DELETE' then
    v_old := to_jsonb(OLD);
    v_row := v_old;
  else
    v_new := to_jsonb(NEW);
    v_row := v_new;
    if TG_OP = 'UPDATE' then
      v_old := to_jsonb(OLD);
    end if;
  end if;

  v_store := (v_row ->> 'store_id')::uuid;
  if v_store is null and TG_TABLE_NAME = 'product_components' then
    select p.store_id into v_store
    from public.products p
    where p.id = (v_row ->> 'package_id')::uuid;
  end if;

  if v_store is null then
    if TG_OP = 'DELETE' then
      return OLD;
    end if;
    return NEW;
  end if;

  v_entitas_id := coalesce((v_row ->> 'id')::uuid, (v_row ->> 'user_id')::uuid);

  if TG_OP = 'INSERT' then
    v_detail := jsonb_build_object('op', 'insert', 'data', v_new);
  elsif TG_OP = 'DELETE' then
    v_detail := jsonb_build_object('op', 'delete', 'data', v_old);
  else
    v_detail := '{}'::jsonb;
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key = 'updated_at' then
        continue;
      end if;
      if v_old -> v_key is distinct from v_new -> v_key then
        v_detail := v_detail || jsonb_build_object(
          v_key,
          jsonb_build_object('dari', v_old -> v_key, 'ke', v_new -> v_key)
        );
      end if;
    end loop;

    if v_detail = '{}'::jsonb then
      return NEW;
    end if;

    v_detail := jsonb_build_object('op', 'update', 'perubahan', v_detail);
  end if;

  insert into public.audit_log (
    store_id, user_id, aksi, entitas, entitas_id, detail, sumber
  )
  values (
    v_store,
    v_user,
    TG_TABLE_NAME || '.' || lower(TG_OP),
    TG_TABLE_NAME,
    v_entitas_id,
    v_detail,
    coalesce(nullif(current_setting('app.audit_sumber', true), ''), 'web')
  );

  if TG_OP = 'DELETE' then
    return OLD;
  end if;
  return NEW;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'products', 'categories', 'product_components',
    'bahan_baku', 'resep_produk', 'produk_biaya', 'pengaturan_toko',
    'produksi_harian', 'pembelian_bahan',
    'kanal_penjualan', 'produk_harga_kanal',
    'sales', 'orders', 'expenses', 'store_members'
  ] loop
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I '
      || 'for each row execute function public.audit_trigger()',
      t, t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Snapshot toko: tambah peran saya, anggota toko, dan log audit
-- (fungsi disisipkan dari migrasi 20261211 dengan kunci baru di akhir)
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
-- Reset demo: hanya owner, dan menyisakan satu entri audit "reset_demo"
-- (fungsi disisipkan dari migrasi 20261208, ditambah penjaga peran)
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

  if public.current_member_role() <> 'owner' then
    return public.app_error('FORBIDDEN', 'Hanya pemilik toko yang dapat me-reset data demo.');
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

  -- Penghapusan massal di atas memicu banyak baris audit; sisakan satu entri.
  delete from public.audit_log where store_id = v_store;
  insert into public.audit_log (store_id, user_id, aksi, entitas, detail, sumber)
  values (
    v_store,
    nullif(current_setting('app.user_id', true), '')::uuid,
    'reset_demo',
    'stores',
    jsonb_build_object('op', 'reset_demo'),
    'web'
  );

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;
