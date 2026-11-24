-- ===========================================================================
-- Skema awal Dapoer Ajung untuk PostgreSQL (Railway).
--
-- Diturunkan dari migrasi InsForge (migrations/*.sql), dengan penyesuaian:
--   * auth.users(id)  -> public.users(id)  (tabel user milik aplikasi)
--   * current_setting('app.user_id', true)::uuid      -> current_setting('app.user_id', true)::uuid
--                        (di-set server pada tiap transaksi)
--   * Policy RLS dan grant ke role anon/authenticated dihapus; otorisasi
--     keanggotaan toko dilakukan di server (tanpa RLS).
--
-- Logika bisnis (validasi harga, penguncian stok, ledger) tetap berupa fungsi
-- SQL dan dijalankan sebagai satu transaksi oleh server.
-- ===========================================================================

create table public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null default '',
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Skema inti Dapoer Ajung.
-- Semua tabel aplikasi berada di schema public.
-- Uang disimpan sebagai integer Rupiah. Waktu memakai timestamptz.
-- "Hari bisnis" memakai zona Asia/Makassar (WITA).

-- ---------------------------------------------------------------------------
-- Toko dan anggota
-- ---------------------------------------------------------------------------

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  created_at timestamptz not null default now()
);

create table public.store_members (
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

create index store_members_user_idx on public.store_members (user_id);

-- ---------------------------------------------------------------------------
-- Katalog
-- ---------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  created_at timestamptz not null default now()
);

create unique index categories_store_name_key
  on public.categories (store_id, lower(name));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null check (char_length(trim(name)) >= 2),
  type text not null check (type in ('single', 'package')),
  unit text not null check (char_length(trim(unit)) >= 1),
  price integer not null check (price >= 0),
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, store_id)
);

create unique index products_store_name_key
  on public.products (store_id, lower(name));

create index products_store_active_idx on public.products (store_id, active);
create index products_category_idx on public.products (category_id);

create table public.product_components (
  package_id uuid not null references public.products(id) on delete cascade,
  component_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  primary key (package_id, component_id),
  check (package_id <> component_id)
);

create index product_components_component_idx
  on public.product_components (component_id);

-- ---------------------------------------------------------------------------
-- Stok
-- ---------------------------------------------------------------------------

create table public.stock_balances (
  product_id uuid primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  foreign key (product_id, store_id)
    references public.products(id, store_id) on delete cascade
);

create index stock_balances_store_idx on public.stock_balances (store_id);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit text not null,
  delta integer not null check (delta <> 0),
  reason text not null,
  source text not null check (
    source in ('opening', 'sale', 'sale-cancel', 'order', 'order-edit', 'order-cancel', 'manual')
  ),
  ref_type text check (ref_type in ('sale', 'order', 'manual', 'opening')),
  ref_id uuid,
  ref_code text,
  business_date date not null,
  at timestamptz not null default now(),
  created_by uuid references public.users(id) on delete set null
);

create index stock_movements_store_at_idx
  on public.stock_movements (store_id, at desc);
create index stock_movements_store_product_idx
  on public.stock_movements (store_id, product_id, at desc);
create index stock_movements_store_date_idx
  on public.stock_movements (store_id, business_date);

-- ---------------------------------------------------------------------------
-- Penjualan langsung
-- ---------------------------------------------------------------------------

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  code text not null,
  business_date date not null,
  at timestamptz not null default now(),
  total integer not null check (total >= 0),
  payment_method text not null check (payment_method in ('cash', 'transfer', 'qris')),
  status text not null default 'completed' check (status in ('completed', 'cancelled')),
  note text,
  cancelled_at timestamptz,
  client_request_id uuid,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (store_id, code),
  unique (id, store_id)
);

create unique index sales_client_request_id_key
  on public.sales (store_id, client_request_id)
  where client_request_id is not null;

create index sales_store_at_idx on public.sales (store_id, at desc);
create index sales_store_date_idx on public.sales (store_id, business_date);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  sale_id uuid not null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  category text not null,
  product_type text not null check (product_type in ('single', 'package')),
  unit text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0),
  unique (id, store_id),
  foreign key (sale_id, store_id)
    references public.sales(id, store_id) on delete cascade
);

create index sale_items_sale_idx on public.sale_items (sale_id);
create index sale_items_store_idx on public.sale_items (store_id);

create table public.sale_item_components (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  sale_item_id uuid not null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit text not null,
  quantity integer not null check (quantity > 0),
  foreign key (sale_item_id, store_id)
    references public.sale_items(id, store_id) on delete cascade
);

create index sale_item_components_item_idx
  on public.sale_item_components (sale_item_id);
create index sale_item_components_product_idx
  on public.sale_item_components (product_id);

-- ---------------------------------------------------------------------------
-- Pesanan
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  code text not null,
  customer_name text not null check (char_length(trim(customer_name)) >= 2),
  customer_phone text not null default '',
  created_at timestamptz not null default now(),
  scheduled_at timestamptz not null,
  business_date date not null,
  scheduled_date date not null,
  fulfillment text not null check (fulfillment in ('pickup', 'delivery')),
  address text not null default '',
  shipping_charged integer not null default 0 check (shipping_charged >= 0),
  courier_cost integer not null default 0 check (courier_cost >= 0),
  notes text not null default '',
  subtotal integer not null check (subtotal >= 0),
  total integer not null check (total >= 0),
  status text not null default 'new' check (status in ('new', 'ready', 'completed', 'cancelled')),
  completed_at timestamptz,
  cancelled_at timestamptz,
  client_request_id uuid,
  created_by uuid references public.users(id) on delete set null,
  unique (store_id, code),
  unique (id, store_id)
);

create unique index orders_client_request_id_key
  on public.orders (store_id, client_request_id)
  where client_request_id is not null;

create index orders_store_created_idx on public.orders (store_id, created_at desc);
create index orders_store_scheduled_idx on public.orders (store_id, scheduled_at);
create index orders_store_status_idx on public.orders (store_id, status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  order_id uuid not null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  category text not null,
  product_type text not null check (product_type in ('single', 'package')),
  unit text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0),
  unique (id, store_id),
  foreign key (order_id, store_id)
    references public.orders(id, store_id) on delete cascade
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_store_idx on public.order_items (store_id);

create table public.order_item_components (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  order_item_id uuid not null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit text not null,
  quantity integer not null check (quantity > 0),
  foreign key (order_item_id, store_id)
    references public.order_items(id, store_id) on delete cascade
);

create index order_item_components_item_idx
  on public.order_item_components (order_item_id);
create index order_item_components_product_idx
  on public.order_item_components (product_id);

create table public.order_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  order_id uuid not null,
  at timestamptz not null default now(),
  business_date date not null,
  amount integer not null check (amount > 0),
  method text not null check (method in ('cash', 'transfer', 'qris')),
  client_request_id uuid,
  created_by uuid references public.users(id) on delete set null,
  foreign key (order_id, store_id)
    references public.orders(id, store_id) on delete cascade
);

create unique index order_payments_client_request_id_key
  on public.order_payments (store_id, client_request_id)
  where client_request_id is not null;

create index order_payments_order_idx on public.order_payments (order_id);
create index order_payments_store_at_idx on public.order_payments (store_id, at);

create table public.order_returns (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  order_id uuid not null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit text not null,
  quantity integer not null check (quantity > 0),
  at timestamptz not null default now(),
  business_date date not null,
  foreign key (order_id, store_id)
    references public.orders(id, store_id) on delete cascade
);

create index order_returns_order_idx on public.order_returns (order_id);

-- ---------------------------------------------------------------------------
-- Biaya harian
-- ---------------------------------------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  date date not null,
  amount integer not null check (amount > 0),
  note text not null check (char_length(trim(note)) >= 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.users(id) on delete set null,
  client_request_id uuid
);

create unique index expenses_client_request_id_key
  on public.expenses (store_id, client_request_id)
  where client_request_id is not null;

create index expenses_store_date_idx on public.expenses (store_id, date desc);

-- ---------------------------------------------------------------------------
-- Penomoran kode harian
-- ---------------------------------------------------------------------------

create table public.code_counters (
  store_id uuid not null references public.stores(id) on delete cascade,
  kind text not null check (kind in ('sale', 'order')),
  business_date date not null,
  value integer not null default 0 check (value >= 0),
  primary key (store_id, kind, business_date)
);

-- ---------------------------------------------------------------------------
-- Trigger bantu
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create trigger stock_balances_set_updated_at
  before update on public.stock_balances
  for each row execute function public.set_updated_at();

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

create or replace function public.guard_product_store()
returns trigger
language plpgsql
as $$
begin
  if new.store_id is distinct from old.store_id then
    raise exception 'store_id produk tidak boleh berubah';
  end if;
  return new;
end;
$$;

create trigger products_guard_store
  before update on public.products
  for each row execute function public.guard_product_store();

create or replace function public.validate_product_component()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_package public.products%rowtype;
  v_component public.products%rowtype;
begin
  select * into v_package from public.products where id = new.package_id;
  select * into v_component from public.products where id = new.component_id;

  if v_package.id is null or v_component.id is null then
    raise exception 'Produk paket atau isi tidak ditemukan';
  end if;

  if v_package.type <> 'package' then
    raise exception 'Produk induk harus bertipe paket';
  end if;

  if v_component.type <> 'single' then
    raise exception 'Isi paket harus produk satuan';
  end if;

  if v_package.store_id <> v_component.store_id then
    raise exception 'Produk isi harus berasal dari toko yang sama';
  end if;

  return new;
end;
$$;

create trigger product_components_validate
  before insert or update on public.product_components
  for each row execute function public.validate_product_component();

create or replace function public.prevent_stock_movement_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'stock_movements bersifat append-only';
end;
$$;

create trigger stock_movements_append_only
  before update or delete on public.stock_movements
  for each row execute function public.prevent_stock_movement_mutation();

-- ---------------------------------------------------------------------------

-- RPC bisnis Dapoer Ajung.
-- Semua penulisan data dilakukan lewat fungsi SECURITY DEFINER di bawah ini.
-- Klien tidak pernah mengirim harga; server menghitung ulang dari katalog.
-- Setiap fungsi mengembalikan amplop JSONB:
--   sukses: { "ok": true, ... }
--   gagal : { "ok": false, "code": "...", "message": "...", "details": { ... } }
--
-- Catatan transaksi: bagian tulis dibungkus blok EXCEPTION. Jika terjadi
-- kegagalan tak terduga, seluruh perubahan di blok itu di-rollback dan klien
-- menerima kode SERVER, bukan data setengah jadi.

-- ---------------------------------------------------------------------------
-- Helper internal
-- ---------------------------------------------------------------------------

create or replace function public.business_date(p_at timestamptz default now())
returns date
language sql
stable
as $$
  select (p_at at time zone 'Asia/Makassar')::date;
$$;

create or replace function public.app_error(
  p_code text,
  p_message text,
  p_details jsonb default '{}'::jsonb
)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'ok', false,
    'code', p_code,
    'message', p_message,
    'details', coalesce(p_details, '{}'::jsonb)
  );
$$;

create or replace function public.current_store_id()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select store_id
  from public.store_members
  where user_id = current_setting('app.user_id', true)::uuid
  order by created_at asc
  limit 1;
$$;

-- Nomor urut harian atomik. Upsert mengunci baris counter sehingga dua
-- transaksi bersamaan tidak mendapat nomor yang sama.
create or replace function public.next_code(
  p_store uuid,
  p_kind text,
  p_date date
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_value integer;
  v_prefix text;
begin
  insert into public.code_counters (store_id, kind, business_date, value)
  values (p_store, p_kind, p_date, 1)
  on conflict (store_id, kind, business_date)
  do update set value = public.code_counters.value + 1
  returning value into v_value;

  v_prefix := case p_kind when 'sale' then 'TRX' when 'order' then 'PSN' else 'DOC' end;

  return v_prefix || '-' || to_char(p_date, 'YYMMDD') || '-' || lpad(v_value::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Serialisasi snapshot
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
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- Validasi item dan stok
-- ---------------------------------------------------------------------------

-- Mengubah input { productId, quantity } menjadi snapshot item lengkap.
-- Harga, kategori, satuan, dan isi paket diambil dari database.
create or replace function public.build_sale_items(p_store uuid, p_items jsonb)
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

    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'productId', v_product.id,
        'productName', v_product.name,
        'category', coalesce(v_category, ''),
        'productType', v_product.type,
        'unit', v_product.unit,
        'unitPrice', v_product.price,
        'quantity', v_qty,
        'lineTotal', v_product.price * v_qty,
        'components', v_components
      )
    );
  end loop;

  return jsonb_build_object('ok', true, 'items', v_items);
end;
$$;

create or replace function public.requirements_from_items(p_items jsonb)
returns jsonb
language sql
immutable
as $$
  select coalesce(jsonb_object_agg(product_id, total), '{}'::jsonb)
  from (
    select
      (c ->> 'productId')::uuid as product_id,
      sum((c ->> 'quantity')::integer)::integer as total
    from jsonb_array_elements(p_items) as item,
         jsonb_array_elements(item -> 'components') as c
    group by 1
  ) s;
$$;

-- Mengunci baris stok sesuai urutan id, lalu mengembalikan daftar kekurangan.
-- NULL berarti stok cukup. Kunci dilepas saat transaksi selesai.
create or replace function public.check_stock(
  p_store uuid,
  p_requirements jsonb,
  p_extra jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_pid uuid;
  v_needed integer;
  v_available integer;
  v_extra integer;
  v_name text;
  v_unit text;
  v_shortages jsonb := '[]'::jsonb;
begin
  for v_pid, v_needed in
    select key::uuid, value::integer
    from jsonb_each_text(p_requirements)
    order by key
  loop
    select quantity into v_available
    from public.stock_balances
    where product_id = v_pid and store_id = p_store
    for update;

    if not found then
      select name, unit into v_name, v_unit from public.products where id = v_pid;
      v_shortages := v_shortages || jsonb_build_array(
        jsonb_build_object(
          'productId', v_pid,
          'productName', coalesce(v_name, 'Produk'),
          'unit', coalesce(v_unit, 'buah'),
          'needed', v_needed,
          'available', 0
        )
      );
    else
      v_extra := coalesce((p_extra ->> v_pid::text)::integer, 0);

      if v_needed > v_available + v_extra then
        select name, unit into v_name, v_unit from public.products where id = v_pid;
        v_shortages := v_shortages || jsonb_build_array(
          jsonb_build_object(
            'productId', v_pid,
            'productName', coalesce(v_name, 'Produk'),
            'unit', coalesce(v_unit, 'buah'),
            'needed', v_needed,
            'available', v_available + v_extra
          )
        );
      end if;
    end if;
  end loop;

  if jsonb_array_length(v_shortages) > 0 then
    return v_shortages;
  end if;

  return null;
end;
$$;

-- Menerapkan delta stok (positif menambah, negatif mengurangi), menulis ledger.
create or replace function public.apply_stock_deltas(
  p_store uuid,
  p_deltas jsonb,
  p_reason text,
  p_source text,
  p_ref_type text,
  p_ref_id uuid,
  p_ref_code text,
  p_date date
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_pid uuid;
  v_delta integer;
  v_quantity integer;
  v_name text;
  v_unit text;
begin
  for v_pid, v_delta in
    select key::uuid, value::integer
    from jsonb_each_text(p_deltas)
    where value::integer <> 0
    order by key
  loop
    select quantity into v_quantity
    from public.stock_balances
    where product_id = v_pid and store_id = p_store
    for update;

    if not found then
      return public.app_error('CONFLICT', 'Data stok produk tidak ditemukan.');
    end if;

    if v_quantity + v_delta < 0 then
      return public.app_error('CONFLICT', 'Stok tidak boleh kurang dari nol.');
    end if;

    update public.stock_balances
    set quantity = v_quantity + v_delta
    where product_id = v_pid;

    select name, unit into v_name, v_unit
    from public.products
    where id = v_pid;

    insert into public.stock_movements (
      store_id, product_id, product_name, unit, delta, reason,
      source, ref_type, ref_id, ref_code, business_date, created_by
    )
    values (
      p_store, v_pid, coalesce(v_name, 'Produk'), coalesce(v_unit, 'buah'),
      v_delta, p_reason, p_source, p_ref_type, p_ref_id, p_ref_code,
      p_date, current_setting('app.user_id', true)::uuid
    );
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Pembacaan
-- ---------------------------------------------------------------------------

create or replace function public.get_my_store()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_name text;
  v_role text;
begin
  v_store := public.current_store_id();

  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  select name into v_name from public.stores where id = v_store;
  select role into v_role
  from public.store_members
  where store_id = v_store and user_id = current_setting('app.user_id', true)::uuid;

  return jsonb_build_object(
    'ok', true,
    'storeId', v_store,
    'storeName', v_name,
    'role', v_role
  );
end;
$$;

create or replace function public.get_store_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
begin
  v_store := public.current_store_id();

  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Penjualan
-- ---------------------------------------------------------------------------

create or replace function public.create_sale(
  p_items jsonb,
  p_payment_method text,
  p_note text default null,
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
  v_sale_id uuid;
  v_item jsonb;
  v_comp jsonb;
  v_item_id uuid;
  v_total integer;
  v_delta jsonb;
  v_existing uuid;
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

  v_res := public.build_sale_items(v_store, p_items);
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

  begin
    v_date := public.business_date();
    v_code := public.next_code(v_store, 'sale', v_date);

    insert into public.sales (
      store_id, code, business_date, total, payment_method, status,
      note, client_request_id, created_by
    )
    values (
      v_store, v_code, v_date, v_total, p_payment_method, 'completed',
      nullif(trim(coalesce(p_note, '')), ''), p_client_request_id, current_setting('app.user_id', true)::uuid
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

create or replace function public.cancel_sale(p_sale_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_sale public.sales%rowtype;
  v_requirements jsonb;
  v_res jsonb;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  select * into v_sale
  from public.sales
  where id = p_sale_id and store_id = v_store
  for update;

  if not found then
    return public.app_error('NOT_FOUND', 'Transaksi tidak ditemukan.');
  end if;

  if v_sale.status = 'cancelled' then
    return public.app_error('CONFLICT', 'Transaksi ini sudah dibatalkan.');
  end if;

  select coalesce(jsonb_object_agg(product_id, total), '{}'::jsonb)
  into v_requirements
  from (
    select sc.product_id, sum(sc.quantity)::integer as total
    from public.sale_item_components sc
    join public.sale_items si on si.id = sc.sale_item_id
    where si.sale_id = p_sale_id
    group by sc.product_id
  ) s;

  begin
    v_res := public.apply_stock_deltas(
      v_store, v_requirements, 'Pembatalan penjualan', 'sale-cancel', 'sale',
      p_sale_id, v_sale.code, public.business_date()
    );

    if (v_res ->> 'ok')::boolean is not true then
      raise exception 'Gagal mengembalikan stok: %', v_res ->> 'message';
    end if;

    update public.sales
    set status = 'cancelled', cancelled_at = now()
    where id = p_sale_id;
  exception when others then
    return public.app_error('SERVER', 'Pembatalan penjualan gagal disimpan. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Pesanan
-- ---------------------------------------------------------------------------

-- Memvalidasi payload pesanan dan mengembalikan field yang sudah dinormalisasi.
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

  v_res := public.build_sale_items(p_store, p_input -> 'items');
  if (v_res ->> 'ok')::boolean is not true then
    return v_res;
  end if;
  v_items := v_res -> 'items';

  select coalesce(sum((i ->> 'lineTotal')::integer), 0)
  into v_subtotal
  from jsonb_array_elements(v_items) as i;

  v_total := v_subtotal + v_shipping;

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
      status, client_request_id, created_by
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
      'new', p_client_request_id, current_setting('app.user_id', true)::uuid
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
        total = (v_res ->> 'total')::integer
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

create or replace function public.set_order_status(
  p_order_id uuid,
  p_status text,
  p_returned_items jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_order public.orders%rowtype;
  v_ordered jsonb;
  v_returns jsonb := '{}'::jsonb;
  v_pid uuid;
  v_ordered_qty integer;
  v_requested integer;
  v_safe integer;
  v_name text;
  v_unit text;
  v_res jsonb;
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

  if v_order.status = p_status then
    return jsonb_build_object(
      'ok', true,
      'store', public.get_store_snapshot_internal(v_store)
    );
  end if;

  if not (
    (v_order.status = 'new' and p_status in ('ready', 'completed', 'cancelled'))
    or (v_order.status = 'ready' and p_status in ('completed', 'cancelled'))
  ) then
    return public.app_error(
      'CONFLICT',
      'Status pesanan tidak dapat diubah dari ' || v_order.status || ' ke ' || p_status || '.'
    );
  end if;

  if p_status = 'cancelled' then
    select coalesce(jsonb_object_agg(product_id, total), '{}'::jsonb)
    into v_ordered
    from (
      select oc.product_id, sum(oc.quantity)::integer as total
      from public.order_item_components oc
      join public.order_items oi on oi.id = oc.order_item_id
      where oi.order_id = p_order_id
      group by oc.product_id
    ) s;

    begin
      for v_pid, v_ordered_qty in
        select key::uuid, value::integer from jsonb_each_text(v_ordered) order by key
      loop
        if p_returned_items is not null and jsonb_typeof(p_returned_items) = 'object' then
          v_requested := coalesce((p_returned_items ->> v_pid::text)::integer, 0);
        else
          v_requested := v_ordered_qty;
        end if;

        v_safe := greatest(0, least(v_ordered_qty, v_requested));

        if v_safe > 0 then
          v_returns := v_returns || jsonb_build_object(v_pid::text, v_safe);

          select name, unit into v_name, v_unit
          from public.products where id = v_pid;

          insert into public.order_returns (
            store_id, order_id, product_id, product_name, unit, quantity, business_date
          )
          values (
            v_store, p_order_id, v_pid,
            coalesce(v_name, 'Produk'), coalesce(v_unit, 'buah'),
            v_safe, public.business_date()
          );
        end if;
      end loop;

      v_res := public.apply_stock_deltas(
        v_store, v_returns, 'Pembatalan pesanan', 'order-cancel', 'order',
        p_order_id, v_order.code, public.business_date()
      );

      if (v_res ->> 'ok')::boolean is not true then
        raise exception 'Gagal mengembalikan stok: %', v_res ->> 'message';
      end if;

      update public.orders
      set status = 'cancelled', cancelled_at = now()
      where id = p_order_id;
    exception when others then
      return public.app_error('SERVER', 'Pembatalan pesanan gagal disimpan. Silakan coba lagi.');
    end;
  elsif p_status = 'completed' then
    update public.orders
    set status = 'completed', completed_at = now()
    where id = p_order_id;
  else
    update public.orders
    set status = p_status
    where id = p_order_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

create or replace function public.add_order_payment(
  p_order_id uuid,
  p_amount integer,
  p_method text,
  p_client_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_order public.orders%rowtype;
  v_paid integer;
  v_existing uuid;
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

  if v_order.status = 'cancelled' then
    return public.app_error('CONFLICT', 'Pesanan yang dibatalkan tidak menerima pembayaran.');
  end if;

  if p_method not in ('cash', 'transfer', 'qris') then
    return public.app_error('VALIDATION', 'Metode pembayaran tidak valid.');
  end if;

  if p_amount is null or p_amount <= 0 then
    return public.app_error('VALIDATION', 'Jumlah pembayaran harus lebih dari nol.');
  end if;

  if p_client_request_id is not null then
    select id into v_existing
    from public.order_payments
    where store_id = v_store and client_request_id = p_client_request_id;

    if v_existing is not null then
      return jsonb_build_object(
        'ok', true,
        'idempotent', true,
        'store', public.get_store_snapshot_internal(v_store)
      );
    end if;
  end if;

  select coalesce(sum(amount), 0) into v_paid
  from public.order_payments
  where order_id = p_order_id;

  if v_paid + p_amount > v_order.total then
    return public.app_error('VALIDATION', 'Jumlah pembayaran melebihi sisa tagihan.');
  end if;

  insert into public.order_payments (
    store_id, order_id, business_date, amount, method,
    client_request_id, created_by
  )
  values (
    v_store, p_order_id, public.business_date(), p_amount, p_method,
    p_client_request_id, current_setting('app.user_id', true)::uuid
  );

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Stok
-- ---------------------------------------------------------------------------

create or replace function public.adjust_stock(
  p_product_id uuid,
  p_mode text,
  p_amount integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_product public.products%rowtype;
  v_current integer;
  v_amount integer;
  v_delta integer;
  v_reason text;
  v_res jsonb;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and store_id = v_store;

  if not found then
    return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
  end if;

  if v_product.type <> 'single' then
    return public.app_error('VALIDATION', 'Stok hanya dapat disesuaikan untuk produk satuan.');
  end if;

  if p_amount is null or p_amount < 0 then
    return public.app_error('VALIDATION', 'Jumlah stok tidak valid.');
  end if;

  v_reason := trim(coalesce(p_reason, ''));
  if char_length(v_reason) < 3 then
    return public.app_error('VALIDATION', 'Alasan penyesuaian wajib diisi.');
  end if;

  if p_mode is null or p_mode not in ('add', 'remove', 'set') then
    return public.app_error('VALIDATION', 'Mode penyesuaian stok tidak valid.');
  end if;

  select quantity into v_current
  from public.stock_balances
  where product_id = p_product_id and store_id = v_store
  for update;

  if not found then
    return public.app_error('CONFLICT', 'Data stok produk tidak ditemukan.');
  end if;

  v_amount := floor(p_amount)::integer;
  v_delta := case p_mode
    when 'add' then v_amount
    when 'remove' then -v_amount
    else v_amount - v_current
  end;

  if v_current + v_delta < 0 then
    return public.app_error('VALIDATION', 'Stok tidak boleh kurang dari nol.');
  end if;

  if v_delta = 0 then
    return jsonb_build_object(
      'ok', true,
      'store', public.get_store_snapshot_internal(v_store)
    );
  end if;

  begin
    v_res := public.apply_stock_deltas(
      v_store,
      jsonb_build_object(p_product_id::text, v_delta),
      v_reason, 'manual', 'manual', null, null,
      public.business_date()
    );

    if (v_res ->> 'ok')::boolean is not true then
      raise exception 'Gagal menyesuaikan stok: %', v_res ->> 'message';
    end if;
  exception when others then
    return public.app_error('SERVER', 'Penyesuaian stok gagal disimpan. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Produk
-- ---------------------------------------------------------------------------

create or replace function public.save_product(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_id uuid;
  v_product public.products%rowtype;
  v_name text;
  v_category text;
  v_category_id uuid;
  v_type text;
  v_unit text;
  v_price integer;
  v_description text;
  v_active boolean;
  v_components jsonb;
  v_comp jsonb;
  v_comp_id uuid;
  v_comp_qty integer;
  v_seen uuid[] := '{}';
  v_used boolean := false;
  v_stock integer := 0;
  v_dep text;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    return public.app_error('VALIDATION', 'Data produk tidak valid.');
  end if;

  v_name := trim(coalesce(p_input ->> 'name', ''));
  v_category := trim(coalesce(p_input ->> 'category', ''));
  v_type := coalesce(p_input ->> 'type', '');
  v_unit := trim(coalesce(p_input ->> 'unit', ''));
  v_description := trim(coalesce(p_input ->> 'description', ''));
  v_components := coalesce(p_input -> 'components', '[]'::jsonb);

  begin
    v_id := (p_input ->> 'id')::uuid;
    v_active := coalesce((p_input ->> 'active')::boolean, true);
    v_price := round(coalesce((p_input ->> 'price')::numeric, 0))::integer;
  exception when others then
    return public.app_error('VALIDATION', 'Harga, status, atau id produk tidak valid.');
  end;

  if char_length(v_name) < 2 then
    return public.app_error('VALIDATION', 'Nama produk wajib diisi.');
  end if;

  if char_length(v_category) < 2 then
    return public.app_error('VALIDATION', 'Kategori produk wajib diisi.');
  end if;

  if v_price is null or v_price <= 0 then
    return public.app_error('VALIDATION', 'Harga jual harus lebih dari nol.');
  end if;

  if v_type not in ('single', 'package') then
    return public.app_error('VALIDATION', 'Tipe produk tidak valid.');
  end if;

  if v_type = 'single' and char_length(v_unit) < 1 then
    return public.app_error('VALIDATION', 'Satuan stok wajib diisi.');
  end if;

  if v_type = 'package' then
    v_unit := 'paket';
  end if;

  if v_id is not null then
    select * into v_product
    from public.products
    where id = v_id and store_id = v_store
    for update;

    if not found then
      return public.app_error('NOT_FOUND', 'Produk tidak ditemukan.');
    end if;

    select exists (
      select 1 from public.sale_items where product_id = v_id
      union all
      select 1 from public.order_items where product_id = v_id
    ) into v_used;

    select quantity into v_stock
    from public.stock_balances
    where product_id = v_id;

    if not v_used and coalesce(v_stock, 0) > 0 then
      v_used := true;
    end if;

    if v_used and (v_product.type <> v_type or v_product.unit <> v_unit) then
      return public.app_error(
        'CONFLICT',
        'Tipe dan satuan produk yang sudah dipakai tidak dapat diubah.'
      );
    end if;
  end if;

  if exists (
    select 1 from public.products
    where store_id = v_store
      and lower(name) = lower(v_name)
      and (v_id is null or id <> v_id)
  ) then
    return public.app_error('CONFLICT', 'Nama produk sudah dipakai.');
  end if;

  if v_type = 'package' then
    if v_components is null or jsonb_typeof(v_components) <> 'array' or jsonb_array_length(v_components) = 0 then
      return public.app_error('VALIDATION', 'Paket harus memiliki minimal satu produk isi.');
    end if;

    v_seen := '{}';

    for v_comp in select * from jsonb_array_elements(v_components) loop
      begin
        v_comp_id := (v_comp ->> 'productId')::uuid;
        v_comp_qty := (v_comp ->> 'quantity')::integer;
      exception when others then
        return public.app_error('VALIDATION', 'Data isi paket tidak valid.');
      end;

      if v_comp_id = v_id then
        return public.app_error('VALIDATION', 'Paket tidak boleh berisi dirinya sendiri.');
      end if;

      if v_comp_id = any(v_seen) then
        return public.app_error('VALIDATION', 'Produk isi paket tidak boleh duplikat.');
      end if;

      if v_comp_qty is null or v_comp_qty < 1 then
        return public.app_error('VALIDATION', 'Jumlah isi paket harus minimal 1.');
      end if;

      if not exists (
        select 1 from public.products
        where id = v_comp_id and store_id = v_store
          and type = 'single' and active = true
      ) then
        return public.app_error('VALIDATION', 'Isi paket harus produk satuan yang aktif.');
      end if;

      v_seen := array_append(v_seen, v_comp_id);
    end loop;
  end if;

  if v_id is not null and v_type = 'single' and v_active = false then
    select p.name into v_dep
    from public.products p
    where p.store_id = v_store
      and p.type = 'package'
      and p.active = true
      and exists (
        select 1 from public.product_components pc
        where pc.package_id = p.id and pc.component_id = v_id
      )
    limit 1;

    if v_dep is not null then
      return public.app_error(
        'VALIDATION',
        'Nonaktifkan paket "' || v_dep || '" dulu sebelum menonaktifkan produk ini.'
      );
    end if;
  end if;

  begin
    select id into v_category_id
    from public.categories
    where store_id = v_store and lower(name) = lower(v_category);

    if v_category_id is null then
      insert into public.categories (store_id, name)
      values (v_store, v_category)
      returning id into v_category_id;
    end if;

    if v_id is null then
      insert into public.products (
        store_id, category_id, name, type, unit, price, description, active
      )
      values (
        v_store, v_category_id, v_name, v_type, v_unit, v_price, v_description, v_active
      )
      returning id into v_id;
    else
      update public.products
      set category_id = v_category_id,
          name = v_name,
          type = v_type,
          unit = v_unit,
          price = v_price,
          description = v_description,
          active = v_active
      where id = v_id and store_id = v_store;
    end if;

    delete from public.product_components where package_id = v_id;

    if v_type = 'package' then
      for v_comp in select * from jsonb_array_elements(v_components) loop
        insert into public.product_components (package_id, component_id, quantity)
        values (
          v_id,
          (v_comp ->> 'productId')::uuid,
          (v_comp ->> 'quantity')::integer
        );
      end loop;

      delete from public.stock_balances where product_id = v_id;
    else
      insert into public.stock_balances (product_id, store_id, quantity)
      values (v_id, v_store, 0)
      on conflict (product_id) do nothing;
    end if;
  exception when others then
    return public.app_error('SERVER', 'Produk gagal disimpan. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Biaya
-- ---------------------------------------------------------------------------

create or replace function public.save_expense(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_id uuid;
  v_date date;
  v_amount integer;
  v_note text;
  v_exists boolean;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    return public.app_error('VALIDATION', 'Data biaya tidak valid.');
  end if;

  v_note := trim(coalesce(p_input ->> 'note', ''));

  begin
    v_id := (p_input ->> 'id')::uuid;
    v_date := (p_input ->> 'date')::date;
    v_amount := round(coalesce((p_input ->> 'amount')::numeric, 0))::integer;
  exception when others then
    return public.app_error('VALIDATION', 'Tanggal atau jumlah biaya tidak valid.');
  end;

  if v_date is null then
    return public.app_error('VALIDATION', 'Tanggal biaya wajib diisi.');
  end if;

  if v_amount is null or v_amount <= 0 then
    return public.app_error('VALIDATION', 'Jumlah biaya harus lebih dari nol.');
  end if;

  if char_length(v_note) < 2 then
    return public.app_error('VALIDATION', 'Keterangan biaya wajib diisi.');
  end if;

  if v_id is not null then
    select exists (
      select 1 from public.expenses where id = v_id and store_id = v_store
    ) into v_exists;

    if not v_exists then
      return public.app_error('NOT_FOUND', 'Biaya tidak ditemukan.');
    end if;

    update public.expenses
    set date = v_date, amount = v_amount, note = v_note
    where id = v_id and store_id = v_store;
  else
    insert into public.expenses (store_id, date, amount, note, created_by)
    values (v_store, v_date, v_amount, v_note, current_setting('app.user_id', true)::uuid);
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

create or replace function public.delete_expense(p_expense_id uuid)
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
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  delete from public.expenses
  where id = p_expense_id and store_id = v_store;

  if not found then
    return public.app_error('NOT_FOUND', 'Biaya tidak ditemukan.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Reset data (dipakai hanya dari route development)
-- ---------------------------------------------------------------------------

create or replace function public.reset_demo_data()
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
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  begin
    delete from public.sales where store_id = v_store;
    delete from public.orders where store_id = v_store;
    delete from public.expenses where store_id = v_store;
    delete from public.code_counters where store_id = v_store;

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

-- ---------------------------------------------------------------------------

create or replace function public.prevent_stock_movement_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;

  raise exception 'stock_movements bersifat append-only';
end;
$$;

create or replace function public.reset_demo_data()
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
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  begin
    delete from public.sales where store_id = v_store;
    delete from public.orders where store_id = v_store;
    delete from public.expenses where store_id = v_store;
    delete from public.code_counters where store_id = v_store;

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


drop function if exists public.reset_demo_data();

create function public.reset_demo_data(p_store_id uuid default null)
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



create or replace function public.save_expense(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_id uuid;
  v_date date;
  v_amount integer;
  v_note text;
  v_exists boolean;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    return public.app_error('VALIDATION', 'Data biaya tidak valid.');
  end if;

  v_note := trim(coalesce(p_input ->> 'note', ''));

  begin
    v_id := (p_input ->> 'id')::uuid;
    v_date := (p_input ->> 'date')::date;
    v_amount := round(coalesce((p_input ->> 'amount')::numeric, 0))::integer;
  exception when others then
    return public.app_error('VALIDATION', 'Tanggal atau jumlah biaya tidak valid.');
  end;

  if v_date is null then
    return public.app_error('VALIDATION', 'Tanggal biaya wajib diisi.');
  end if;

  if v_date > (now() at time zone 'Asia/Makassar')::date then
    return public.app_error('VALIDATION', 'Tanggal biaya tidak boleh melewati hari ini.');
  end if;

  if v_amount is null or v_amount <= 0 then
    return public.app_error('VALIDATION', 'Jumlah biaya harus lebih dari nol.');
  end if;

  if char_length(v_note) < 2 then
    return public.app_error('VALIDATION', 'Keterangan biaya wajib diisi.');
  end if;

  if v_id is not null then
    select exists (
      select 1 from public.expenses where id = v_id and store_id = v_store
    ) into v_exists;

    if not v_exists then
      return public.app_error('NOT_FOUND', 'Biaya tidak ditemukan.');
    end if;

    update public.expenses
    set date = v_date, amount = v_amount, note = v_note
    where id = v_id and store_id = v_store;
  else
    insert into public.expenses (store_id, date, amount, note, created_by)
    values (v_store, v_date, v_amount, v_note, current_setting('app.user_id', true)::uuid);
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;
