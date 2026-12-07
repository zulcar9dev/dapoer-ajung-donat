-- ===========================================================================
-- Migrasi: Bahan baku otomatis dari struk + perhitungan HPP
--
-- Keputusan bisnis:
--   * Harga pokok memakai moving average berbobot.
--   * Stok bahan baku bertambah saat pembelian dan berkurang saat produksi
--     (dipotong sampai 0, kekurangan dilaporkan sebagai warning).
--   * Satuan dinormalisasi ke kg / liter / pcs. Konversi otomatis hanya untuk
--     berat (g -> kg) dan volume (ml -> liter).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Helper satuan
-- ---------------------------------------------------------------------------

create or replace function public.normalize_satuan(p_satuan text)
returns text
language sql
immutable
as $$
  select case lower(trim(coalesce(p_satuan, '')))
    when 'g' then 'kg'
    when 'gr' then 'kg'
    when 'gram' then 'kg'
    when 'gramm' then 'kg'
    when 'kg' then 'kg'
    when 'kilo' then 'kg'
    when 'kilogram' then 'kg'
    when 'ml' then 'liter'
    when 'mili' then 'liter'
    when 'milliliter' then 'liter'
    when 'l' then 'liter'
    when 'liter' then 'liter'
    when 'litre' then 'liter'
    when '' then 'pcs'
    else lower(trim(coalesce(p_satuan, '')))
  end;
$$;

-- Berapa satuan dasar yang setara dengan 1 satuan input.
create or replace function public.satuan_factor(p_satuan text)
returns numeric
language sql
immutable
as $$
  select case lower(trim(coalesce(p_satuan, '')))
    when 'g' then 0.001
    when 'gr' then 0.001
    when 'gram' then 0.001
    when 'gramm' then 0.001
    when 'ml' then 0.001
    when 'mili' then 0.001
    when 'milliliter' then 0.001
    else 1
  end;
$$;

-- ---------------------------------------------------------------------------
-- Kolom HPP pada produksi harian (snapshot saat produksi dicatat)
-- ---------------------------------------------------------------------------

alter table public.produksi_harian
  add column if not exists hpp_per_pcs integer not null default 0,
  add column if not exists total_hpp integer not null default 0;

-- ---------------------------------------------------------------------------
-- Snapshot toko: tambah bahan baku, resep, dan produksi harian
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
          'satuan', b.satuan,
          'hargaPokokPerSatuan', b.harga_pokok_per_satuan,
          'stokTersedia', b.stok_tersedia,
          'updatedAt', b.updated_at
        )
        order by b.name
      )
      from public.bahan_baku b
      where b.store_id = p_store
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
    'produksiHarian', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', ph.id,
          'produkId', ph.produk_id,
          'tanggal', ph.tanggal,
          'jumlahHasil', ph.jumlah_hasil,
          'catatan', ph.catatan,
          'hppPerPcs', ph.hpp_per_pcs,
          'totalHpp', ph.total_hpp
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
-- RPC: upsert_bahan_baku (normalisasi satuan + kembalikan snapshot)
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
  v_existing uuid;
  v_conflict uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  v_name := trim(coalesce(p_input ->> 'name', ''));
  v_satuan := public.normalize_satuan(coalesce(p_input ->> 'satuan', 'pcs'));
  v_harga := coalesce((p_input ->> 'hargaPokokPerSatuan')::integer, 0);
  v_stok := coalesce((p_input ->> 'stokTersedia')::numeric, 0);

  if char_length(v_name) < 2 then
    return public.app_error('VALIDATION', 'Nama bahan baku wajib diisi.');
  end if;
  if v_harga < 0 then
    return public.app_error('VALIDATION', 'Harga pokok tidak boleh negatif.');
  end if;
  if v_stok < 0 then
    return public.app_error('VALIDATION', 'Stok tidak boleh negatif.');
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

  if v_existing is not null then
    update public.bahan_baku
    set name = v_name, satuan = v_satuan, harga_pokok_per_satuan = v_harga,
        stok_tersedia = v_stok, updated_at = now()
    where id = v_existing;
  else
    insert into public.bahan_baku (store_id, name, satuan, harga_pokok_per_satuan, stok_tersedia)
    values (v_store, v_name, v_satuan, v_harga, v_stok);
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: delete_bahan_baku
-- ---------------------------------------------------------------------------

