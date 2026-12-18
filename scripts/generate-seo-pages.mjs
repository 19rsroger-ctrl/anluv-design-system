import {discovery} from './discovery.mjs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const siteUrl = (process.env.SITE_URL || 'https://anluv.com').replace(/\/$/, '');
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) throw new Error('Faltan SUPABASE_URL o SUPABASE_ANON_KEY.');

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' })[char]);
const escapeXml = escapeHtml;
const slugify = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const absolute = value => value ? new URL(value, `${siteUrl}/`).href : `${siteUrl}/assets/hero-oceano.jpg`;
const money = value => new Intl.NumberFormat('es-PE', { style:'currency', currency:'PEN' }).format(Number(value || 0));
const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
const truncate = (value, max) => { const text = clean(value); return text.length <= max ? text : text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…'; };
const productUrl = product => `${siteUrl}/p/${encodeURIComponent(slugify(product.slug || product.name))}/`;

const response = await fetch(`${supabaseUrl}/rest/v1/products?select=slug,name,brand,category,type,condition,price,stock,shipping,parcel_g,parcel_l,parcel_w,parcel_h,summary,specs,image_url,gallery_urls,model,sku,gtin,mpn,warranty,image_alt,seo_title,seo_description,updated_at&active=eq.true`, {
  headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` }
});
if (!response.ok) throw new Error(`No se pudo leer el catálogo (${response.status}).`);
const products = await response.json();
await writeFile(join(process.cwd(),'assets','catalog-snapshot.json'), JSON.stringify(products));
const outputDir = join(process.cwd(), 'p');
await rm(outputDir, { recursive:true, force:true });

const legacyPath = join(process.cwd(), 'producto.html');
const template = await readFile(legacyPath,'utf8');
const published = JSON.stringify(products.map(p => p.slug)).replace(/</g,'\\u003c');
for (const product of products) {
  const slug = slugify(product.slug || product.name);
  if (!slug) continue;
  const displayName = product.category==='antivirus' && product.brand && !product.name.toLowerCase().includes(product.brand.toLowerCase()) ? product.brand+' '+product.name : product.name;
  const title = truncate(product.seo_title || `${displayName} | ANLUV Perú`, 60);
  const honestSummary = Number(product.stock) <= 0 && /\b(disponible|en stock)\b/i.test(product.summary || '')
    ? 'Agotado temporalmente. Consulta reposición o una alternativa con ANLUV.'
    : product.summary;
  const suppliedDescription = String(product.seo_description || '').replace(/\s+/g,' ').trim();
  const usableDescription = suppliedDescription.length >= 60 && !/^(env[ií]o gratis|disponible|producto)$/i.test(suppliedDescription)
    ? suppliedDescription
    : honestSummary;
  const category = {antivirus:'licencia',licencias:'licencia',software:'software',laptops:'laptop',celulares:'celular',audio:'audio',accesorios:'accesorio',perifericos:'periférico',almacenamiento:'almacenamiento'}[product.category] || 'producto tecnológico';
  const conditionLabel = {nuevo:'nuevo',usado:'usado',reacondicionado:'reacondicionado',openbox:'open box',repuestos:'para repuestos'}[product.condition] || 'seleccionado';
  const generatedDescription = product.slug==='antivirus-1-ano'
    ? 'ESET Antivirus por un año en Perú con instalación remota o código de activación.'
    : `${displayName}. Producto ${category} en condición ${conditionLabel}. Compra en ANLUV Perú con atención humana, pagos por Yape, Plin o transferencia y entrega coordinada.`;
  const description = truncate(usableDescription || generatedDescription, 155);
  const url = productUrl(product);
  const image = absolute(product.image_url || product.gallery_urls?.[0]);
  const condition = product.condition === 'nuevo' || product.condition === 'openbox' ? 'NewCondition' : product.condition === 'usado' ? 'UsedCondition' : 'RefurbishedCondition';
  const specs = Object.entries(product.specs || {});
  const jsonLd = {
    '@context':'https://schema.org', '@type':'Product', name:displayName, description, image:[...new Set([image,...(product.gallery_urls||[]).map(absolute)])], sku:product.sku || slug,
    brand:{ '@type':'Brand', name:product.brand || 'ANLUV' },
    offers:{ '@type':'Offer', url, priceCurrency:'PEN', price:Number(product.price), availability:Number(product.stock) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', itemCondition:`https://schema.org/${condition}`, seller:{ '@type':'Organization', name:'ANLUV E.I.R.L.', url:siteUrl }, hasMerchantReturnPolicy:{ '@type':'MerchantReturnPolicy', applicableCountry:'PE', returnPolicyCategory:'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays:7 } },
    ...(product.model ? { model:product.model } : {}), ...(product.gtin ? { gtin:product.gtin } : {}), ...(product.mpn ? { mpn:product.mpn } : {}), ...(product.category ? { category:product.category } : {}),
    ...(specs.length ? { additionalProperty:specs.map(([name,value]) => ({ '@type':'PropertyValue', name, value:String(value) })) } : {})
  };
  // The same storefront template serves both published URLs and newly added products.
  const metadata = `<title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" id="canonical-producto" href="${escapeHtml(url)}">
  <meta property="og:type" content="product"><meta property="og:site_name" content="ANLUV">
  <meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="${escapeHtml(image)}"><meta property="og:url" content="${escapeHtml(url)}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json" id="schema-producto">${JSON.stringify(jsonLd).replace(/</g,'\\u003c')}</script>
  <script>window.staticProductIds=${published};</script>
  `;
  const rows = specs.map(([key,value]) => `<tr><th scope="row">${escapeHtml(key)}</th><td>${escapeHtml(value)}</td></tr>`).join('');
  const html = template
    .replace(/<title>[\s\S]*?(?=<link rel="icon")/, () => metadata)
    .replace('<body class="pending">', () => `<body class="pending" data-slug="${escapeHtml(product.slug)}">`)
    .replace('id="foto-principal" alt=""', () => `id="foto-principal" src="${escapeHtml(image)}" alt="${escapeHtml(product.image_alt || product.name)}"`)
    .replace('id="ficha-badges">', () => 'id="ficha-badges">'+escapeHtml(product.brand))
    .replace('id="ficha-nombre">', () => 'id="ficha-nombre">'+escapeHtml(displayName))
    .replace('id="ficha-precio">', () => 'id="ficha-precio">'+escapeHtml(money(product.price)))
    .replace('id="qty-stock" aria-live="polite">', () => 'id="qty-stock" aria-live="polite">'+(product.stock>0?'Disponible':'Agotado'))
    .replace('id="ficha-resumen">', () => 'id="ficha-resumen">'+escapeHtml(honestSummary || (product.slug==='antivirus-1-ano' ? 'Un año de protección con instalación remota o envío del código.' : 'Pago por Yape, Plin o transferencia previa confirmación de disponibilidad.')))
    .replace('id="specs-body">', () => 'id="specs-body">'+rows);
  const directory = join(outputDir, slug);
  await mkdir(directory, { recursive:true });
  await writeFile(join(directory, 'index.html'), html);
}

const licenses = products.filter(product => product.type === 'digital' || /^(antivirus|licencias?|software)$/i.test(product.category))
  .sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
const discoveryPages=await discovery({products,licenses,siteUrl,productUrl,escapeHtml,money,absolute});
const featured = licenses.find(p => p.slug === 'antivirus-1-ano' && p.stock > 0) || licenses[0];
const annual = featured?.slug === 'antivirus-1-ano';
const cards = featured ? `<a class="art dark" href="${escapeHtml(productUrl(featured))}">
  <div class="copy"><small>${annual ? 'LICENCIA ANUAL' : 'LICENCIA'}</small>
  <h2>${annual ? 'ESET<br>Antivirus' : escapeHtml(featured.name)}</h2>
  ${annual ? '<p>Instalación remota o envío del código. Tú eliges.</p>' : ''}</div></a>
  <div class="purchase"><div><b>${escapeHtml(money(featured.price))}</b><span>${featured.stock <= 0 ? 'Agotado' : annual ? 'Por 12 meses' : 'Por unidad'}</span></div>
  <a class="cta" href="${escapeHtml(productUrl(featured))}">Ver licencia →</a></div>` : '';
const homePath = join(process.cwd(), 'index.html');
const home = await readFile(homePath, 'utf8');
await writeFile(homePath, home.replace('<!-- digital-products -->', () => cards || '<p>Actualmente no hay licencias publicadas.</p>')
  .replace('</head>', () => '<script>window.staticProductIds=' + JSON.stringify(products.map(p => p.slug)).replace(/</g,'\\u003c') + ';</script></head>'));
await writeFile(legacyPath, template.replace('</head>', () => `<script>
window.staticProductIds = ${published};
const query = new URLSearchParams(location.search);
const slug = query.get('id');
if (window.staticProductIds.includes(slug)) {
  const target = new URL('/p/' + encodeURIComponent(slug) + '/', location.origin);
  if (query.get('usd') === '1') target.searchParams.set('usd','1');
  location.replace(target.href + location.hash);
}
</script></head>`));
const urls = [
  ...discoveryPages,
  { loc:`${siteUrl}/`, priority:'1.0', changefreq:'daily' },
  ...products.map(product => ({ loc:productUrl(product), priority:'0.8', changefreq:'weekly', lastmod:product.updated_at ? new Date(product.updated_at).toISOString().slice(0, 10) : undefined }))
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => `  <url><loc>${escapeXml(url.loc)}</loc>${url.lastmod ? `<lastmod>${url.lastmod}</lastmod>` : ''}<changefreq>${url.changefreq}</changefreq><priority>${url.priority}</priority></url>`).join('\n')}\n</urlset>\n`;
await writeFile(join(process.cwd(), 'sitemap.xml'), sitemap);
await writeFile(join(process.cwd(), 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /recuperar-contrasena.html\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
console.log(`Páginas SEO generadas: ${products.length}`);
