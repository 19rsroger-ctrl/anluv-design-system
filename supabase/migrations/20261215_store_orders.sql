create table if not exists public.store_orders (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  reference text not null check (length(trim(reference)) between 1 and 100),
  stage text not null default 'Pendiente de pago' check (stage in
    ('Pendiente de pago','Pagado','Por activar','Por enviar','Entregado','Cancelado')),
  created_at timestamptz not null default now()
);
alter table public.store_orders enable row level security;
revoke all on public.store_orders from anon, authenticated;
grant select, insert, update on public.store_orders to authenticated;
create policy "Administración de pedidos" on public.store_orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
