begin;
create table public.care_cases(
 id uuid primary key, number bigint generated always as identity unique,
 created_at timestamptz not null default now(), kind text not null,
 info jsonb not null, state text not null default 'Recibido', response text default '',
 refunded numeric(12,2) default 0 check(refunded>=0),
 expense numeric(12,2) default 0 check(expense>=0),
 recovered numeric(12,2) default 0 check(recovered>=0),
 restocked uuid references public.products, units int default 0,
 updated_at timestamptz default now()
);
alter table public.care_cases enable row level security;
revoke all on public.care_cases from public,anon,authenticated;
grant select on public.care_cases to authenticated;
create policy case_staff on public.care_cases for select to authenticated using(public.is_admin());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('care-private','care-private',false,4000000,array['image/jpeg','image/png','image/webp']);
create policy care_staff on storage.objects for select to authenticated using(bucket_id='care-private' and public.is_admin());
create function public.care_open(token text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.care_cases where id::text=token and created_at>now()-interval '20 minutes')
$$;
create policy care_photo on storage.objects for insert to anon,authenticated with check(
 bucket_id='care-private' and name ~ '^[a-f0-9-]{36}/[12]$'
 and public.care_open(split_part(name,'/',1)));
create function public.send_case(ticket uuid,category text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.care_cases; k text;
begin
 if ticket is null or category is null or category not in ('Cambio','Devolución','Garantía','Queja','Reclamo')
 or payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>12000 then raise exception 'invalid'; end if;
 foreach k in array array['nombre','correo','producto','detalle','pedido'] loop
 if length(trim(coalesce(payload->>k,'')))=0 then raise exception 'missing'; end if;
 end loop;
 perform pg_advisory_xact_lock(hashtext(ticket::text));
 select * into c from public.care_cases where id=ticket;
 if found then
 if c.info<>payload or c.kind<>category then raise exception 'duplicate'; end if;
 else
 insert into public.care_cases(id,kind,info) values(ticket,category,payload) returning * into c;
 end if;
 return jsonb_build_object('numero',c.number,'fecha',c.created_at);
end $$;
create function public.resolve_case(ticket uuid,previous timestamptz,stage text,answer text,refund numeric,cost numeric,credit numeric,item uuid,qty int)
returns void language plpgsql security definer set search_path='' as $$
declare c public.care_cases;
begin
 if public.is_admin() is not true then raise exception 'denied'; end if;
 select * into strict c from public.care_cases where id=ticket and updated_at=previous for update;
 if qty<0 or qty>100 or (qty>0 and (item is null or c.restocked is not null)) then raise exception 'invalid'; end if;
 if qty>0 then update public.products set stock=stock+qty where id=item; end if;
 update public.care_cases set state=stage,response=answer,refunded=refund,expense=cost,recovered=credit,
 restocked=case when qty>0 then item else restocked end,units=units+qty,updated_at=now() where id=ticket;
end $$;
revoke all on function public.send_case(uuid,text,jsonb),public.resolve_case(uuid,timestamptz,text,text,numeric,numeric,numeric,uuid,int) from public,anon,authenticated;
grant execute on function public.send_case(uuid,text,jsonb) to anon,authenticated;
grant execute on function public.resolve_case(uuid,timestamptz,text,text,numeric,numeric,numeric,uuid,int) to authenticated;
alter table public.store_orders add column consent_on timestamptz,add column freight numeric,add column destination text,add column street text;
create function public.place_order(ticket uuid,phone text,payment text,items jsonb,details text,accepted boolean,zone text,address text,fee numeric)
returns text language plpgsql security definer set search_path='' as $$
declare ref text; actual numeric; parcels jsonb; lic boolean;
begin
 select bool_or(p.slug='antivirus-1-ano' or p.type='digital' or p.category in ('antivirus','software','licencias','licencia')),
 jsonb_agg(jsonb_build_object('slug',p.slug,'qty',i.qty)) filter(where p.type<>'digital' and p.slug<>'antivirus-1-ano')
 into lic,parcels from jsonb_to_recordset(items) i(slug text,qty integer) join public.products p on p.slug=i.slug;
 if lic and accepted is not true then raise exception 'consent'; end if;
 ref:=public.submit_basket(ticket,phone,payment,items,details);
 if exists(select 1 from public.store_orders where web_id=ticket and destination is not null) then
 if not exists(select 1 from public.store_orders where web_id=ticket and destination=zone and street=address and freight is not distinct from fee) then raise exception 'duplicate'; end if;
 return ref; end if;
 if zone is null or length(zone)>100 or length(address)>180 then raise exception 'destination'; end if;
 if parcels is null then actual:=0;zone:='Digital';
 elsif zone='Recojo' then actual:=0;
 elsif zone='Cotización' then actual:=null;
 else
 select r.fee-public.delivery_discount(parcels,r.zone) into actual from public.store_rates r where r.enabled and r.zone=place_order.zone;
 if actual is null or length(trim(coalesce(address,'')))<5 then raise exception 'rate'; end if;
 end if;
 if fee is distinct from actual then raise exception 'rate'; end if;
 update public.store_orders set freight=actual,destination=zone,street=address,consent_on=case when lic then now() end where web_id=ticket;
 return ref;
end $$;
revoke all on function public.place_order(uuid,text,text,jsonb,text,boolean,text,text,numeric) from public;
grant execute on function public.place_order(uuid,text,text,jsonb,text,boolean,text,text,numeric) to anon,authenticated;
notify pgrst,'reload schema';
commit;
