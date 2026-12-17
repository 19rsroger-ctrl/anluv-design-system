/* Catálogo con pintura inmediata. El snapshot/demo aparece primero y Supabase
   reconcilia en segundo plano para que una red lenta nunca deje la tienda vacía. */
window.AnluvCatalogReady = (async function () {
  'use strict';
  const config = window.ANLUV_SUPABASE || {};
  const snapshot = () => fetch('/assets/catalog-snapshot.json', {cache:'force-cache'})
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const mapProducts = data => (data || []).map(p => {
    const rawSummary = p.summary || '';
    const summary = Number(p.stock) <= 0 && /\b(disponible|en stock)\b/i.test(rawSummary)
      ? 'Agotado temporalmente. Escríbenos para confirmar reposición o una alternativa.'
      : rawSummary;
    return ({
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
    resumen: summary,
    specs: p.specs || {},
    model3d: p.model_3d_url || '', model3dIos: p.model_3d_ios_url || '', model: p.model || '', sku: p.sku || '', gtin: p.gtin || '', mpn: p.mpn || '', warranty: p.warranty || '', imageAlt: p.image_alt || '', seoTitle: p.seo_title || '', seoDescription: p.seo_description || '',
    });
  });

  /* El snapshot se genera en el deploy. En local, data.js ya contiene un
     catálogo usable y se conserva hasta que haya una respuesta más reciente. */
  const localData = await snapshot();
  if (localData?.length) {
    window.PRODUCTOS.splice(0, window.PRODUCTOS.length, ...mapProducts(localData));
  }
  document.dispatchEvent(new CustomEvent('anluv:catalogo-listo', {detail:{source: localData?.length ? 'snapshot' : 'demo'}}));

  async function read(path) {
    const response = await fetch(config.url + '/rest/v1/' + path, {
      headers: {apikey: config.anonKey, Authorization: 'Bearer ' + config.anonKey},
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) throw new Error('Error de catálogo ' + response.status);
    return response.json();
  }
  if (!config.url || !config.anonKey) return;
  try {
    const [data, categoryRows] = await Promise.all([
      read('products?select=*&active=eq.true&order=created_at.desc'),
      read('categories?select=slug,name')
    ]);
    if (!data?.length) return;
    window.ANLUV_CATEGORY_NAMES = Object.fromEntries((categoryRows || []).map(c => [c.slug, c.name]));
    window.PRODUCTOS.splice(0, window.PRODUCTOS.length, ...mapProducts(data));
    document.dispatchEvent(new CustomEvent('anluv:catalogo-listo', {detail:{source:'supabase'}}));
  } catch (error) {
    console.warn('[ANLUV] catálogo remoto no disponible; se conserva la copia local.', error);
  }
})();
