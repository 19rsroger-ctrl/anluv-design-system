import {policies,links} from './policies.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

export async function discovery({products,licenses,siteUrl,productUrl,escapeHtml:esc,money,absolute}){
  const name=p=>p.brand && !/^gen[eé]ric/i.test(p.brand) && !p.name.toLowerCase().includes(p.brand.toLowerCase())?p.brand+' '+p.name:p.name;
  const eset=licenses.find(p=>p.slug==='antivirus-1-ano');
  const xml=(key,value)=>value?'<'+key+'>'+esc(value)+'</'+key+'>':'';
  const ids=new Set();
  /* Merchant Center debe recibir el inventario físico elegible, no una lista
     accidental basada en prefijos de slug. El filtro anterior dejaba fuera
     laptops, celulares, audio y la mayoría de accesorios. */
  const feed=products.filter(p=>!licenses.includes(p)&&p.image_url&&p.price>0&&p.stock>0&&!p.parcel_g&&!p.parcel_l&&!p.parcel_w&&!p.parcel_h&&['nuevo','usado','reacondicionado','openbox'].includes(p.condition)).map(p=>{
    const id=p.slug.length<=50?p.slug:'anluv-'+createHash('sha256').update(p.slug).digest('hex').slice(0,32);
    if(ids.has(id))throw Error('Identificador de producto duplicado');
    ids.add(id);
    const desc=p.summary||p.seo_description||[name(p),p.model,...Object.entries(p.specs||{}).map(pair=>pair.join(': '))].filter(Boolean).join('. ');
    const condition={nuevo:'new',usado:'used',reacondicionado:'refurbished'}[p.condition];
    return '<item>'+xml('g:id',id)+xml('title',name(p).slice(0,150))+xml('description',desc.slice(0,5000))+
      xml('link',productUrl(p))+xml('g:image_link',absolute(p.image_url))+(p.gallery_urls||[]).filter(Boolean).slice(0,10).map(url=>xml('g:additional_image_link',absolute(url))).join('')+
      xml('g:price',Number(p.price).toFixed(2)+' PEN')+xml('g:availability',p.stock>0?'in_stock':'out_of_stock')+
      xml('g:condition',condition)+xml('g:product_type',p.category.replaceAll('-',' '))+
      xml('g:brand',/^gen[eé]ric/i.test(p.brand)?null:p.brand)+xml('g:gtin',p.gtin)+xml('g:mpn',p.mpn)+
      (p.sku?xml('g:custom_label_0',p.sku):'')+'</item>';
  });
  await writeFile('merchant.xml','<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>ANLUV Perú</title>'+xml('link',siteUrl+'/')+'<description>Productos físicos de ANLUV en Perú</description>\n'+feed.join('\n')+'\n</channel></rss>');
  const pages=[];
  async function page(path,title,desc,content,items=[]){
    const url=siteUrl+'/'+path+'/';
    const schema={'@context':'https://schema.org','@type':items.length?'CollectionPage':'WebPage',url,name:title,description:desc,inLanguage:'es-PE'};
    if(items.length)schema.mainEntity={'@type':'ItemList',itemListElement:items.map((p,i)=>({'@type':'ListItem',position:i+1,url:productUrl(p),name:name(p)}))};
    const html=`<!doctype html><html lang="es-PE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | ANLUV Perú</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(url)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:url" content="${esc(url)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${siteUrl}/assets/brand/${path==='catalogo'?'laptops':'security'}.webp">
<link rel="icon" href="/assets/brand/favicon.svg"><link rel="stylesheet" href="/assets/identity.css?v=2"><link rel="stylesheet" href="/assets/discovery.css?v=2">
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script></head>
<body><header><a href="/"><img width="120" height="28" alt="ANLUV" src="/assets/brand/anluv.svg"></a><a href="/#catalogo">Buscar productos →</a></header>
<main>${content}</main><footer>${links}<a href="/">Tienda</a><a href="/licencias/">Licencias</a><a href="/catalogo/">Productos</a><a href="https://wa.me/51906186548">WhatsApp</a></footer></body></html>`;
    await mkdir(path,{recursive:true});
    await writeFile(path+'/index.html',html);
    pages.push({loc:url,priority:'0.8',changefreq:'daily'});
  }
  const card=p=>`<a class="item" href="${esc(productUrl(p))}"><img src="${esc(absolute(p.image_url||p.gallery_urls?.[0]||"/assets/brand/logo-mark.svg"))}" alt="${esc(name(p))}" loading="lazy" decoding="async" width="72" height="72"><span>${esc(name(p))}<small>${p.stock>0?esc(money(p.price)):'Agotado'}</small></span></a>`;
  const groups=new Map();
  for(const p of products){
    const group=licenses.includes(p)?'Licencias':p.category.replaceAll('-',' ');
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(p);
  }
  const sorted=[...groups].sort(([a],[b])=>a.localeCompare(b,'es'));
  const index=sorted.map(([k,ps],i)=>`<section id="grupo-${i}"><h2>${esc(k[0].toUpperCase()+k.slice(1))}</h2><div class="list">${ps.map(card).join('')}</div></section>`).join('');
  await page('catalogo','Catálogo de tecnología en Lima','Encuentra licencias, laptops y accesorios por categoría. Consulta precios en soles, disponibilidad y detalles de entrega.',`<h1>Catálogo de tecnología</h1><p>Precios en soles con IGV. Confirma el envío antes de pagar.</p><nav>${sorted.map(([k],i)=>'<a href="#grupo-'+i+'">'+esc(k)+'</a>').join('')}</nav>${index}`,sorted.flatMap(([,ps])=>ps));
  const ask='https://wa.me/51906186548?text=';
  const request=(msg,label)=>'<a class="primary" href="'+ask+encodeURIComponent(msg)+'">'+label+' →</a>';
  const other=licenses.filter(p=>p!==eset);
  const details=eset?`<div class="hero"><div><small>PROTECCIÓN ANUAL</small><h2>ESET Antivirus</h2><p>${eset.stock>0?esc(money(eset.price))+' por un año · IGV incluido':'Sin stock disponible'}</p><a class="primary" href="${esc(productUrl(eset))}">${eset.stock>0?'Ver licencia y comprar':'Consultar disponibilidad'} →</a></div></div>`:'';
  await page('licencias','Licencias de software en Perú','Consulta licencias digitales, compatibilidad con tu equipo y opciones de activación de ANLUV en Perú.',`
    <h1>Licencias de software</h1><p>Elige una licencia o consulta si puedes renovar la que ya tienes.</p>${details}
    <div class="list">${other.map(card).join('')}</div>
    ${eset?`<section><h2>¿Ya tienes ESET?</h2><a href="/licencias/renovar-eset/">Consultar una renovación →</a></section>
    <section><h2>¿Cómo recibo ESET?</h2><p>Elige recibir el código o coordinar una instalación remota con asistencia. No hay envío físico. Antes de pagar, confirmamos el sistema operativo, los equipos que necesitas proteger y la vigencia.</p></section>`:''}
    <section><h2>¿Qué licencia necesita mi equipo?</h2><p>Indícanos la versión del sistema y cuántos equipos usas. Te confirmaremos compatibilidad, precio y disponibilidad por WhatsApp.</p>${request('Hola ANLUV, quiero consultar una licencia y verificar la compatibilidad de mi equipo.','Consultar compatibilidad')}</section>`,[...(eset?[eset]:[]),...other]);
  if(eset)await page('licencias/renovar-eset','Renovar ESET Antivirus en Perú','Consulta cómo renovar ESET en Perú, qué datos necesitas y cómo confirmar la vigencia y el precio antes del pago.',`
    <a href="/licencias/">← Licencias</a><h1>Renovar ESET Antivirus</h1><p>Antes de comprar, confirma si tu licencia actual admite renovación.</p>
    <section><h2>Ten a mano estos datos</h2><ol><li>Nombre de la edición de ESET y fecha de vencimiento.</li><li>Sistema operativo y cantidad de equipos que quieres proteger.</li><li>Si prefieres recibir el código o contar con asistencia remota.</li></ol>
    <p>No compartas contraseñas ni claves de activación en el chat.</p>
    ${request('Hola ANLUV, quisiera renovar ESET. ¿Pueden verificar mi edición, fecha de inicio, cobertura y precio antes de pagar?','Consultar renovación por WhatsApp')}</section>
    <section><h2>¿Cuánto cuesta renovar?</h2><p>Depende de la edición y la cobertura. Te confirmamos el importe y desde qué fecha se cuenta el nuevo periodo antes de pagar por Yape, Plin o transferencia.</p>
    <a href="${esc(productUrl(eset))}">Ver la oferta de ESET por un año →</a></section>`);
  await policies(page);
  return pages;
}
