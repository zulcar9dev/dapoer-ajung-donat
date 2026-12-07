-- ===========================================================================
-- Migrasi: Pesanan per kanal (Fase C5)
--
-- Pesanan dapat berasal dari kanal: harga satuan memakai harga bayar kanal
-- (build_sale_items dengan p_kanal), dan fee kanal + diterima disimpan
-- sebagai snapshot di orders. Berlaku sama untuk create_order dan
-- update_order karena keduanya memakai parse_order_input.
-- ===========================================================================

alter table public.orders
  add column kanal_id uuid references public.kanal_penjualan(id) on delete set null,
  add column kanal_nama text,
  add column fee_kanal integer not null default 0,
  add column diterima integer;

update public.orders
set diterima = total - fee_kanal
where diterima is null;

-- ---------------------------------------------------------------------------
-- order_json: tambah kanalId, kanalNama, feeKanal, diterima
-- (fungsi disisipkan dari migrasi init)
-- ---------------------------------------------------------------------------

create or replace function public.order_json(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'id', o.id,
    'code', o.code,
    'customerName', o.customer_name,
    'customerPhone', o.customer_phone,
    'createdAt', o.created_at,
    'scheduledAt', o.scheduled_at,
    'fulfillment', o.fulfillment,
    'address', o.address,
    'shippingCharged', o.shipping_charged,
    'courierCost', o.courier_cost,
    'notes', o.notes,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'productId', oi.product_id,
          'productName', oi.product_name,
          'category', oi.category,
          'productType', oi.product_type,
          'unit', oi.unit,
          'unitPrice', oi.unit_price,
          'quantity', oi.quantity,
          'lineTotal', oi.line_total,
          'components', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'productId', oc.product_id,
                'productName', oc.product_name,
                'unit', oc.unit,
                'quantity', oc.quantity
              )
              order by oc.product_name
            )
            from public.order_item_components oc
            where oc.order_item_id = oi.id
          ), '[]'::jsonb)
        )
        order by oi.id
      )
      from public.order_items oi
      where oi.order_id = o.id
    ), '[]'::jsonb),
    'subtotal', o.subtotal,
    'total', o.total,
    'kanalId', o.kanal_id,
    'kanalNama', o.kanal_nama,
    'feeKanal', o.fee_kanal,
    'diterima', coalesce(o.diterima, o.total - o.fee_kanal),
    'status', o.status,
    'payments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'at', p.at,
          'amount', p.amount,
          'method', p.method
        )
        order by p.at
      )
      from public.order_payments p
      where p.order_id = o.id
    ), '[]'::jsonb),
    'completedAt', o.completed_at,
    'cancelledAt', o.cancelled_at,
    'returnedItems', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'productId', r.product_id,
          'productName', r.product_name,
          'unit', r.unit,
          'quantity', r.quantity
        )
        order by r.product_name
      )
      from public.order_returns r
      where r.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  where o.id = p_order_id;
$$;

-- ---------------------------------------------------------------------------
-- parse_order_input: terima kanalId, hitung fee snapshot
-- (fungsi disisipkan dari migrasi init)
-- ---------------------------------------------------------------------------

