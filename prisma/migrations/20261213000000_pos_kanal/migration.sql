-- ===========================================================================
-- Migrasi: POS sadar kanal (Fase C2)
--
-- Penjualan dapat berasal dari kanal (mis. GoFood). Bila p_kanal_id diisi:
--   - harga satuan tiap produk diambil dari harga bayar kanal
--     (harga_kanal_internal) bila baris produk x kanal aktif ada; bila tidak
--     ada baris, fallback ke products.price;
--   - fee kanal (persen dari total bayar + fee tetap per pcs) dan jumlah
--     diterima disimpan sebagai snapshot di sales.
-- Tanpa kanal, perilaku persis seperti sebelumnya.
-- ===========================================================================

alter table public.sales
  add column kanal_id uuid references public.kanal_penjualan(id) on delete set null,
  add column kanal_nama text,
  add column fee_kanal integer not null default 0,
  add column diterima integer;

update public.sales
set diterima = total - fee_kanal
where diterima is null;

drop function if exists public.build_sale_items(uuid, jsonb);
drop function if exists public.create_sale(jsonb, text, text, uuid);

-- ---------------------------------------------------------------------------
-- sale_json: tambah kanalId, kanalNama, feeKanal, diterima
-- (fungsi disisipkan dari migrasi init)
-- ---------------------------------------------------------------------------

create or replace function public.sale_json(p_sale_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'id', s.id,
    'code', s.code,
    'at', s.at,
    'total', s.total,
    'kanalId', s.kanal_id,
    'kanalNama', s.kanal_nama,
    'feeKanal', s.fee_kanal,
    'diterima', coalesce(s.diterima, s.total - s.fee_kanal),
    'paymentMethod', s.payment_method,
    'status', s.status,
    'cancelledAt', s.cancelled_at,
    'note', s.note,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'productId', si.product_id,
          'productName', si.product_name,
          'category', si.category,
          'productType', si.product_type,
          'unit', si.unit,
          'unitPrice', si.unit_price,
          'quantity', si.quantity,
          'lineTotal', si.line_total,
          'components', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'productId', sc.product_id,
                'productName', sc.product_name,
                'unit', sc.unit,
                'quantity', sc.quantity
              )
              order by sc.product_name
            )
            from public.sale_item_components sc
            where sc.sale_item_id = si.id
          ), '[]'::jsonb)
        )
        order by si.id
      )
      from public.sale_items si
      where si.sale_id = s.id
    ), '[]'::jsonb)
  )
  from public.sales s
  where s.id = p_sale_id;
$$;

-- ---------------------------------------------------------------------------
-- build_sale_items: harga satuan kanal bila p_kanal diisi
-- (fungsi disisipkan dari migrasi init)
-- ---------------------------------------------------------------------------

