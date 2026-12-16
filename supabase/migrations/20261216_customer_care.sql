begin;
alter table public.products add column gallery_urls text[] not null default '{}' check(cardinality(gallery_urls)<=6);
create table public.sales_inquiries (
 id uuid primary key default gen_random_uuid(),
 reference text not null check(length(trim(reference)) between 1 and 80),
 interest text not null check(interest in ('Licencias','Laptops','Celulares','Otros')),
 request text not null check(length(trim(request)) between 1 and 240),
 follow_on date not null,
 stage text not null default 'Nueva' check(stage in ('Nueva','Cotizada','En conversación','Ganada','Cerrada')),
 created_at timestamptz not null default now()
);
alter table public.sales_inquiries enable row level security;
revoke all on public.sales_inquiries from public,anon,authenticated;
grant select,insert,update on public.sales_inquiries to authenticated;
create policy sales_inquiries_admin on public.sales_inquiries for all to authenticated using(public.is_admin()) with check(public.is_admin());

create function public.storefront_reviews()
returns table(slug text,stars smallint,body text,day date)
language sql stable security definer set search_path='' as $$
 select p.slug,f.stars,f.body,(f.received at time zone 'America/Lima')::date
 from public.order_feedback f join public.store_orders o on f.order_id=o.id
 join public.products p on p.id=o.product_id
 where p.active and o.stage='Entregado' and f.published and f.received is not null
 order by f.received desc limit 3
$$;
revoke all on function public.storefront_reviews() from public;
grant execute on function public.storefront_reviews() to anon,authenticated;
commit;
select count(*) as publicadas from public.storefront_reviews();
