(async function refreshOffer() {
  const config = window.ANLUV_SUPABASE;
  const product = document.querySelector('.product');
  const endpoint = new URL('/rest/v1/products', config.url);
  endpoint.search = new URLSearchParams({
    slug: 'eq.' + product.dataset.slug,
    active: 'eq.true',
    select: 'price,stock,updated_at'
  });
  try {
    const response = await fetch(endpoint, {headers: {apikey: config.anonKey}});
    if (!response.ok) return;
    const [current] = await response.json();
    if (!current) {
      product.textContent = 'Este producto ya no está disponible.';
      return;
    }
    if (Number(current.price) !== Number(product.dataset.price) ||
        Number(current.stock) !== Number(product.dataset.stock) ||
        current.updated_at !== product.dataset.updated) {
      location.replace('/producto.html?id=' + encodeURIComponent(product.dataset.slug) + '&vista=completa');
    }
  } catch {
    // La ficha estática sigue disponible si la consulta falla.
  }
})();
