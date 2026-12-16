begin;
alter table public.products
 add column parcel_g integer check(parcel_g>0),
 add column parcel_l numeric check(parcel_l>0),
 add column parcel_w numeric check(parcel_w>0),
 add column parcel_h numeric check(parcel_h>0);
alter table public.sales add column shipping_charged numeric(12,2) not null default 0 check(shipping_charged>=0);

-- Initial retail estimates. Unpriced sectors stay paused until confirmed.
insert into public.store_rates(zone,fee,eta,enabled)
select lower(z),coalesce(cost,0),period,cost is not null
from (values
(10,'24–48 h','Ate — hasta Puruchuco|Santa Anita|El Agustino|La Molina|San Luis|La Victoria|San Borja'),
(12,'24–48 h','Barranco|Breña|Cercado de Lima|Jesús María|Lince|Magdalena del Mar|Miraflores|Pueblo Libre|Rímac|San Isidro|San Juan de Lurigancho — hasta Bayóvar|San Miguel|Santiago de Surco|Surquillo|Bellavista|Carmen de la Legua Reynoso|La Perla'),
(15,'24–72 h','Chorrillos|Comas|Independencia|Los Olivos|San Juan de Miraflores|San Martín de Porres|Villa El Salvador|Villa María del Triunfo|Ate — Vitarte|Ate — Santa Clara|Callao'),
(18,'48–72 h','Carabayllo|Puente Piedra|Lurín|Pachacámac — Manchay|Ate — Huaycán|La Punta|Ventanilla — hasta la municipalidad'),
(20,'48–96 h','Chaclacayo|Lurigancho — Chosica|Lurigancho — Ñaña|Mi Perú'),
(null,'Por confirmar','Ancón|Cieneguilla|Pachacámac — otros sectores|Pucusana|Punta Hermosa|Punta Negra|San Bartolo|Santa María del Mar|Santa Rosa|Ate — Gloria Grande|Ate — otros sectores|San Juan de Lurigancho — otros sectores|Ventanilla — otros sectores|Lurigancho — otros sectores')
) s(cost,period,zones), lateral unnest(string_to_array(zones,'|')) z
on conflict(zone) do nothing;

create table public.delivery_promos(
 id int primary key check(id=1),
 min1 numeric(9,2) not null, min2 numeric(9,2) not null, min3 numeric(9,2) not null,
 cap1 numeric(9,2) not null, cap2 numeric(9,2) not null, cap3 numeric(9,2) not null,
 enabled boolean not null default true,
 check(min1>0 and min2>min1 and min3>min2 and cap1>=0 and cap2>=cap1 and cap3>=cap2)
);
insert into public.delivery_promos values(1,99,199,299,5,15,20,true);
alter table public.delivery_promos enable row level security;
revoke all on public.delivery_promos from public,anon,authenticated;
grant select,update on public.delivery_promos to authenticated;
create policy promo_admin on public.delivery_promos for all to authenticated using(public.is_admin()) with check(public.is_admin());

-- Expose only the applicable shipping discount, never costs or margins.
create function public.delivery_discount(items jsonb, destination text) returns numeric
language sql stable security definer set search_path='' as $$
 with basket as (
 select sum(p.price*i.qty) subtotal,
 sum((p.price*(1-f.payment_fee_percent/100)-f.cost_price-f.packaging_cost-f.marketing_cost)*i.qty) margin,
 bool_and(coalesce(f.cost_price>0 and i.qty between 1 and p.stock,false)) valid
 from jsonb_to_recordset(items) i(slug text,qty int)
 left join public.products p on p.slug=i.slug and p.active and p.type<>'digital' and p.slug<>'antivirus-1-ano'
 left join public.product_finances f on f.product_id=p.id
 ), offer as (
 select margin,least(r.fee, case when subtotal>=min3 then cap3 when subtotal>=min2 then cap2 when subtotal>=min1 then cap1 else 0 end) amount
 from basket,public.delivery_promos d,public.store_rates r
 where valid and d.enabled and r.enabled and r.zone=destination
 )
 select coalesce((select amount from offer where margin>amount),0)
$$;
revoke all on function public.delivery_discount(jsonb,text) from public;
grant execute on function public.delivery_discount(jsonb,text) to anon,authenticated;
commit;
select count(*) as sectores, count(distinct split_part(zone,' — ',1)) as distritos from public.store_rates;
