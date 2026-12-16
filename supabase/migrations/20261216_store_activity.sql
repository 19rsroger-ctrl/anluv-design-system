begin;
create table public.store_activity (
  day date not null, item text not null, action text not null, hits bigint not null default 1,
  primary key(day,item,action)
);
alter table public.store_activity enable row level security;
revoke all on public.store_activity from public,anon,authenticated;
grant select on public.store_activity to authenticated;
create policy activity_admin on public.store_activity for select to authenticated using (public.is_admin());
create function public.store_hit(kind text, product_slug text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if kind in ('view','cart','checkout','whatsapp','search','miss','inquiry') and
    (product_slug in ('@licencias','@laptops','@celulares','@otros') or
     exists(select 1 from public.products where active and slug=product_slug)) then
    insert into public.store_activity(day,item,action)
    values ((now() at time zone 'America/Lima')::date,product_slug,kind)
    on conflict(day,item,action) do update set hits=public.store_activity.hits+1;
  end if;
end;
$$;
revoke all on function public.store_hit(text,text) from public;
grant execute on function public.store_hit(text,text) to anon,authenticated;
commit;