create or replace function public.build_sale_items(p_store uuid, p_items jsonb, p_kanal uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_line jsonb;
  v_pid uuid;
  v_qty integer;
  v_product public.products%rowtype;
  v_category text;
  v_components jsonb;
  v_unit_price integer;
  v_kanal_row public.produk_harga_kanal%rowtype;
  v_calc jsonb;
  v_items jsonb := '[]'::jsonb;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return public.app_error('VALIDATION', 'Tambahkan minimal satu produk.');
  end if;

  for v_line in select * from jsonb_array_elements(p_items) loop
    begin
      v_pid := (v_line ->> 'productId')::uuid;
      v_qty := (v_line ->> 'quantity')::integer;
    exception when others then
      return public.app_error('VALIDATION', 'Data produk tidak valid.');
    end;

    if v_qty is null or v_qty < 1 then
      return public.app_error('VALIDATION', 'Jumlah produk harus minimal 1.');
    end if;

    select * into v_product
    from public.products
    where id = v_pid and store_id = p_store;

    if not found then
      return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
    end if;

    if not v_product.active then
      return public.app_error('VALIDATION', 'Produk "' || v_product.name || '" sedang tidak aktif.');
    end if;

    select name into v_category
    from public.categories
    where id = v_product.category_id;

    if v_product.type = 'single' then
      v_components := jsonb_build_array(
        jsonb_build_object(
          'productId', v_product.id,
          'productName', v_product.name,
          'unit', v_product.unit,
          'quantity', v_qty
        )
      );
    else
      if not exists (
        select 1 from public.product_components where package_id = v_product.id
      ) then
        return public.app_error('VALIDATION', 'Paket "' || v_product.name || '" belum memiliki isi produk.');
      end if;

      if exists (
        select 1
        from public.product_components pc
        join public.products cp on cp.id = pc.component_id
        where pc.package_id = v_product.id
          and (
            cp.type <> 'single'
            or cp.active = false
            or cp.store_id <> p_store
            or pc.quantity < 1
          )
      ) then
        return public.app_error('VALIDATION', 'Isi paket "' || v_product.name || '" tidak valid atau tidak aktif.');
      end if;

      select jsonb_agg(
        jsonb_build_object(
          'productId', cp.id,
          'productName', cp.name,
          'unit', cp.unit,
          'quantity', pc.quantity * v_qty
        )
        order by cp.name
      )
      into v_components
      from public.product_components pc
      join public.products cp on cp.id = pc.component_id
      where pc.package_id = v_product.id;
    end if;

    v_unit_price := v_product.price;

    if p_kanal is not null then
      select * into v_kanal_row
      from public.produk_harga_kanal
      where store_id = p_store
        and produk_id = v_pid
        and kanal_id = p_kanal
        and aktif;

      if found then
        v_calc := public.harga_kanal_internal(
          p_store, v_pid, p_kanal,
          v_kanal_row.harga_daftar_override,
          v_kanal_row.diskon_persen,
          v_kanal_row.margin_persen
        );

        if v_calc is null
           or not coalesce((v_calc ->> 'valid')::boolean, false)
           or coalesce((v_calc ->> 'hargaBayar')::integer, 0) <= 0 then
          return public.app_error(
            'VALIDATION',
            'Harga kanal untuk produk "' || v_product.name || '" tidak valid.'
          );
        end if;

        v_unit_price := (v_calc ->> 'hargaBayar')::integer;
      end if;
    end if;

    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'productId', v_product.id,
        'productName', v_product.name,
        'category', coalesce(v_category, ''),
        'productType', v_product.type,
        'unit', v_product.unit,
        'unitPrice', v_unit_price,
        'quantity', v_qty,
        'lineTotal', v_unit_price * v_qty,
        'components', v_components
      )
    );
  end loop;

  return jsonb_build_object('ok', true, 'items', v_items);
end;
$$;

-- ---------------------------------------------------------------------------
-- create_sale: terima p_kanal_id, simpan snapshot fee & diterima
-- (fungsi disisipkan dari migrasi init)
-- ---------------------------------------------------------------------------