create or replace function public.delete_bahan_baku(p_id uuid)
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

  delete from public.bahan_baku where id = p_id and store_id = v_store;
  if not found then
    return public.app_error('NOT_FOUND', 'Bahan baku tidak ditemukan.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: create_pembelian_bahan
-- Mengisi/memperbarui bahan baku dari item struk.
-- ---------------------------------------------------------------------------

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
  v_nama_bahan text;
  v_qty numeric;
  v_satuan text;
  v_satuan_dasar text;
  v_factor numeric;
  v_qty_dasar numeric;
  v_harga_satuan integer;
  v_harga_dasar integer;
  v_subtotal integer;
  v_bahan_baku_id uuid;
  v_bahan public.bahan_baku%rowtype;
  v_total_qty numeric;
  v_total_nilai numeric;
  v_harga_baru integer;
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
      v_satuan := trim(coalesce(nullif(v_item ->> 'satuan', ''), 'pcs'));
      v_harga_satuan := greatest(coalesce((v_item ->> 'hargaSatuan')::integer, 0), 0);

      if v_qty <= 0 or char_length(v_nama_bahan) < 1 then
        v_dilewati := v_dilewati + 1;
        continue;
      end if;

      v_satuan_dasar := public.normalize_satuan(v_satuan);
      v_factor := public.satuan_factor(v_satuan);
      v_qty_dasar := v_qty * v_factor;
      v_harga_dasar := round(v_harga_satuan::numeric / v_factor)::integer;

      v_subtotal := round((v_qty * v_harga_satuan)::numeric)::integer;
      v_total := v_total + v_subtotal;

      -- Kunci baris bahan baku bila sudah ada (mencegah race antar perangkat).
      select * into v_bahan
      from public.bahan_baku
      where store_id = v_store and lower(name) = lower(v_nama_bahan)
      for update;

      if not found then
        insert into public.bahan_baku (
          store_id, name, satuan, harga_pokok_per_satuan, stok_tersedia
        )
        values (
          v_store, v_nama_bahan, v_satuan_dasar, v_harga_dasar, v_qty_dasar
        )
        returning id into v_bahan_baku_id;
        v_baru := v_baru + 1;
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
              updated_at = now()
          where id = v_bahan_baku_id;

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
-- RPC: save_resep_produk (validasi toko + snapshot)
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

  if not exists (
    select 1 from public.products
    where id = v_produk_id::uuid and store_id = v_store
  ) then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  if not exists (
    select 1 from public.bahan_baku
    where id = v_bahan_baku_id::uuid and store_id = v_store
  ) then
    return public.app_error('NOT_FOUND', 'Bahan baku tidak ditemukan.');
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

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: delete_resep_produk
-- ---------------------------------------------------------------------------

create or replace function public.delete_resep_produk(p_id uuid)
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

  delete from public.resep_produk where id = p_id and store_id = v_store;
  if not found then
    return public.app_error('NOT_FOUND', 'Baris resep tidak ditemukan.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: save_produksi_harian
-- Menyimpan hasil produksi, snapshot HPP, dan memotong stok bahan baku.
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
  v_hpp integer := 0;
  v_total_hpp integer := 0;
  v_resep record;
  v_potong numeric;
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

  -- HPP per pcs dari resep x harga pokok bahan saat ini.
  select coalesce(round(sum(r.qty_per_pcs * b.harga_pokok_per_satuan)), 0)::integer
  into v_hpp
  from public.resep_produk r
  join public.bahan_baku b on b.id = r.bahan_baku_id
  where r.produk_id = v_produk_id::uuid and r.store_id = v_store;

  if v_hpp = 0 then
    v_warnings := v_warnings || jsonb_build_object(
      'nama', 'Resep',
      'pesan', 'Resep produk belum diisi atau semua harga bahan masih 0, sehingga HPP per pcs = 0.'
    );
  end if;

  v_total_hpp := v_hpp * v_jumlah_hasil;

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
        update public.bahan_baku
        set stok_tersedia = stok_tersedia + (v_resep.qty_per_pcs * v_old_hasil),
            updated_at = now()
        where id = v_resep.bahan_baku_id;
      end loop;

      update public.produksi_harian
      set jumlah_hasil = v_jumlah_hasil,
          catatan = v_catatan,
          hpp_per_pcs = v_hpp,
          total_hpp = v_total_hpp,
          updated_at = now()
      where id = v_existing;
    else
      insert into public.produksi_harian (
        store_id, produk_id, tanggal, jumlah_hasil, catatan,
        hpp_per_pcs, total_hpp, created_by
      )
      values (
        v_store, v_produk_id::uuid, v_tanggal, v_jumlah_hasil, v_catatan,
        v_hpp, v_total_hpp,
        current_setting('app.user_id', true)::uuid
      );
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
      where id = v_resep.id;
    end loop;
  exception when others then
    return public.app_error('SERVER', 'Produksi harian gagal disimpan.');
  end;

  return jsonb_build_object(
    'ok', true,
    'hppPerPcs', v_hpp,
    'totalHpp', v_total_hpp,
    'warnings', v_warnings,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: hitung_hpp_produk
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
  v_hpp integer := 0;
  v_rincian jsonb := '[]'::jsonb;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan.');
  end if;

  if not exists (
    select 1 from public.products
    where id = p_produk_id and store_id = v_store
  ) then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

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
    coalesce(round(sum(r.qty_per_pcs * b.harga_pokok_per_satuan)), 0)::integer
  into v_rincian, v_hpp
  from public.resep_produk r
  join public.bahan_baku b on b.id = r.bahan_baku_id
  where r.produk_id = p_produk_id and r.store_id = v_store;

  return jsonb_build_object(
    'ok', true,
    'produkId', p_produk_id,
    'hppPerPcs', v_hpp,
    'rincian', v_rincian
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: hitung_hpp_harian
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
-- RPC: reset_demo_data (ikut membersihkan data dapur)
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
