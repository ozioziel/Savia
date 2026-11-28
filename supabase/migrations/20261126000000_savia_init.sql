-- Savia · esquema inicial (Supabase Postgres)
--
-- Escrituras: solo la API (NestJS) con un rol de servidor que omite RLS. Por eso las políticas de
-- abajo son de LECTURA para la sesión del usuario (cliente Supabase, Realtime) y nunca permiten
-- insertar, actualizar ni borrar desde el navegador. La API no confía en RLS: valida identidad,
-- rol, propiedad, estados y montos con las reglas de @savia/domain.
--
-- Importes en unidades mínimas (centavos de USD) como bigint. Textos bilingües como jsonb {es, en}.
-- Nada personal se guarda on-chain; aquí solo vive lo necesario para operar.

do $$ begin
  create type public.savia_role as enum ('emprendedor', 'proveedor');
exception when duplicate_object then null; end $$;

-- ─────────── Perfiles ───────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.savia_role not null,
  display_name text check (char_length(display_name) between 1 and 80),
  -- Nombre comercial público del proveedor (aparece en ofertas y pedidos).
  supplier_name text unique check (char_length(supplier_name) between 2 and 80),
  wallet_address text check (wallet_address ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  created_at timestamptz not null default now(),
  constraint proveedor_con_nombre check (role <> 'proveedor' or supplier_name is not null)
);

-- Nombre comercial del usuario de la sesión (para políticas del lado proveedor).
create or replace function public.current_supplier_name() returns text
language sql stable security definer set search_path = public as $$
  select supplier_name from public.profiles where id = auth.uid()
$$;

-- ─────────── Negocios, bóvedas y plan ───────────
create table if not exists public.businesses (
  id text primary key check (id ~ '^[a-z0-9-]{3,64}$'),
  -- auth.uid() como texto; las cuentas demo usan 'demo-emprendedor'.
  owner_id text not null,
  name text not null check (char_length(name) between 1 and 80),
  kind jsonb not null,
  scene text not null check (scene in ('cafe', 'pabellon')),
  style text check (style in ('machiya', 'chaya', 'kura')),
  city text not null check (char_length(city) <= 120),
  currency text not null default 'USD' check (currency = 'USD'),
  goal_minor bigint not null check (goal_minor >= 0),
  created_at timestamptz not null default now()
);
create index if not exists businesses_owner_idx on public.businesses (owner_id);

create table if not exists public.vaults (
  business_id text primary key references public.businesses (id) on delete cascade,
  deposited_minor bigint not null default 0 check (deposited_minor >= 0),
  withdrawn_minor bigint not null default 0 check (withdrawn_minor >= 0),
  available_minor bigint not null default 0 check (available_minor >= 0),
  reserved_minor bigint not null default 0 check (reserved_minor >= 0),
  spent_minor bigint not null default 0 check (spent_minor >= 0),
  -- Invariante contable: lo depositado neto está disponible, retenido en escrow o gastado.
  constraint boveda_cuadrada check (deposited_minor - withdrawn_minor = available_minor + reserved_minor + spent_minor)
);

create table if not exists public.levels (
  id text primary key,
  business_id text not null references public.businesses (id) on delete cascade,
  idx integer not null check (idx between 1 and 20),
  title jsonb not null,
  target_minor bigint not null check (target_minor >= 0),
  can_start_selling boolean not null default false,
  unique (business_id, idx)
);

create table if not exists public.plan_items (
  id text primary key,
  business_id text not null references public.businesses (id) on delete cascade,
  level_id text not null references public.levels (id) on delete cascade,
  position integer not null default 0,
  name jsonb not null,
  price_minor bigint not null check (price_minor >= 0),
  state text not null check (state in ('ahorrando', 'listo', 'en_camino', 'adquirido', 'registrado')),
  asset text check (asset in ('utensilios', 'cafetera', 'molino', 'estantes', 'mesas')),
  order_id text,
  chosen_offer_id text,
  external_minor bigint check (external_minor > 0)
);
create index if not exists plan_items_business_idx on public.plan_items (business_id);

-- ─────────── Mercado ───────────
create table if not exists public.offers (
  id text primary key,
  item_id text not null default '',
  -- web: resultado de internet sin verificar · savia: proveedor de Savia · manual: añadido por la persona.
  source text not null check (source in ('web', 'savia', 'manual')),
  title jsonb not null,
  seller text not null,
  price_minor bigint check (price_minor >= 0),
  currency text not null,
  url text check (url is null or url ~ '^https?://'),
  location text,
  availability jsonb,
  observed_at timestamptz not null,
  example boolean not null default false
);
create index if not exists offers_item_idx on public.offers (item_id);

create table if not exists public.opportunities (
  id text primary key,
  business_id text references public.businesses (id) on delete cascade,
  item_id text,
  need jsonb not null,
  category jsonb not null,
  quantity integer not null check (quantity > 0),
  region text not null,
  milestone jsonb not null,
  requests integer not null default 1 check (requests >= 0),
  offered boolean not null default false,
  created_at timestamptz not null default now()
);

-- ─────────── Conversaciones ───────────
create table if not exists public.conversations (
  id text primary key,
  business_id text not null references public.businesses (id) on delete cascade,
  item_id text not null,
  seller text not null,
  topic jsonb not null,
  unread integer not null default 0 check (unread >= 0),
  unread_prov integer not null default 0 check (unread_prov >= 0),
  created_at timestamptz not null default now()
);
create index if not exists conversations_seller_idx on public.conversations (seller);

create table if not exists public.messages (
  id text primary key,
  conversation_id text not null references public.conversations (id) on delete cascade,
  position integer not null,
  sender text not null check (sender in ('yo', 'otro', 'sistema')),
  body jsonb,
  offer jsonb,
  event jsonb,
  at timestamptz not null,
  unique (conversation_id, position)
);

