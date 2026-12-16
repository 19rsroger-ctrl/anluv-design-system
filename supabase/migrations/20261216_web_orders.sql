begin;
alter table public.store_orders
 add column web_id uuid,
 add column customer_phone text,
 add column payment_method text,
 add column units integer,
 add column unit_pen numeric,
 add column request_details text,
 add column basket_pen numeric,
 add unique(web_id,product_id);
create index web_recent on public.store_orders(customer_phone,created_at) where customer_phone is not null;

-- No public table access. Each line keeps its own delivery and review lifecycle.
create function public.submit_basket(ticket uuid,phone text,payment text,items jsonb,details text)
returns text language plpgsql security definer set search_path='' as $$
declare
 ref text := 'WEB-'||upper(left(replace(ticket::text,'-',''),12));
 n integer;
 total numeric;
begin
 if ticket is null or phone is null or phone !~ '^9[0-9]{8}$'
 or payment is null or payment not in ('Yape','Plin','Transferencia')
 or details is null or length(details)>650 or items is null
 or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 60 then
   raise exception 'invalid_order';
 end if;
 perform pg_advisory_xact_lock(hashtext(ticket::text));
 if exists(select 1 from public.store_orders where web_id=ticket) then
   if exists(select 1 from public.store_orders where web_id=ticket and customer_phone=phone and payment_method=payment and request_details=details)
   then return ref; end if;
   raise exception 'ticket_used';
 end if;
 perform pg_advisory_xact_lock(1,hashtext(phone));
 if (select count(distinct web_id) from public.store_orders where customer_phone=phone and created_at>now()-interval '10 minutes')>=5 then
   raise exception 'order_limit';
 end if;
 with valid as (
   select p.id,p.price,i.qty from jsonb_to_recordset(items) i(slug text,qty integer,price numeric)
   join public.products p on p.slug=i.slug and p.active and p.stock>=i.qty and i.qty>0 and p.price=i.price and p.price>0
   order by p.id for share of p
 ) select count(distinct id),sum(price*qty) into n,total from valid;
 if n<>jsonb_array_length(items) then raise exception 'check_catalog'; end if;
 insert into public.store_orders(product_id,reference,web_id,customer_phone,payment_method,units,unit_pen,request_details,basket_pen)
 select p.id,ref,ticket,phone,payment,i.qty,p.price,details,total
 from jsonb_to_recordset(items) i(slug text,qty integer) join public.products p on p.slug=i.slug;
 return ref;
end $$;
revoke all on function public.submit_basket(uuid,text,text,jsonb,text) from public;
grant execute on function public.submit_basket(uuid,text,text,jsonb,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
