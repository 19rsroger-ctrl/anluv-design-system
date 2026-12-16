/* Carga el catálogo publicado desde Supabase sin romper la demostración local. */
window.AnluvCatalogReady = (async function () {
  'use strict';
  const config = window.ANLUV_SUPABASE || {};
  if (!config.url || !config.anonKey) return;
  window.PRODUCTOS.length = 0;
  async function read(path) {
    const response = await fetch(config.url + '/rest/v1/' + path, {
      headers: {apikey: config.anonKey}, signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) throw new Error('Error de catálogo ' + response.status);
    return response.json();
  }
  const [data, categoryRows] = await Promise.all([
    read('products?select=*&active=eq.true&order=created_at.desc')
      .catch(() => fetch('/assets/catalog-snapshot.json').then(r => r.json()).catch(() => null)),
    read('categories?select=slug,name').catch(() => [])
  ]);
  if (!data) return;

  window.ANLUV_CATEGORY_NAMES = Object.fromEntries((categoryRows || []).map(c => [c.slug, c.name]));

  const productos = data.map(p => ({
    id: p.slug || p.id,
    nombre: p.name,
    marca: p.brand || 'ANLUV',
    cat: p.category,
    parcel: [p.parcel_g,p.parcel_l,p.parcel_w,p.parcel_h],
    tipo: p.slug==='antivirus-1-ano' ? 'digital' : p.type,
    condicion: p.condition,
    precio: Number(p.price),
    stock: Number(p.stock),
    img: p.image_url || p.gallery_urls?.[0] || '',
    gallery: p.gallery_urls || [],
    envio: p.slug==='antivirus-1-ano' ? 'Instalación remota o envío del código' : p.shipping || (p.type === 'digital' ? 'Entrega digital por coordinar' : 'Envío por coordinar'),
    vendidos: 0,
    resumen: p.summary || '',
    specs: p.specs || {},
    model3d: p.model_3d_url || '', model3dIos: p.model_3d_ios_url || '', model: p.model || '', sku: p.sku || '', gtin: p.gtin || '', mpn: p.mpn || '', warranty: p.warranty || '', imageAlt: p.image_alt || '', seoTitle: p.seo_title || '', seoDescription: p.seo_description || '',
  }));
  window.PRODUCTOS.splice(0, window.PRODUCTOS.length, ...productos);
  document.dispatchEvent(new CustomEvent('anluv:catalogo-listo'));
})();
