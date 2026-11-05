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
  user_id uuid not null references auth.users(id) on delete cascade,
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
  created_by uuid references auth.users(id) on delete set null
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
  created_by uuid references auth.users(id) on delete set null,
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
  created_by uuid references auth.users(id) on delete set null,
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
  created_by uuid references auth.users(id) on delete set null,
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
  created_by uuid references auth.users(id) on delete set null,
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
-- RLS
-- ---------------------------------------------------------------------------

create or replace function public.is_store_member(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1
    from public.store_members
    where store_id = p_store_id
      and user_id = auth.uid()
  );
$$;

alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_components enable row level security;
alter table public.stock_balances enable row level security;
alter table public.stock_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_item_components enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_components enable row level security;
alter table public.order_payments enable row level security;
alter table public.order_returns enable row level security;
alter table public.expenses enable row level security;
alter table public.code_counters enable row level security;

create policy "members read their stores"
  on public.stores for select to authenticated
  using ((select public.is_store_member(id)));

create policy "members read store members"
  on public.store_members for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read categories"
  on public.categories for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read products"
  on public.products for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read product components"
  on public.product_components for select to authenticated
  using (
    exists (
      select 1 from public.products p
      where p.id = package_id
        and (select public.is_store_member(p.store_id))
    )
  );

create policy "members read stock balances"
  on public.stock_balances for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read stock movements"
  on public.stock_movements for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read sales"
  on public.sales for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read sale items"
  on public.sale_items for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read sale item components"
  on public.sale_item_components for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read orders"
  on public.orders for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read order items"
  on public.order_items for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read order item components"
  on public.order_item_components for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read order payments"
  on public.order_payments for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read order returns"
  on public.order_returns for select to authenticated
  using ((select public.is_store_member(store_id)));

create policy "members read expenses"
  on public.expenses for select to authenticated
  using ((select public.is_store_member(store_id)));

-- ---------------------------------------------------------------------------
-- Grant: hanya baca langsung; semua penulisan lewat RPC.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;

grant usage on schema public to authenticated;

grant select on public.stores,
  public.store_members,
  public.categories,
  public.products,
  public.product_components,
  public.stock_balances,
  public.stock_movements,
  public.sales,
  public.sale_items,
  public.sale_item_components,
  public.orders,
  public.order_items,
  public.order_item_components,
  public.order_payments,
  public.order_returns,
  public.expenses
to authenticated;

grant execute on function public.is_store_member(uuid) to authenticated;