-- ─────────── Pedidos y pago protegido ───────────
create table if not exists public.orders (
  id text primary key,
  business_id text not null references public.businesses (id) on delete cascade,
  item_id text not null,
  seller text not null,
  amount_minor bigint not null check (amount_minor > 0),
  state text not null check (state in ('pendiente_fondos', 'financiada', 'enviada', 'liberada', 'cancelada', 'reembolsada', 'en_disputa')),
  -- Una firma on-chain solo puede respaldar un pedido.
  fund_sig text unique,
  release_sig text unique,
  ship_ref text check (char_length(ship_ref) <= 80),
  buyer_wallet text check (buyer_wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  updated_at timestamptz not null default now()
);
create index if not exists orders_seller_idx on public.orders (seller);
-- Un solo pedido activo por objeto (evita doble pago).
create unique index if not exists orders_un_activo on public.orders (business_id, item_id) where state in ('financiada', 'enviada');

-- Firmas ya usadas por la API (anti-repetición entre acciones).
create table if not exists public.used_signatures (
  signature text primary key,
  action text not null,
  user_id text not null,
  created_at timestamptz not null default now()
);

-- ─────────── Avisos ───────────
create table if not exists public.notices (
  id text primary key,
  to_role public.savia_role,
  seller text,
  to_user text,
  body jsonb not null,
  at timestamptz not null,
  read boolean not null default false,
  href text not null check (href ~ '^/')
);
create index if not exists notices_user_idx on public.notices (to_user);

-- ─────────── IA: trabajos y cuotas ───────────
create table if not exists public.ai_usage (
  user_id text not null,
  day date not null,
  plans integer not null default 0 check (plans >= 0),
  primary key (user_id, day)
);

-- ─────────── RLS: lectura propia; escrituras solo por la API ───────────
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.vaults enable row level security;
alter table public.levels enable row level security;
alter table public.plan_items enable row level security;
alter table public.offers enable row level security;
alter table public.opportunities enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.orders enable row level security;
alter table public.used_signatures enable row level security;
alter table public.notices enable row level security;
alter table public.ai_usage enable row level security;

revoke insert, update, delete on all tables in schema public from anon, authenticated;
revoke all on public.used_signatures, public.ai_usage from anon, authenticated;

-- Perfil: cada persona lee el suyo.
drop policy if exists perfil_propio on public.profiles;
create policy perfil_propio on public.profiles for select to authenticated using (id = auth.uid());

-- Negocio y lo que cuelga de él: solo su dueño. El proveedor nunca lee bóvedas.
drop policy if exists negocio_dueno on public.businesses;
create policy negocio_dueno on public.businesses for select to authenticated using (owner_id = auth.uid()::text);

drop policy if exists boveda_dueno on public.vaults;
create policy boveda_dueno on public.vaults for select to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()::text));

drop policy if exists nivel_dueno on public.levels;
create policy nivel_dueno on public.levels for select to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()::text));

drop policy if exists objeto_dueno on public.plan_items;
create policy objeto_dueno on public.plan_items for select to authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()::text));

-- Ofertas: el catálogo de proveedores de Savia es público para usuarios; la investigación, solo del dueño.
drop policy if exists oferta_visible on public.offers;
create policy oferta_visible on public.offers for select to authenticated
  using (source = 'savia' or exists (
    select 1 from public.plan_items i join public.businesses b on b.id = i.business_id
    where i.id = item_id and b.owner_id = auth.uid()::text));

-- Oportunidades: necesidades compartidas a propósito; las ve cualquier usuario autenticado
-- (sin saldos ni datos personales: solo necesidad, región y nivel).
drop policy if exists oportunidad_visible on public.opportunities;
create policy oportunidad_visible on public.opportunities for select to authenticated using (true);

-- Conversaciones y mensajes: solo sus dos partes.
drop policy if exists conversacion_partes on public.conversations;
create policy conversacion_partes on public.conversations for select to authenticated
  using (seller = public.current_supplier_name()
    or exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()::text));

drop policy if exists mensaje_partes on public.messages;
create policy mensaje_partes on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id and (
    c.seller = public.current_supplier_name()
    or exists (select 1 from public.businesses b where b.id = c.business_id and b.owner_id = auth.uid()::text))));

-- Pedidos: el comprador (dueño del negocio) y el vendedor.
drop policy if exists pedido_partes on public.orders;
create policy pedido_partes on public.orders for select to authenticated
  using (seller = public.current_supplier_name()
    or exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()::text));

-- Avisos: los dirigidos a la persona o, si es proveedor, a su nombre comercial.
drop policy if exists aviso_propio on public.notices;
create policy aviso_propio on public.notices for select to authenticated
  using (to_user = auth.uid()::text
    or (to_role = 'proveedor' and (seller is null or seller = public.current_supplier_name())
        and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'proveedor')));

-- ─────────── Realtime: mensajes y avisos (respetan RLS) ───────────
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.messages, public.notices, public.orders;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ─────────── Storage privado: cada persona en su carpeta ───────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('savia-privado', 'savia-privado', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists archivos_leer_propios on storage.objects;
create policy archivos_leer_propios on storage.objects for select to authenticated
  using (bucket_id = 'savia-privado' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists archivos_subir_propios on storage.objects;
create policy archivos_subir_propios on storage.objects for insert to authenticated
  with check (bucket_id = 'savia-privado' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists archivos_borrar_propios on storage.objects;
create policy archivos_borrar_propios on storage.objects for delete to authenticated
  using (bucket_id = 'savia-privado' and (storage.foldername(name))[1] = auth.uid()::text);
