begin;
alter table public.store_orders add column expires_on date;
create table public.store_rates (
  zone text primary key check (length(trim(zone)) between 2 and 70),
  fee numeric(9,2) not null check(fee >= 0 and fee < 1000000),
  eta text not null check(length(trim(eta)) between 1 and 80),
  enabled boolean not null default true
);
alter table public.store_rates enable row level security;
revoke all on public.store_rates from public,anon,authenticated;
grant select on public.store_rates to anon,authenticated;
grant insert,update on public.store_rates to authenticated;
create policy rates_live on public.store_rates for select using (enabled);
create policy rates_edit on public.store_rates for all to authenticated using(public.is_admin()) with check(public.is_admin());
create table public.order_feedback (
  order_id uuid primary key references public.store_orders(id),
  invite uuid not null unique default gen_random_uuid(),
  valid_until timestamptz not null default now()+interval '30 days',
  stars smallint check(stars between 1 and 5),
  body text check(length(body) between 3 and 600),
  received timestamptz,
  published boolean not null default false
);
alter table public.order_feedback enable row level security;
revoke all on public.order_feedback from public,anon,authenticated;
grant select,insert(order_id),update(published) on public.order_feedback to authenticated;
create policy feedback_admin on public.order_feedback for all to authenticated using(public.is_admin()) with check(public.is_admin());
create function public.leave_feedback(code uuid, item text, score integer, comment_text text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if score is null or score not between 1 and 5 or comment_text is null or length(trim(comment_text)) not between 3 and 600 then return false; end if;
  update public.order_feedback f set stars=score,body=trim(comment_text),received=now()
  from public.store_orders o join public.products p on p.id=o.product_id
  where f.order_id=o.id and f.invite=code and p.slug=item and p.active and o.stage='Entregado'
  and f.received is null and f.valid_until>now();
  return found;
end;
$$;
create function public.read_feedback(item text)
returns table(stars smallint,body text,day date) language sql stable security definer set search_path='' as $$
  select f.stars,f.body,(f.received at time zone 'America/Lima')::date from public.order_feedback f
  join public.store_orders o on o.id=f.order_id join public.products p on p.id=o.product_id
  where p.active and p.slug=item and o.stage='Entregado' and f.published and f.received is not null
  order by f.received desc limit 50;
$$;
revoke all on function public.leave_feedback(uuid,text,integer,text),public.read_feedback(text) from public;
grant execute on function public.leave_feedback(uuid,text,integer,text),public.read_feedback(text) to anon,authenticated;
commit;