create or replace function public.parse_order_input(p_store uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_name text;
  v_phone text;
  v_scheduled timestamptz;
  v_fulfillment text;
  v_address text;
  v_shipping integer;
  v_courier integer;
  v_notes text;
  v_items jsonb;
  v_subtotal integer;
  v_total integer;
  v_initial jsonb;
  v_initial_amount integer := 0;
  v_initial_method text;
  v_kanal_id uuid;
  v_kanal_nama text;
  v_kanal_aktif boolean;
  v_fee_persen numeric;
  v_fee_tetap integer;
  v_fee_kanal integer := 0;
  v_res jsonb;
begin
  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    return public.app_error('VALIDATION', 'Data pesanan tidak valid.');
  end if;

  v_name := trim(coalesce(p_input ->> 'customerName', ''));
  v_phone := trim(coalesce(p_input ->> 'customerPhone', ''));
  v_fulfillment := coalesce(p_input ->> 'fulfillment', '');
  v_address := trim(coalesce(p_input ->> 'address', ''));
  v_notes := trim(coalesce(p_input ->> 'notes', ''));

  begin
    v_scheduled := (p_input ->> 'scheduledAt')::timestamptz;
    v_shipping := coalesce((p_input ->> 'shippingCharged')::integer, 0);
    v_courier := coalesce((p_input ->> 'courierCost')::integer, 0);
    v_kanal_id := nullif(p_input ->> 'kanalId', '')::uuid;
  exception when others then
    return public.app_error('VALIDATION', 'Waktu atau biaya pesanan tidak valid.');
  end;

  if char_length(v_name) < 2 then
    return public.app_error('VALIDATION', 'Nama pelanggan wajib diisi.');
  end if;

  if v_scheduled is null then
    return public.app_error('VALIDATION', 'Waktu pesanan wajib diisi.');
  end if;

  if v_scheduled < now() - interval '5 minutes' then
    return public.app_error('VALIDATION', 'Waktu pesanan tidak boleh di masa lalu.');
  end if;

  if v_fulfillment is null or v_fulfillment not in ('pickup', 'delivery') then
    return public.app_error('VALIDATION', 'Metode pengambilan pesanan tidak valid.');
  end if;

  if v_fulfillment = 'delivery' and char_length(v_address) < 5 then
    return public.app_error('VALIDATION', 'Alamat pengiriman wajib diisi.');
  end if;

  if v_shipping < 0 or v_courier < 0 then
    return public.app_error('VALIDATION', 'Ongkos kirim dan biaya kurir tidak boleh negatif.');
  end if;

  if v_fulfillment = 'pickup' then
    v_shipping := 0;
    v_courier := 0;
    v_address := '';
  end if;

  if v_kanal_id is not null then
    select nama, fee_persen, fee_tetap, aktif
      into v_kanal_nama, v_fee_persen, v_fee_tetap, v_kanal_aktif
    from public.kanal_penjualan
    where id = v_kanal_id and store_id = p_store;

    if not found then
      return public.app_error('NOT_FOUND', 'Kanal tidak ditemukan.');
    end if;

    if not v_kanal_aktif then
      return public.app_error('VALIDATION', 'Kanal sedang tidak aktif.');
    end if;
  end if;

  v_res := public.build_sale_items(p_store, p_input -> 'items', v_kanal_id);
  if (v_res ->> 'ok')::boolean is not true then
    return v_res;
  end if;
  v_items := v_res -> 'items';

  select coalesce(sum((i ->> 'lineTotal')::integer), 0)
  into v_subtotal
  from jsonb_array_elements(v_items) as i;

  v_total := v_subtotal + v_shipping;

  if v_kanal_id is not null then
    select coalesce(sum(
      greatest(round((i ->> 'lineTotal')::numeric * v_fee_persen / 100.0), 0)::integer
      + v_fee_tetap * (i ->> 'quantity')::integer
    ), 0)
    into v_fee_kanal
    from jsonb_array_elements(v_items) as i;
  end if;

  v_initial := p_input -> 'initialPayment';
  if v_initial is not null and jsonb_typeof(v_initial) = 'object' then
    v_initial_method := v_initial ->> 'method';
    begin
      v_initial_amount := round(coalesce((v_initial ->> 'amount')::numeric, 0))::integer;
    exception when others then
      return public.app_error('VALIDATION', 'Jumlah pembayaran awal tidak valid.');
    end;

    if v_initial_amount > 0 then
      if v_initial_method is null or v_initial_method not in ('cash', 'transfer', 'qris') then
        return public.app_error('VALIDATION', 'Metode pembayaran tidak valid.');
      end if;

      if v_initial_amount > v_total then
        return public.app_error('VALIDATION', 'Pembayaran awal melebihi total pesanan.');
      end if;
    else
      v_initial_amount := 0;
    end if;
  else
    v_initial_amount := 0;
  end if;

  return jsonb_build_object(
    'ok', true,
    'items', v_items,
    'subtotal', v_subtotal,
    'total', v_total,
    'kanalId', v_kanal_id,
    'kanalNama', v_kanal_nama,
    'feeKanal', v_fee_kanal,
    'diterima', v_total - v_fee_kanal,
    'customerName', v_name,
    'customerPhone', v_phone,
    'scheduledAt', v_scheduled,
    'fulfillment', v_fulfillment,
    'address', v_address,
    'shippingCharged', v_shipping,
    'courierCost', v_courier,
    'notes', v_notes,
    'initialAmount', v_initial_amount,
    'initialMethod', v_initial_method
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- create_order: simpan kanal pada insert
-- (fungsi disisipkan dari migrasi init)
-- ---------------------------------------------------------------------------

create or replace function public.create_order(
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
  v_res jsonb;
  v_items jsonb;
  v_requirements jsonb;
  v_shortages jsonb;
  v_date date;
  v_code text;
  v_order_id uuid;
  v_item jsonb;
  v_comp jsonb;
  v_item_id uuid;
  v_delta jsonb;
  v_existing uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if p_client_request_id is not null then
    select id into v_existing
    from public.orders
    where store_id = v_store and client_request_id = p_client_request_id;

    if v_existing is not null then
      return jsonb_build_object(
        'ok', true,
        'idempotent', true,
        'store', public.get_store_snapshot_internal(v_store),
        'order', public.order_json(v_existing)
      );
    end if;
  end if;

  v_res := public.parse_order_input(v_store, p_input);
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

  begin
    v_date := public.business_date();
    v_code := public.next_code(v_store, 'order', v_date);

    insert into public.orders (
      store_id, code, customer_name, customer_phone, scheduled_at,
      business_date, scheduled_date, fulfillment, address,
      shipping_charged, courier_cost, notes, subtotal, total,
      status, client_request_id, created_by,
      kanal_id, kanal_nama, fee_kanal, diterima
    )
    values (
      v_store, v_code,
      v_res ->> 'customerName',
      v_res ->> 'customerPhone',
      (v_res ->> 'scheduledAt')::timestamptz,
      v_date,
      public.business_date((v_res ->> 'scheduledAt')::timestamptz),
      v_res ->> 'fulfillment',
      v_res ->> 'address',
      (v_res ->> 'shippingCharged')::integer,
      (v_res ->> 'courierCost')::integer,
      v_res ->> 'notes',
      (v_res ->> 'subtotal')::integer,
      (v_res ->> 'total')::integer,
      'new', p_client_request_id, current_setting('app.user_id', true)::uuid,
      (v_res ->> 'kanalId')::uuid,
      v_res ->> 'kanalNama',
      coalesce((v_res ->> 'feeKanal')::integer, 0),
      (v_res ->> 'diterima')::integer
    )
    returning id into v_order_id;

    for v_item in select * from jsonb_array_elements(v_items) loop
      insert into public.order_items (
        store_id, order_id, product_id, product_name, category,
        product_type, unit, unit_price, quantity, line_total
      )
      values (
        v_store, v_order_id,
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
        insert into public.order_item_components (
          store_id, order_item_id, product_id, product_name, unit, quantity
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

    if (v_res ->> 'initialAmount')::integer > 0 then
      insert into public.order_payments (
        store_id, order_id, business_date, amount, method, created_by
      )
      values (
        v_store, v_order_id, v_date,
        (v_res ->> 'initialAmount')::integer,
        v_res ->> 'initialMethod',
        current_setting('app.user_id', true)::uuid
      );
    end if;

    select coalesce(jsonb_object_agg(key, -(value::integer)), '{}'::jsonb)
    into v_delta
    from jsonb_each_text(v_requirements);

    v_res := public.apply_stock_deltas(
      v_store, v_delta, 'Pesanan baru', 'order', 'order',
      v_order_id, v_code, v_date
    );

    if (v_res ->> 'ok')::boolean is not true then
      raise exception 'Gagal menerapkan stok: %', v_res ->> 'message';
    end if;
  exception when others then
    return public.app_error('SERVER', 'Pesanan gagal disimpan. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store),
    'order', public.order_json(v_order_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- update_order: perbarui kanal pada update
-- (fungsi disisipkan dari migrasi init)
-- ---------------------------------------------------------------------------

create or replace function public.update_order(
  p_order_id uuid,
  p_input jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_order public.orders%rowtype;
  v_res jsonb;
  v_items jsonb;
  v_old_requirements jsonb;
  v_new_requirements jsonb;
  v_shortages jsonb;
  v_delta jsonb;
  v_paid integer;
  v_item jsonb;
  v_comp jsonb;
  v_item_id uuid;
  v_product_id uuid;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and store_id = v_store
  for update;

  if not found then
    return public.app_error('NOT_FOUND', 'Pesanan tidak ditemukan.');
  end if;

  if v_order.status not in ('new', 'ready') then
    return public.app_error('CONFLICT', 'Pesanan yang sudah selesai tidak dapat diubah.');
  end if;

  v_res := public.parse_order_input(v_store, p_input);
  if (v_res ->> 'ok')::boolean is not true then
    return v_res;
  end if;

  select coalesce(sum(amount), 0) into v_paid
  from public.order_payments
  where order_id = p_order_id;

  if v_paid > (v_res ->> 'total')::integer then
    return public.app_error('VALIDATION', 'Total baru lebih kecil dari pembayaran yang sudah diterima.');
  end if;

  select coalesce(jsonb_object_agg(product_id, total), '{}'::jsonb)
  into v_old_requirements
  from (
    select oc.product_id, sum(oc.quantity)::integer as total
    from public.order_item_components oc
    join public.order_items oi on oi.id = oc.order_item_id
    where oi.order_id = p_order_id
    group by oc.product_id
  ) s;

  v_items := v_res -> 'items';
  v_new_requirements := public.requirements_from_items(v_items);
  v_shortages := public.check_stock(v_store, v_new_requirements, v_old_requirements);

  if v_shortages is not null then
    return public.app_error(
      'INSUFFICIENT_STOCK',
      'Stok produk tidak cukup untuk perubahan pesanan.',
      jsonb_build_object('shortages', v_shortages)
    );
  end if;

  select coalesce(jsonb_object_agg(key, total), '{}'::jsonb)
  into v_delta
  from (
    select key,
      coalesce((v_old_requirements ->> key)::integer, 0)
        - coalesce((v_new_requirements ->> key)::integer, 0) as total
    from (
      select jsonb_object_keys(v_old_requirements) as key
      union
      select jsonb_object_keys(v_new_requirements) as key
    ) keys
  ) d;

  begin
    update public.orders
    set customer_name = v_res ->> 'customerName',
        customer_phone = v_res ->> 'customerPhone',
        scheduled_at = (v_res ->> 'scheduledAt')::timestamptz,
        scheduled_date = public.business_date((v_res ->> 'scheduledAt')::timestamptz),
        fulfillment = v_res ->> 'fulfillment',
        address = v_res ->> 'address',
        shipping_charged = (v_res ->> 'shippingCharged')::integer,
        courier_cost = (v_res ->> 'courierCost')::integer,
        notes = v_res ->> 'notes',
        subtotal = (v_res ->> 'subtotal')::integer,
        total = (v_res ->> 'total')::integer,
        kanal_id = (v_res ->> 'kanalId')::uuid,
        kanal_nama = v_res ->> 'kanalNama',
        fee_kanal = coalesce((v_res ->> 'feeKanal')::integer, 0),
        diterima = (v_res ->> 'diterima')::integer
    where id = p_order_id;

    delete from public.order_items where order_id = p_order_id;

    for v_item in select * from jsonb_array_elements(v_items) loop
      insert into public.order_items (
        store_id, order_id, product_id, product_name, category,
        product_type, unit, unit_price, quantity, line_total
      )
      values (
        v_store, p_order_id,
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
        insert into public.order_item_components (
          store_id, order_item_id, product_id, product_name, unit, quantity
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

    v_res := public.apply_stock_deltas(
      v_store, v_delta, 'Perubahan pesanan', 'order-edit', 'order',
      p_order_id, v_order.code, public.business_date()
    );

    if (v_res ->> 'ok')::boolean is not true then
      raise exception 'Gagal menerapkan stok: %', v_res ->> 'message';
    end if;
  exception when others then
    return public.app_error('SERVER', 'Perubahan pesanan gagal disimpan. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store),
    'order', public.order_json(p_order_id)
  );
end;
$$;
