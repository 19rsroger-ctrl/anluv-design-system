begin;
create extension if not exists pg_net;
create schema if not exists anluv_private;

-- Only the Edge Function's service role can access the push configuration.
create table public.order_push_keys (
  id int primary key check (id=1),
  keys jsonb not null
);
create table public.order_push_devices (
  endpoint text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  subscription jsonb not null
);
create table public.order_push_events (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.order_push_keys enable row level security;
alter table public.order_push_devices enable row level security;
alter table public.order_push_events enable row level security;
revoke all on public.order_push_keys,public.order_push_devices,public.order_push_events from public,anon,authenticated;
grant select,insert on public.order_push_keys to service_role;
grant select,insert,update,delete on public.order_push_devices to service_role;
grant select,delete on public.order_push_events to service_role;

-- One request per basket. pg_net sends only after commit, never on rollback.
create function anluv_private.notify_orders() returns trigger
language plpgsql security definer set search_path='' as $$
declare basket uuid; event_id uuid;
begin
  if not exists(select 1 from public.order_push_devices) then return null; end if;
  delete from public.order_push_events where created_at < now()-interval '1 hour';
  for basket in select distinct web_id from new_lines where web_id is not null loop
    insert into public.order_push_events default values returning token into event_id;
    perform net.http_post(
      url:='https://dyjbzcvoueudyglcgrpx.supabase.co/functions/v1/order-alert',
      body:=jsonb_build_object('event',event_id),
      timeout_milliseconds:=30000);
  end loop;
  return null;
exception when others then
  raise warning 'order alert failed: %',sqlstate;
  return null;
end $$;
revoke all on function anluv_private.notify_orders() from public,anon,authenticated;
create trigger notify_web_orders after insert on public.store_orders
referencing new table as new_lines for each statement execute function anluv_private.notify_orders();
notify pgrst,'reload schema';
commit;