create or replace function public.create_sale(
  p_items jsonb,
  p_payment_method text,
  p_note text default null,
  p_client_request_id uuid default null,
  p_kanal_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_res jsonb;
  v_items jsonb;
  v_requirements jsonb;
  v_shortages jsonb;
  v_date date;
  v_code text;
  v_sale_id uuid;
  v_item jsonb;
  v_comp jsonb;
  v_item_id uuid;
  v_total integer;
  v_delta jsonb;
  v_existing uuid;
  v_kanal_nama text;
  v_kanal_aktif boolean;
  v_fee_persen numeric;
  v_fee_tetap integer;
  v_fee_kanal integer := 0;
  v_diterima integer;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if p_payment_method is null or p_payment_method not in ('cash', 'transfer', 'qris') then
    return public.app_error('VALIDATION', 'Metode pembayaran tidak valid.');
  end if;

  if p_client_request_id is not null then
    select id into v_existing
    from public.sales
    where store_id = v_store and client_request_id = p_client_request_id;

    if v_existing is not null then
      return jsonb_build_object(
        'ok', true,
        'idempotent', true,
        'store', public.get_store_snapshot_internal(v_store),
        'sale', public.sale_json(v_existing)
      );
    end if;
  end if;

  if p_kanal_id is not null then
    select nama, fee_persen, fee_tetap, aktif
      into v_kanal_nama, v_fee_persen, v_fee_tetap, v_kanal_aktif
    from public.kanal_penjualan
    where id = p_kanal_id and store_id = v_store;

    if not found then
      return public.app_error('NOT_FOUND', 'Kanal tidak ditemukan.');
    end if;

    if not v_kanal_aktif then
      return public.app_error('VALIDATION', 'Kanal sedang tidak aktif.');
    end if;
  end if;

  v_res := public.build_sale_items(v_store, p_items, p_kanal_id);
  if (v_res ->> 'ok')::boolean is not true then
    return v_res;
  end if;
  v_items := v_res -> 'items';

  v_requirements := public.requirements_from_items(v_items);
  v_shortages := public.check_stock(v_store, v_requirements, '{}'::jsonb);

  if v_shortages is not null then
    return public.app_error(
      'INSUFFICIENT_STOCK',
      'Stok produk tidak cukup. Periksa jumlah atau sesuaikan stok.',
      jsonb_build_object('shortages', v_shortages)
    );
  end if;

  select coalesce(sum((i ->> 'lineTotal')::integer), 0)
  into v_total
  from jsonb_array_elements(v_items) as i;

  if p_kanal_id is not null then
    select coalesce(sum(
      greatest(round((i ->> 'lineTotal')::numeric * v_fee_persen / 100.0), 0)::integer
      + v_fee_tetap * (i ->> 'quantity')::integer
    ), 0)
    into v_fee_kanal
    from jsonb_array_elements(v_items) as i;
  end if;

  v_diterima := v_total - v_fee_kanal;

  begin
    v_date := public.business_date();
    v_code := public.next_code(v_store, 'sale', v_date);

    insert into public.sales (
      store_id, code, business_date, total, payment_method, status,
      note, client_request_id, created_by,
      kanal_id, kanal_nama, fee_kanal, diterima
    )
    values (
      v_store, v_code, v_date, v_total, p_payment_method, 'completed',
      nullif(trim(coalesce(p_note, '')), ''), p_client_request_id, current_setting('app.user_id', true)::uuid,
      p_kanal_id, v_kanal_nama, v_fee_kanal, v_diterima
    )
    returning id into v_sale_id;

    for v_item in select * from jsonb_array_elements(v_items) loop
      insert into public.sale_items (
        store_id, sale_id, product_id, product_name, category,
        product_type, unit, unit_price, quantity, line_total
      )
      values (
        v_store, v_sale_id,
        (v_item ->> 'productId')::uuid,
        v_item ->> 'productName',
        v_item ->> 'category',
        v_item ->> 'productType',
        v_item ->> 'unit',
        (v_item ->> 'unitPrice')::integer,
        (v_item ->> 'quantity')::integer,
        (v_item ->> 'lineTotal')::integer
      )
      returning id into v_item_id;

      for v_comp in select * from jsonb_array_elements(v_item -> 'components') loop
        insert into public.sale_item_components (
          store_id, sale_item_id, product_id, product_name, unit, quantity
        )
        values (
          v_store, v_item_id,
          (v_comp ->> 'productId')::uuid,
          v_comp ->> 'productName',
          v_comp ->> 'unit',
          (v_comp ->> 'quantity')::integer
        );
      end loop;
    end loop;

    select coalesce(jsonb_object_agg(key, -(value::integer)), '{}'::jsonb)
    into v_delta
    from jsonb_each_text(v_requirements);

    v_res := public.apply_stock_deltas(
      v_store, v_delta, 'Penjualan langsung', 'sale', 'sale',
      v_sale_id, v_code, v_date
    );

    if (v_res ->> 'ok')::boolean is not true then
      raise exception 'Gagal menerapkan stok: %', v_res ->> 'message';
    end if;
  exception when others then
    return public.app_error('SERVER', 'Penjualan gagal disimpan. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store),
    'sale', public.sale_json(v_sale_id)
  );
end;
$$;
