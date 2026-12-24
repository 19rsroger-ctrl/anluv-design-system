(function () {
  'use strict';
  const config = window.ANLUV_SUPABASE || {};
  const $ = s => document.querySelector(s);
  const status = (id, text, error) => { const el = $(id); el.textContent = text || ''; el.className = 'status' + (error ? ' error' : text ? ' ok' : ''); };
  if (!config.url || !config.anonKey || !window.supabase) {
    $('#login-card').innerHTML = '<h2>Falta conectar Supabase</h2><p class="muted">Añade Project URL y anon key en <code>assets/supabase-config.js</code>, luego recarga esta página.</p>';
    return;
  }
  const db = window.supabase.createClient(config.url, config.anonKey);
  let products = [], selectedImage = null, selectedModel3d = null, selectedModel3dIos = null, categories = [], finances = [], sales = [], lots = [];
  function selectPanel(name) {
    const parent = ['bulk','ai','categories'].includes(name) ? 'products' : name;
    document.querySelectorAll('[data-panel-target]').forEach(button => {
      const active = button.dataset.panelTarget === parent;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.panel === name));
    window.scrollTo(0,0);
  }
  function showEntry(id, open) {
    const button = document.querySelector('[data-toggle="' + id + '"]');
    document.getElementById(id).classList.toggle('hidden', !open);
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Cerrar' : (id==='sales-entry' && $('#sale-id').value ? 'Continuar edición' : button.dataset.label);
  }
  selectPanel(location.hash==='#pedidos'?'orders':'products');
  document.querySelectorAll('[data-toggle]').forEach(button => {
    button.dataset.label = button.textContent;
    button.onclick = () => showEntry(button.dataset.toggle, button.getAttribute('aria-expanded') !== 'true');
  });
  document.querySelectorAll('[data-panel-target]').forEach(button => {
    button.onclick = () => selectPanel(button.dataset.panelTarget);
  });
  function showEditor(open) {
    $('#manual-entry').classList.toggle('hidden', !open);
    $('#inventory').classList.toggle('hidden', open);
    $('[data-panel="products"] .page-head').classList.toggle('hidden', open);
    showEntry('add-options', false);
  }
  document.querySelectorAll('[data-method]').forEach(button => button.onclick = () => {
    const method = button.dataset.method;
    showEntry('add-options', false);
    if (method === 'manual') {
      resetForm();
      showEditor(true);
      $('#name').focus();
    } else selectPanel(method);
  });
  function labelCells() {
    document.querySelectorAll('table').forEach(table => {
      const headers = Array.from(table.querySelectorAll('th'), th => th.textContent);
      table.querySelectorAll('td:not([colspan])').forEach(cell => {
        if (headers[cell.cellIndex]) cell.dataset.label = headers[cell.cellIndex];
      });
    });
  }
  const esc = value => String(value || '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const slugify = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const specsToObject = text => (text || '').split(/\n|\|/).reduce((out, line) => { const i = line.indexOf(':'); if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim(); return out; }, {});
  const specsToText = specs => Object.entries(specs || {}).map(([k,v]) => k + ': ' + v).join('\n');
  const row = p => ({ id:p.id, slug:p.slug || slugify(p.name), name:p.name.trim(), brand:p.brand.trim() || null, category:p.category, type:p.type, condition:p.condition, price:Number(p.price), stock:Number(p.stock), shipping:p.shipping.trim() || null, summary:p.summary.trim() || null, specs:specsToObject(p.specs), model_3d_url:p.model_3d_url?.trim() || null, model_3d_ios_url:p.model_3d_ios_url?.trim() || null, model:p.model?.trim() || null, sku:p.sku?.trim() || null, gtin:p.gtin?.trim() || null, mpn:p.mpn?.trim() || null, warranty:p.warranty?.trim() || null, image_alt:p.image_alt?.trim() || null, seo_title:p.seo_title?.trim() || null, seo_description:p.seo_description?.trim() || null, active:p.active });
  async function ensureAdmin() {
    const { data:{ user } } = await db.auth.getUser(); if (!user) return false;
    const { data, error } = await db.from('profiles').select('role').eq('id', user.id).single();
    if (error || data.role !== 'admin') { await db.auth.signOut(); status('#login-status', 'Esta cuenta no tiene rol administrador.', true); return false; }
    $('#login-card').classList.add('hidden'); $('#app').classList.remove('hidden'); $('#logout').classList.remove('hidden'); await Promise.all([loadCategories(),loadProducts(),loadOrders(),loadInquiries()]);
    window.startOrderAlerts?.(db, async () => {
      selectPanel('orders');
      $('#order-filter').value='';
      await loadOrders();
      $('#order-list').scrollIntoView({block:'start'});
    });
    await loadProfitability(); return true;
  }
  function showActivation(isRecovery) { $('#login-card').classList.add('hidden'); $('#activate-card').classList.remove('hidden'); if (isRecovery) { $('#activate-card h2').textContent='Crea tu nueva contraseña'; $('#activate-card .muted').textContent='Elige una contraseña nueva y segura para recuperar el acceso al panel.'; } }
  async function loadCategories(){const {data,error}=await db.from('categories').select('slug,name').order('name');if(error)return status('#category-status','Ejecuta primero la migración de categorías.',true);categories=data||[];
    $('#categories-list').innerHTML = categories.map(c => '<span class="category-chip"><span>' + esc(c.name) + '</span><button type="button" class="category-delete" data-category-delete="' + esc(c.slug) + '" aria-label="Eliminar categoría ' + esc(c.name) + '" title="Eliminar categoría">×</button></span>').join('');
    $('#categories-list').querySelectorAll('[data-category-delete]').forEach(button => button.addEventListener('click', async () => {
      const slug = button.dataset.categoryDelete;
      const category = categories.find(c => c.slug === slug);
      if (!category) return;
      if (products.some(p => p.category === slug)) return status('#category-status', 'Mueve primero los productos de «' + category.name + '» a otra categoría.', true);
      if (!window.confirm('Eliminar la categoría «' + category.name + '»?')) return;
      button.disabled = true;
      try { const {error} = await db.from('categories').delete().eq('slug', slug); if (error) throw error; await loadCategories(); status('#category-status', 'Categoría eliminada.'); }
      catch (err) { button.disabled = false; status('#category-status', err.message || 'No se pudo eliminar.', true); }
    }));
    $('#category-list').innerHTML=[...new Set(['Licencias','Laptops','Celulares',...categories.map(c=>c.name)])].map(name=>'<option value="'+esc(name)+'">').join('');}
  async function ensureCategory(value){const name=(value||'').trim();if(!name)throw new Error('Indica una categoría.');const slug=slugify(name);const {error}=await db.from('categories').upsert({slug,name},{onConflict:'slug'});if(error)throw error;return slug;}
  function filterInventory() {
    const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const isTransit = p => Number(p.stock) <= 0 && [p.shipping,p.summary].some(value => /^(En tránsito|Próximamente|Producto .*próximamente|Disponible próximamente)\b/i.test(value || ''));
    const terms = normalize($('#inventory-query').value.trim()).split(/\s+/);
    let count = 0;
    document.querySelectorAll('#products tr').forEach((row,index) => {
      const p = products[index];
      if (!p) return;
      const text = normalize([p.name,p.brand,p.model,p.sku,p.category].join(' '));
      const matches = {
        active:p.active, hidden:!p.active, transit:isTransit(p), empty:p.stock <= 0 && !isTransit(p),
        licenses:p.type === 'digital' || /^(antivirus|licencias?|software)$/i.test(p.category)
      };
      row.hidden = matches[$('#inventory-filter').value] === false || !terms.every(term => text.includes(term));
      if (!row.hidden) count++;
    });
    $('#empty-inventory').hidden = count > 0 || !products.length;
    $('#product-count').textContent = (count === products.length ? '' : count + ' de ') + products.length + ' productos';
  }
  $('#inventory-query').addEventListener('input', filterInventory);
  $('#inventory-filter').onchange = filterInventory;
  $('#clear-query').onclick = () => {
    $('#inventory-filter').value = '';
    $('#inventory-query').value = '';
    filterInventory();
  };
  function inventoryCells(p) {
      const transit = Number(p.stock) <= 0 && [p.shipping,p.summary].some(value => /^(En tránsito|Próximamente|Producto .*próximamente|Disponible próximamente)\b/i.test(value || ''));
      const visibility = !p.active ? 'Oculto' : p.stock ? 'Publicado' : transit ? 'En tránsito · próximamente' : 'Agotado';
      const color = !p.active ? '' : p.stock ? 'live' : transit ? 'transit' : 'empty';
      const photo = p.image_url ? '<img loading="lazy" alt="" src="' + esc(p.image_url) + '">' : '';
      const info = [p.brand, p.sku || (p.category || '').replaceAll('-', ' ')].filter(Boolean).join(' · ');
      const link = p.active ? '<a href="producto.html?id=' + encodeURIComponent(p.slug) +
        '" target="_blank" rel="noopener" aria-label="Ver ficha de ' + esc(p.name) +
        '" title="Ver ficha pública"><svg viewBox="0 0 24 24"><path d="M5 19 19 5 M6 5h13v13"/></svg></a>' : '';
      return '<td class="name"><div class="item">' + photo + '<div><b>' + esc(p.name) +
        '</b><small>' + esc(info) + '</small></div></div></td><td>' + money(p.price) +
        '</td><td>' + p.stock + '</td><td><span class="pill ' + color + '">' + visibility +
        '</span></td><td><div class="row-actions"><button class="secondary" data-edit="' + p.id +
        '">Editar</button><button type="button" class="secondary" data-visibility="' + p.id +
        '" aria-label="' + (p.active ? 'Ocultar ' : 'Publicar ') + esc(p.name) + '">' +
        (p.active ? 'Ocultar' : 'Publicar') + '</button><details class="row-more"><summary aria-label="Más acciones para ' + esc(p.name) + '">Más</summary><div class="row-menu">' +
        link + '<button type="button" class="danger-action" data-delete="' + p.id + '">Eliminar</button></div></details></div></td>';
  }
  let noticeTimer;
  function notifyVisibility(message) {
    const notice = $('#visibility-notice');
    notice.textContent = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.textContent = ''; }, 4000);
  }
  $('#products').addEventListener('click', async event => {
    const button = event.target.closest('button[data-edit], button[data-visibility], button[data-delete]');
    if (!button || button.disabled) return;
    const product = products.find(p => p.id === (button.dataset.edit || button.dataset.visibility));
    if (button.dataset.delete) {
      const productToDelete = products.find(p => p.id === button.dataset.delete);
      if (!productToDelete) return;
      const menu = button.closest('details');
      menu?.removeAttribute('open');
      if (!window.confirm('¿Eliminar “' + productToDelete.name + '”? Esta acción quitará el producto del catálogo y no se puede deshacer.')) return;
      button.disabled = true;
      try {
        const [{count:saleCount,error:saleError},{count:orderCount,error:orderError}] = await Promise.all([
          db.from('sales').select('id',{count:'exact',head:true}).eq('product_id',productToDelete.id),
          db.from('store_orders').select('id',{count:'exact',head:true}).eq('product_id',productToDelete.id)
        ]);
        if (saleError || orderError) throw new Error('No se pudo verificar el historial del producto. Ocúltalo en vez de eliminarlo.');
        if (saleCount || orderCount) throw new Error('Este producto tiene ventas o pedidos asociados. Ocúltalo para conservar el historial.');
        const {error} = await db.from('products').delete().eq('id',productToDelete.id);
        if (error) throw error;
        products = products.filter(p => p.id !== productToDelete.id);
        await loadProducts();
        notifyVisibility('Producto eliminado del catálogo.');
      } catch (error) {
        notifyVisibility(error.message || 'No se pudo eliminar el producto.');
      } finally {
        button.disabled = false;
      }
      return;
    }
    if (!product) return;
    if (button.dataset.edit) return edit(product);
    const row = button.closest('tr');
    const active = !product.active;
    const original = button.textContent;
    row.querySelectorAll('button').forEach(b => b.disabled = true);
    button.textContent = 'Guardando…';
    try {
      const {data,error} = await db.from('products').update({active})
        .eq('id',product.id).eq('active',product.active).select('active').single();
      if (error || data?.active !== active) throw new Error();
    } catch {
      button.textContent = original;
      row.querySelectorAll('button').forEach(b => b.disabled = false);
      notifyVisibility('No se pudo cambiar la visibilidad. Actualiza el inventario e inténtalo de nuevo.');
      return;
    }
    const restoreFocus = row.contains(document.activeElement);
    product.active = active;
    if (row.isConnected) {
      row.innerHTML = inventoryCells(product);
      labelCells();
      filterInventory();
      if (restoreFocus) (row.hidden ? $('#inventory-filter') : row.querySelector('[data-visibility]')).focus({preventScroll:true});
    } else {
      await loadProducts();
    }
    notifyVisibility(active ? 'Producto publicado en la tienda.' : 'Producto oculto. Puedes volver a publicarlo desde Ocultos.');
  });
  let financeReady = false;
  async function loadProducts() {
    const { data, error } = await db.from('products').select('*').order('created_at', {ascending:false});
    if (error) {
      $('#product-count').textContent = 'No se pudo cargar el inventario. Pulsa Actualizar.';
      return;
    }
    products = data;
    $('#products').innerHTML = products.map(p => '<tr>' + inventoryCells(p) + '</tr>').join('') || '<tr><td colspan="5">Aún no hay productos cargados.</td></tr>';
    filterInventory();
    labelCells();
    const sorted = products.slice().sort((a,b) => a.name.localeCompare(b.name,'es'));
    for (const id of ['order-product','sale-product','lot-product']) {
      const select = document.getElementById(id);
      const current = select.value;
      select.replaceChildren(new Option('Selecciona un producto',''),
        ...sorted.map(p => new Option(p.name + ' · ' + money(p.price), p.id)));
      select.value = current;
    }
  }
  const limaDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(new Date());
  let inquiries=[],editingLead=null,loadVersion=0;
  function resetInquiry(){
    editingLead=null;
    $('#lead-form').reset();
    $('#lead-date').value=limaDay();
    $('#lead-save').textContent='Registrar consulta';
    $('#lead-cancel').hidden=true;
  }
  function renderInquiries(){
    const list=$('#lead-list');
    const today=limaDay();
    const open=r=>!['Ganada','Cerrada'].includes(r.stage);
    const due=r=>open(r)&&r.follow_on<=today;
    const count=inquiries.filter(due).length;
    $('#lead-due').textContent=count?' · '+count+' por atender hoy':'';
    list.replaceChildren();
    const filter=$('#lead-filter').value;
    for(const r of inquiries){
      if(filter==='open'&&!open(r)||filter==='due'&&!due(r)||filter==='done'&&open(r))continue;
      const item=addNode(list,'article');
      const info=addNode(item,'div');
      addNode(info,'strong',r.reference+' · '+r.interest);
      addNode(info,'p',r.request);
      const date=r.follow_on.split('-').reverse().join('/');
      addNode(info,'small',r.stage+(open(r)?' · '+(due(r)?'Por atender · ':'')+date:''),due(r)?'urgent':'muted');
      addNode(item,'button','Editar','secondary').onclick=()=>{
        editingLead=r.id;
        $('#lead-ref').value=r.reference;
        $('#lead-interest').value=r.interest;
        $('#lead-request').value=r.request;
        $('#lead-stage').value=r.stage;
        $('#lead-date').value=r.follow_on;
        $('#lead-cancel').hidden=false;
        $('#lead-save').textContent='Guardar cambios';
        $('#lead-ref').focus();
      };
    }
    if(!list.childElementCount)addNode(list,'p','Sin consultas en esta vista.','muted');
  }
  async function loadInquiries(){
    const version=++loadVersion;
    const {data,error}=await db.from('sales_inquiries').select('*').order('follow_on').order('created_at');
    if(version!==loadVersion)return;
    if(error)return status('#lead-status','No se pudieron consultar los seguimientos.',true);
    inquiries=data;
    renderInquiries();
  }
  resetInquiry();
  $('#lead-filter').onchange=renderInquiries;
  $('#lead-cancel').onclick=resetInquiry;
  $('#lead-form').onsubmit=async event=>{
    event.preventDefault();
    const record={reference:$('#lead-ref').value.trim(),interest:$('#lead-interest').value,request:$('#lead-request').value.trim(),follow_on:$('#lead-date').value,stage:$('#lead-stage').value};
    if(!record.reference||!record.request)return status('#lead-status','Completa la referencia y la solicitud.',true);
    const table=db.from('sales_inquiries');
    $('#lead-save').disabled=true;
    const {error}=await (editingLead?table.update(record).eq('id',editingLead):table.insert(record)).select('id').single();
    $('#lead-save').disabled=false;
    if(error)return status('#lead-status','No se guardó la consulta. Inténtalo nuevamente.',true);
    resetInquiry();
    $('#lead-filter').value=['Ganada','Cerrada'].includes(record.stage)?'done':'open';
    status('#lead-status','Consulta guardada.');
    await loadInquiries();
  };
  const stages = ['Pendiente de pago','Pagado','Por activar','Por enviar','Entregado','Cancelado'];
  stages.forEach(stage => $('#order-filter').add(new Option(stage,stage)));
  function filterOrders() {
    const stage = $('#order-filter').value;
    let count = 0;
    for (const label of document.querySelectorAll('#order-list label')) {
      label.hidden = !!stage && label.querySelector('select').value !== stage;
      label.parentElement.hidden=label.hidden;
      if (!label.hidden) count++;
    }
    if (!$('#order-list p')) return;
    $('#order-list p').textContent = count ? count + (count === 1 ? ' línea de pedido' : ' líneas de pedido') + ' · Las líneas con la misma referencia forman un pedido.' :
      stage ? 'Sin pedidos en este estado.' : 'Aún no hay pedidos registrados.';
  }
  $('#order-filter').onchange = filterOrders;
  async function loadActivity() {
    const output = $('#activity-results');
    output.textContent = 'Cargando actividad…';
    const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(new Date());
    const shift = n=>new Date(Date.parse(today)+86400000*n).toISOString().slice(0,10);
    const days = Number($('#activity-days').value);
    const start = shift(1-days);
    const [{data:events,error},{data:registered,error:failed}] = await Promise.all([
      db.from('store_activity').select('action,item,hits').gte('day',start).order('day',{ascending:false}),
      db.from('sales').select('product_id,sold_at,quantity,unit_sale_price,unit_cost,shipping_charged,shipping_cost,payment_fee,marketing_cost').gte('sold_at',shift(-366)).lte('sold_at',today)
    ]);
    if (error) { output.textContent = 'No se pudo leer la actividad. Vuelve a intentarlo.'; return; }
    const rows = new Map();
    function row(id) {
      if (!rows.has(id)) rows.set(id,{view:0,cart:0,checkout:0,whatsapp:0,inquiry:0,search:0,miss:0,units:0});
      return rows.get(id);
    }
    for (const e of events) row(e.item)[e.action]+=Number(e.hits);
    const categorySales=new Map();
    const renewals=[];
    for (const sale of registered || []) {
      const p = products.find(p=>p.id===sale.product_id);
      if (!p) continue;
      if (sale.sold_at>=start){
        row(p.slug).units+=sale.quantity;
        const name=p.type==='digital'||/^(licencias?|software|antivirus)$/i.test(p.category)?'Licencias':categories.find(c=>c.slug===p.category)?.name||p.category;
        const v=categorySales.get(name)||{units:0,gross:0,profit:0,missing:false};
        const gross=sale.quantity*sale.unit_sale_price;
        v.units+=sale.quantity;
        v.gross+=gross;
        v.profit+=gross+Number(sale.shipping_charged||0)-sale.quantity*sale.unit_cost-sale.shipping_cost-sale.payment_fee-sale.marketing_cost;
        if(!Number(sale.unit_cost))v.missing=true;
        categorySales.set(name,v);
      }
      if (p.slug!=='antivirus-1-ano') continue;
      const date = new Date(sale.sold_at);
      date.setUTCFullYear(date.getUTCFullYear()+1);
      const estimate=date.toISOString().slice(0,10);
      if (estimate>=today && estimate<=shift(30)) renewals.push(estimate+' · '+sale.quantity+' u.');
    }
    const bySales=[...categorySales].sort((a,b)=>b[1].gross-a[1].gross).map(([name,v])=>
      '<tr><td>'+esc(name)+'</td><td>'+v.units+'</td><td>'+money(v.gross)+'</td><td>'+(v.missing?'Revisar costos':money(v.profit))+'</td></tr>').join('');
    const campaigns=['licencias','laptops','celulares'].map(key=>{
      const v=row('@'+key);
      const group=products.filter(p=>key==='licencias'?p.type==='digital'||/^(licencias?|software|antivirus)$/i.test(p.category):
        key==='laptops'?/^(laptops?|notebooks?|macbooks?|portatiles|computadoras-portatiles)$/i.test(p.category):
        /^(celular(es)?|smartphones?|telefonos(-moviles)?|moviles|iphones?)$/i.test(p.category));
      const total=field=>group.reduce((sum,p)=>sum+row(p.slug)[field],0);
      const stock=group.filter(p=>p.active&&p.stock>0).length;
      const title=key[0].toUpperCase()+key.slice(1);
      return '<article><h4>'+title+'</h4><small>'+(stock===0?'Solo cotización':stock===1?'1 producto disponible':stock+' productos disponibles')+'</small>'+
        '<dl>'+[['Sin resultados',v.miss],['Cotizaciones',v.inquiry],['Pedidos iniciados',total('checkout')],['Unidades vendidas',failed?'—':total('units')]]
          .map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+
        '<a href="/?seccion='+key+'" target="_blank" rel="noopener">Ver sección ↗</a>'+
        '<button class="secondary" data-section="'+key+'" type="button">Copiar enlace</button></article>';
    }).join('');
    const records=[...rows].filter(([key])=>!key.startsWith('@')).sort((a,b)=>b[1].checkout-a[1].checkout || b[1].view-a[1].view);
    const activity=records.map(([key,v])=>'<tr><td>'+esc(products.find(p=>p.slug===key)?.name || key)+'</td><td>'+v.view+'</td><td>'+v.cart+'</td><td>'+v.checkout+'</td><td>'+v.whatsapp+'</td><td>'+(failed?'—':v.units)+'</td></tr>').join('');
    const search=['licencias','laptops','celulares','otros'].map(key=>{
      const v=row('@'+key);
      return '<tr><td>'+key+'</td><td>'+(v.search+v.miss)+'</td><td>'+v.miss+'</td><td>'+v.inquiry+'</td></tr>';
    }).join('');
    output.innerHTML = '<div class="campaigns">'+campaigns+'</div><p role="status" id="link-status"></p>'+
      '<p class="muted">Desde '+start+' · Acciones por producto, no visitantes únicos. Las cotizaciones y WhatsApp miden clics, sin confirmar el envío del mensaje. Los pedidos iniciados se cuentan por producto. Las unidades vendidas provienen de Rentabilidad y pueden incluir otros canales.</p>'+
      (bySales?'<h4>Ventas por categoría</h4><p class="muted">Ventas de productos sin envío. La ganancia incluye el saldo de reparto y los costos registrados. Agrupación según la categoría actual.</p><div class="table-wrap"><table><thead><tr><th>Categoría</th><th>Unidades</th><th>Ventas</th><th>Ganancia</th></tr></thead><tbody>'+bySales+'</tbody></table></div>':failed?'':'<p>Sin ventas registradas en este periodo.</p>')+
      (activity?'<div class="table-wrap"><table><thead><tr><th>Producto</th><th>Vistas</th><th>Al carrito</th><th>Pedidos iniciados</th><th>WhatsApp</th><th>Uds. vendidas</th></tr></thead><tbody>'+activity+'</tbody></table></div>':'<p>Sin actividad de productos en este periodo.</p>')+
      '<div class="table-wrap"><table><thead><tr><th>Interés</th><th>Búsquedas</th><th>Sin resultados</th><th>Consultas en el asesor</th></tr></thead><tbody>'+search+'</tbody></table></div>'+
      (failed?'<p>No se pudieron consultar las ventas.</p>':'<h4>Posibles renovaciones de ESET · próximos 30 días</h4><p class="muted">Estimación a un año de la venta. Verifica la fecha real de activación y el permiso de contacto.</p><p>'+(renewals.sort().join(' / ') || 'Sin renovaciones previstas.')+'</p>')+
      (events.length>=1000 || registered?.length>=1000 ? '<p>Datos parciales por límite de filas.</p>':'');
    labelCells();
  }
  $('#activity-results').addEventListener('click',async e=>{
    const button=e.target.closest('[data-section]');
    if(!button)return;
    const link=button.parentElement.querySelector('a').href;
    const notice=$('#link-status');
    try{
      await navigator.clipboard.writeText(link);
      notice.textContent='Enlace copiado · '+link;
    }catch{notice.textContent=link;}
  });
  $('#activity-days').onchange=loadActivity;
  $('#activity-report').ontoggle=()=>{ if ($('#activity-report').open) loadActivity(); };
  $('#refresh-orders').onclick = ()=>{loadOrders();loadInquiries();if ($('#activity-report').open) loadActivity();};
  function addNode(parent,tag,txt,cls) {
    const n=document.createElement(tag);
    if (txt) n.textContent=txt;
    if (cls) n.className=cls;
    parent.append(n);
    return n;
  }
  const parcelFields=['parcel_g','parcel_l','parcel_w','parcel_h'];
  const promoFields=['min1','cap1','min2','cap2','min3','cap3'];
  let zones=[];
  const selector=$('#rate-select');
  function editRate(){
    const r=zones.find(x=>x.zone===selector.value);
    $('#rate-zone').readOnly=!!r;
    $('#rate-zone').value=r?.zone||'';
    $('#rate-fee').value=r?.eta==='Por confirmar'&&!r.enabled&&!r.fee?'':r?.fee??'';
    $('#rate-eta').value=r?.eta||'';
    $('#rate-pause').hidden=!r?.enabled;
  }
  selector.onchange=editRate;
  async function loadRates(selected=selector.value){
    const {data,error}=await db.from('store_rates').select('*').order('zone');
    if(error)return status('#rate-status','No se pudieron cargar las tarifas.',true);
    zones=data.sort((a,b)=>a.zone.localeCompare(b.zone,'es'));
    selector.replaceChildren(new Option('Nueva zona',''));
    for(const r of zones){
      const title=r.zone.replace(/(^| )\p{L}/gu,c=>c.toUpperCase());
      selector.add(new Option(title+' · '+(r.enabled?money(r.fee):'Cotizar'),r.zone));
    }
    selector.value=selected;
    editRate();
  }
  $('#rates').ontoggle=async()=>{
    if(!$('#rates').open)return;
    loadRates();
    const {data,error}=await db.from('delivery_promos').select('*').eq('id',1).single();
    if(error)return status('#promo-status','No se pudieron cargar las promociones.',true);
    for(const key of promoFields)$('#'+key).value=data[key];
    $('#promo-enabled').checked=data.enabled;
    $('#promo-save').disabled=false;
  };
  $('#promo-form').onsubmit=async e=>{
    e.preventDefault();
    const values=Object.fromEntries(promoFields.map(k=>[k,Number($('#'+k).value)]));
    values.enabled=$('#promo-enabled').checked;
    const {min1,min2,min3,cap1,cap2,cap3}=values;
    if(!(min1<min2&&min2<min3&&cap1<=cap2&&cap2<=cap3))return status('#promo-status','Ordena los mínimos y descuentos de menor a mayor.',true);
    e.submitter.disabled=true;
    const {error}=await db.from('delivery_promos').update(values).eq('id',1).select('id').single();
    e.submitter.disabled=false;
    status('#promo-status',error?'No se pudo guardar.':'Promociones actualizadas.',!!error);
  };
  $('#rate-pause').onclick=async e=>{
    const zone=selector.value;
    e.target.disabled=true;
    const {error}=await db.from('store_rates').update({enabled:false}).eq('zone',zone).select('zone').single();
    e.target.disabled=false;
    if(error)return status('#rate-status','No se pudo pausar.',true);
    status('#rate-status','Se cotizará por WhatsApp.');
    await loadRates(zone);
  };
  $('#rate-form').onsubmit=async e=>{
    e.preventDefault();
    const zone=$('#rate-zone').value.trim().replace(/\s+/g,' ').toLocaleLowerCase('es');
    const eta=$('#rate-eta').value.trim();
    if(zone.length<2 || !eta)return status('#rate-status','Completa la zona y el plazo.',true);
    const row={zone,fee:Number($('#rate-fee').value),eta,enabled:true};
    e.submitter.disabled=true;
    const table=db.from('store_rates');
    const {error}=await (selector.value?table.update(row).eq('zone',selector.value):table.insert(row)).select('zone').single();
    e.submitter.disabled=false;
    if(error)return status('#rate-status',error.code==='23505'?'Esa zona ya existe. Selecciónala para editar.':'No se pudo guardar la tarifa.',true);
    status('#rate-status','Tarifa publicada para '+zone+'.');
    await loadRates(zone);
  };

  function orderTools(parent,o){
    const panel=addNode(parent,'details',null,'order-tools');
    const review=o.order_feedback;
    const heading=review?.received ? (review.published?'Reseña publicada':'Reseña por revisar') : 'Invitar a opinar';
    const license=o.products?.type==='digital'||/^(antivirus|licencias?|software)$/.test(o.products?.category);
    addNode(panel,'summary',heading+(license?' · Vencimiento':''));
    if(license){
      const row=addNode(panel,'div',null,'actions');
      addNode(row,'span','Vencimiento confirmado');
      const input=addNode(row,'input');
      input.type='date';
      input.setAttribute('aria-label','Fecha de vencimiento');
      input.value=o.expires_on||'';
      addNode(row,'button','Guardar fecha','secondary').onclick=async()=>{
        const {error}=await db.from('store_orders').update({expires_on:input.value||null}).eq('id',o.id).select('id').single();
        if(error) return status('#order-status','No se pudo guardar la fecha.',true);
        await loadOrders();
      };
      if(o.expires_on){
        addNode(panel,'button','Descargar aviso de calendario','secondary').onclick=()=>{
          const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ANLUV//ES','BEGIN:VEVENT','UID:'+o.id+'@anluv.com',
            'DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z','DTSTART;VALUE=DATE:'+o.expires_on.replaceAll('-',''),
            'SUMMARY:Renovar licencia ANLUV '+o.id.slice(0,8),'BEGIN:VALARM','TRIGGER:-P7D','ACTION:DISPLAY',
            'DESCRIPTION:La licencia vence en siete días','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
          const link=document.createElement('a');
          link.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}));
          link.download='renovacion-'+o.id.slice(0,8)+'.ics';
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),2000);
        };
      }
    }
    const msg=addNode(panel,'div',null,'muted');
    msg.setAttribute('role','status');
    if(review?.received){
      msg.textContent=review.stars+'/5 · '+review.body;
      addNode(panel,'button',review.published?'Ocultar reseña':'Publicar reseña','secondary').onclick=async()=>{
        const {error}=await db.from('order_feedback').update({published:!review.published}).eq('order_id',o.id).select('published').single();
        if(error) msg.textContent='No se pudo actualizar la reseña.';
        else await loadOrders();
      };
      return;
    }
    if(!review){
      addNode(panel,'button','Crear enlace privado','secondary').onclick=async e=>{
        e.currentTarget.disabled=true;
        const {error}=await db.from('order_feedback').insert({order_id:o.id});
        if(error) return msg.textContent='No se pudo crear. Actualiza Pedidos.';
        await loadOrders(o.id);
      };
      return;
    }
    if(new Date(review.valid_until)<=new Date()) return msg.textContent='Invitación vencida.';
    msg.textContent='Comparte este enlace únicamente con quien compró. Válido hasta '+new Date(review.valid_until).toLocaleDateString('es-PE')+'.';
    const link=addNode(panel,'input');
    link.readOnly=true;
    link.setAttribute('aria-label','Enlace de reseña');
    link.value='https://anluv.com/producto.html?id='+encodeURIComponent(o.products.slug)+'#opinar='+review.invite;
    addNode(panel,'button','Copiar enlace','secondary').onclick=async()=>{
      try {await navigator.clipboard.writeText(link.value);msg.textContent='Enlace copiado.';}
      catch {link.select();msg.textContent='Copia el enlace seleccionado.';}
    };
  }
  async function loadCare(){
    const host=$('#cases');
    const {data,error}=await db.from('care_cases').select('*').order('created_at',{ascending:false});
    host.replaceChildren();
    if(error){host.textContent='No se pudieron cargar las solicitudes.';return;}
    $('#care-count').textContent=data.filter(row=>row.state!=='Cerrado').length+' abiertos';
    if(!data.length)host.textContent='Todavía no hay solicitudes.';
    for(const row of data){
      const box=addNode(host,'details');
      addNode(box,'summary',row.kind+' N.º '+row.number+' · '+row.state+' · '+new Date(row.created_at).toLocaleDateString('es-PE',{timeZone:'America/Lima'}));
      const info=addNode(box,'div');
      info.style.overflowWrap='anywhere';
      for(const [name,value] of Object.entries(row.info))if(value)addNode(info,'p',name+' · '+value);
      const link=addNode(box,'a','Redactar respuesta por correo');
      link.href='mailto:'+encodeURIComponent(row.info.correo).replace('%40','@')+'?subject='+encodeURIComponent('ANLUV · caso '+row.number);
      const form=addNode(box,'form',null,'grid');
      const field=(title,type,value)=>{
        const label=addNode(form,'label',title);
        const input=addNode(label,type==='select'||type==='textarea'?type:'input');
        if(type==='number'){input.type=type;input.min='0';input.step='0.01';input.required=true;}
        if(type!=='select')input.value=value|| (type==='number'?'0':'');
        return input;
      };
      const stage=field('Estado','select');
      for(const state of ['Recibido','En revisión','Aprobado','En devolución','Reembolsado','Respondido','Cerrado'])stage.add(new Option(state,state,false,row.state===state));
      const notes=field('Respuesta y seguimiento interno','textarea',row.response);
      const refund=field('Reembolso ya pagado (S/)','number',row.refunded);
      const expense=field('Gastos adicionales (S/)','number',row.expense);
      const recovered=field('Costo de mercadería recuperada (S/)','number',row.recovered);
      let product,quantity;
      if(row.restocked)addNode(form,'p','Reintegrado · '+row.units+' × '+(products.find(p=>p.id===row.restocked)?.name||row.restocked));
      else{
        product=field('Reingreso al inventario','select');
        product.add(new Option('Sin reingreso',''));
        for(const p of products)product.add(new Option(p.name,p.id));
        quantity=field('Unidades verificadas para reventa','number',0);
        quantity.step='1';quantity.max='100';
      }
      addNode(form,'p','Registra importes acumulados solo si la venta figura en Ventas. Guardar no envía correos ni transfiere dinero. Responde los reclamos y quejas en un máximo de 15 días hábiles.','muted');
      const save=addNode(form,'button','Guardar seguimiento');
      const msg=addNode(form,'p');
      form.onsubmit=async e=>{
        e.preventDefault();
        const qty=Number(quantity?.value||0),item=product?.value||null;
        if(Boolean(qty)!==Boolean(item)){msg.textContent='Elige producto y cantidad para reponer.';return;}
        if(qty&&!confirm('¿Reponer '+qty+' unidades de '+product.selectedOptions[0].text+'? Solo se permite una reposición por caso.'))return;
        save.disabled=true;
        const {error}=await db.rpc('resolve_case',{ticket:row.id,previous:row.updated_at,stage:stage.value,answer:notes.value,refund:+refund.value,cost:+expense.value,credit:+recovered.value,item,qty});
        save.disabled=false;
        if(error){msg.textContent='No se guardó. Actualiza el panel y revisa los datos.';return;}
        await Promise.all([loadCare(),qty?loadProducts():loadProfitability()]);
      };
      box.ontoggle=async()=>{
        if(!box.open||box.dataset.checked)return;
        box.dataset.checked='1';
        const bucket=db.storage.from('care-private');
        const files=await bucket.list(row.id);
        for(const file of files.data||[]){
          const button=addNode(box,'button','Ver foto '+file.name,'secondary');
          button.onclick=async()=>{
            const {data,error}=await bucket.createSignedUrl(row.id+'/'+file.name,90);
            if(error){msg.textContent='No se pudo abrir la imagen.';return;}
            const img=addNode(box,'img');img.style.maxWidth='100%';img.alt='Evidencia '+file.name;img.src=data.signedUrl;
          };
        }
      };
    }
  }
  async function loadOrders(expand) {
    loadCare();
    const {data,error} = await db.from('store_orders').select('id,reference,stage,created_at,consent_on,freight,destination,street,web_id,units,unit_pen,basket_pen,customer_phone,payment_method,request_details,expires_on,products(name,slug,type,category),order_feedback(invite,valid_until,received,body,stars,published)').order('created_at',{ascending:false});
    if (error?.code === 'PGRST205' || error?.code === '42P01') {
      $('[data-panel-target="orders"]').hidden = true;
      selectPanel('products');
      return;
    }
    if (error) return status('#order-status','No se pudo leer pedidos. Comprueba la conexión y la migración de pedidos.',true);
    document.dispatchEvent(new CustomEvent('orders-loaded',{detail:data.find(o=>o.web_id)?.web_id||null}));
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(new Date());
    const limit=new Date(Date.parse(today)+30*86400000).toISOString().slice(0,10);
    const due=data.filter(o=>o.stage==='Entregado' && o.expires_on && o.expires_on<=limit).sort((a,b)=>a.expires_on.localeCompare(b.expires_on));
    const host=$('#due');
    host.replaceChildren();
    host.hidden=!due.length;
    const tab=$('[data-panel-target="orders"]');
    const pending=new Set(data.filter(o=>o.web_id && o.stage==='Pendiente de pago').map(o=>o.web_id));
    const count=due.length+pending.size;
    const badge=$('#orders-count');
    badge.hidden=!count;
    badge.textContent=count>99?'99+':String(count);
    tab.setAttribute('aria-label',count?'Pedidos, '+count+(count===1?' aviso pendiente':' avisos pendientes'):'Pedidos');
    if(pending.size){
      host.hidden=false;
      addNode(host,'strong','Pedidos web pendientes de pago · '+pending.size);
      addNode(host,'p','Confirma disponibilidad, envío y pago. Actualiza cada línea del pedido y registra la venta por separado en Ventas.');
    }
    if(due.length){
      addNode(host,'h3','Licencias vencidas o por vencer en 30 días');
      for(const o of due) addNode(host,'div',o.expires_on+' · '+o.reference+' · '+o.products.name+(o.expires_on<today?' · Vencida':''));
    }
    $('#order-list').replaceChildren();
    const summary = document.createElement('p');
    $('#order-list').append(summary);
    for (const order of data) {
      const label = document.createElement('label');
      label.textContent = order.reference + ' · ' + (order.products?.name || 'Producto');
      const select = document.createElement('select');
      stages.forEach(stage => select.add(new Option(stage,stage,false,stage === order.stage)));
      select.onchange = async () => {
        select.disabled = true;
        const result = await db.from('store_orders').update({stage:select.value}).eq('id',order.id).eq('stage',order.stage).select('id').single();
        if (result.error) status('#order-status','No se guardó el estado. Revisa el pedido actualizado.',true);
        await loadOrders();
      };
      label.append(select);
      const wrapper=addNode($('#order-list'),'div');
      wrapper.append(label);
      if(order.web_id){
        const date=new Date(order.created_at).toLocaleString('es-PE',{timeZone:'America/Lima'});
        addNode(wrapper,'strong',order.units+' × S/ '+Number(order.unit_pen).toFixed(2)+' · '+order.payment_method);
        addNode(wrapper,'div',date+' · Subtotal del pedido completo sin envío S/ '+Number(order.basket_pen).toFixed(2));
        if(order.destination)addNode(wrapper,'div',order.destination+' '+(order.street||'')+(order.freight===null?' · Cotización pendiente':' · Total del pedido '+money(Number(order.basket_pen)+Number(order.freight))));
        if(order.consent_on)addNode(wrapper,'div','Condiciones de licencia aceptadas · '+new Date(order.consent_on).toLocaleString('es-PE',{timeZone:'America/Lima'}));
        const detail=addNode(wrapper,'div',order.request_details,'muted');
        detail.style.cssText='white-space:pre-line;overflow-wrap:anywhere';
        const contact=addNode(wrapper,'a','Coordinar por WhatsApp · '+order.customer_phone);
        contact.href='https://wa.me/51'+order.customer_phone+'?text='+encodeURIComponent('Hola, te escribo de ANLUV por tu pedido '+order.reference+'.');
        contact.target='_blank';
        contact.rel='noopener';
      }
      if(order.stage==='Entregado' && order.products?.slug){
        orderTools(wrapper,order);
        if(expand===order.id) wrapper.querySelector('details').open=true;
      }
    }
    filterOrders();
  }
  $('#order-form').onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      const {error} = await db.from('store_orders').insert({product_id:$('#order-product').value,reference:$('#order-reference').value.trim()});
      if (error) throw error;
      event.target.reset();
      showEntry('order-entry',false);
      $('#order-filter').value = '';
      status('#order-status','Pedido registrado.');
      await loadOrders();
    } catch (error) { status('#order-status',error.message,true); }
    finally { button.disabled = false; }
  };
  const money = value => 'S/ ' + Number(value || 0).toFixed(2);
  async function loadProfitability() {
    const [{data:financeRows,error:financeError},{data:saleRows,error:saleError},{data:lotRows,error:lotError}] = await Promise.all([db.from('product_finances').select('*'),db.from('sales').select('*').order('sold_at',{ascending:false}),db.from('purchase_lots').select('*').order('purchased_at',{ascending:true})]);
    if (financeError || saleError || lotError) {
      financeReady = !financeError;
      if (financeReady) finances = financeRows || [];
      status('#finance-status','No se pudieron cargar los datos. Pulsa Actualizar.',true);
      return;
    }
    financeReady = true;
    status('#finance-status','');
    finances=financeRows||[]; sales=saleRows||[]; lots=lotRows||[];
    const revenue=sales.reduce((sum,s)=>sum+Number(s.unit_sale_price)*Number(s.quantity)+Number(s.shipping_charged||0),0);
    const costs=sales.reduce((sum,s)=>sum+Number(s.unit_cost)*Number(s.quantity)+Number(s.shipping_cost)+Number(s.payment_fee)+Number(s.marketing_cost),0);
    const adjustments=await db.from('care_cases').select('refunded,expense,recovered');
    const impact=(adjustments.data||[]).reduce((t,r)=>t+Number(r.refunded)+Number(r.expense)-Number(r.recovered),0);
    const profit=revenue-costs-impact;
    const charged=sales.reduce((n,s)=>n+Number(s.shipping_charged||0),0);
    const paid=sales.reduce((n,s)=>n+Number(s.shipping_cost||0),0);
    $('#shipping-kpis').innerHTML=[['Cobrado a clientes',charged],['Pagado por reparto',paid],['Saldo de envíos',charged-paid]]
      .map(([label,value])=>'<article class="profit-kpi"><span>'+label+'</span><b>'+money(value)+'</b></article>').join('');
    $('#profit-kpis').innerHTML='<article class="profit-kpi"><span>Ingresos con envío</span><b>'+money(revenue)+'</b></article><article class="profit-kpi"><span>Costos registrados</span><b>'+money(costs)+'</b></article><article class="profit-kpi '+(profit>=0?'positive':'negative')+'"><span>Ganancia operativa</span><b>'+money(profit)+'</b></article>';
    addNode($('#profit-kpis'),'p',adjustments.error?'No se incluyeron devoluciones.':'Impacto neto de posventa incluido en la ganancia global · '+money(-impact),'muted');
    $('#profit-products').innerHTML=products.map(p=>{const f=finances.find(x=>x.product_id===p.id)||{};
      if (!(Number(f.cost_price)>0)) return '<tr><td class="name"><b>'+esc(p.name)+'</b></td><td>'+money(p.price)+'</td><td>Sin costo registrado</td><td>Pendiente</td></tr>';
      const cost=Number(f.cost_price||0)+Number(f.packaging_cost||0)+Number(f.shipping_cost||0)+Number(f.marketing_cost||0)+(Number(p.price)*Number(f.payment_fee_percent||0)/100);const margin=Number(p.price)-cost;return '<tr><td class="name"><b>'+esc(p.name)+'</b></td><td>'+money(p.price)+'</td><td>'+money(cost)+'</td><td class="'+(margin>=0?'status ok':'status error')+'">'+money(margin)+' ('+(p.price?Math.round(margin/p.price*100):0)+'%)</td></tr>';}).join('')||'<tr><td colspan="4" class="muted">Aún no hay productos.</td></tr>';
    $('#sales').innerHTML=sales.map(s=>{const p=products.find(x=>x.id===s.product_id);return '<tr><td>'+esc(s.sold_at)+'</td><td class="name"><b>'+esc(p?.name||'Producto eliminado')+'</b><br>Envío cobrado '+money(s.shipping_charged||0)+' · pagado '+money(s.shipping_cost)+'</td><td>'+money(s.unit_sale_price)+'</td><td>'+s.quantity+'</td><td><button class="secondary" type="button" data-edit-sale="'+s.id+'">Editar</button></td></tr>';}).join('')||'<tr><td colspan="5" class="muted">Aún no hay ventas registradas.</td></tr>';
    document.querySelectorAll('[data-edit-sale]').forEach(button=>button.addEventListener('click',()=>editSale(sales.find(s=>s.id===button.dataset.editSale))));
    $('#lots').innerHTML=lots.slice().reverse().map(l=>{const p=products.find(x=>x.id===l.product_id);return '<tr><td class="name"><b>'+esc(p?.name||'Producto')+'</b><br><span class="muted">'+l.purchased_at+' · US$ '+Number(l.unit_cost_usd).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:4})+' × '+Number(l.exchange_rate).toFixed(4)+'</span></td><td>'+l.quantity_remaining+' / '+l.quantity_received+'</td><td>'+money(l.unit_landed_pen)+'</td></tr>';}).join('')||'<tr><td colspan="3" class="muted">Aún no hay lotes registrados.</td></tr>';
    labelCells();
  }
  let gallery=[];
  function clearGallery(urls=[]){
    for(const item of gallery)if(item.file)URL.revokeObjectURL(item.preview);
    gallery=urls.map(url=>({url}));
    $('#gallery-input').value='';
    $('#gallery-edit').open=false;
    status('#gallery-status','');
    renderGallery();
  }
  function renderGallery(){
    $('#gallery-count').textContent='('+gallery.length+'/6)';
    const list=$('#gallery-items');
    list.replaceChildren();
    gallery.forEach((item,index)=>{
      const tile=addNode(list,'div');
      const img=addNode(tile,'img');
      img.src=item.preview||item.url;
      img.alt='Foto adicional '+(index+1);
      const button=(label,fn)=>{
        const b=addNode(tile,'button',label,'secondary');
        b.type='button';
        b.onclick=fn;
      };
      if(index)button('Mover antes',()=>{
        gallery.splice(index,1);
        gallery.splice(index-1,0,item);
        renderGallery();
      });
      button('Quitar',()=>{
        if(item.file)URL.revokeObjectURL(item.preview);
        gallery.splice(index,1);
        status('#gallery-status','Se quitará de la ficha al guardar.');
        renderGallery();
      });
    });
  }
  $('#gallery-input').onchange=e=>{
    const files=[...e.target.files];
    e.target.value='';
    if(gallery.length+files.length>6||files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024))
      return status('#gallery-status','Admite hasta seis fotos JPG, PNG o WebP de 5 MB cada una.',true);
    for(const file of files)gallery.push({file,preview:URL.createObjectURL(file)});
    status('#gallery-status','Guarda el producto para publicar las fotos.');
    renderGallery();
  };
  async function galleryUrls(){
    const urls=[];
    for(const item of gallery){
      if(!item.url)item.url=await uploadImage(item.file);
      urls.push(item.url);
    }
    return urls;
  }
  function resetForm() { clearGallery(); $('#product-form').reset(); $('#product-id').value=''; $('#active').checked=true; ['#cost-price','#packaging-cost','#default-shipping-cost','#payment-fee-percent','#marketing-cost'].forEach(id=>$(id).value=0); selectedImage=null; selectedModel3d=null; selectedModel3dIos=null; $('#image-preview').innerHTML=''; $('#model-3d-preview').innerHTML=''; $('#model-3d-ios-preview').innerHTML=''; $('#form-title').textContent='Agregar producto'; showEditor(false); status('#form-status',''); }
  function edit(p) { if (!financeReady) return status('#inventory-status','Espera a que carguen los costos. Si el problema persiste, actualiza Ganancias.',true);
    resetForm();
    clearGallery(p.gallery_urls||[]); showEditor(true); selectPanel('products'); $('#product-id').value=p.id; $('#name').value=p.name; $('#brand').value=p.brand||''; $('#category').value=categories.find(c=>c.slug===p.category)?.name || p.category; $('#type').value=p.type; $('#condition').value=p.condition; $('#price').value=p.price; $('#stock').value=p.stock; $('#shipping').value=p.shipping||''; for(const key of parcelFields)$('#'+key).value=p[key]??''; $('#summary').value=p.summary||''; $('#specs').value=specsToText(p.specs); $('#model').value=p.model||''; $('#sku').value=p.sku||''; $('#gtin').value=p.gtin||''; $('#mpn').value=p.mpn||''; $('#warranty').value=p.warranty||''; $('#image-alt').value=p.image_alt||''; $('#seo-title').value=p.seo_title||''; $('#seo-description').value=p.seo_description||''; $('#active').checked=p.active; const finance=finances.find(f=>f.product_id===p.id)||{}; $('#cost-price').value=finance.cost_price||0; $('#packaging-cost').value=finance.packaging_cost||0; $('#default-shipping-cost').value=finance.shipping_cost||0; $('#payment-fee-percent').value=finance.payment_fee_percent||0; $('#marketing-cost').value=finance.marketing_cost||0; selectedModel3d=null; selectedModel3dIos=null; $('#image-preview').innerHTML=p.image_url?'<img src="'+esc(p.image_url)+'" alt="Foto actual">':''; $('#model-3d-preview').innerHTML=p.model_3d_url?'<span class="muted">Modelo 3D publicado</span>':''; $('#model-3d-ios-preview').innerHTML=p.model_3d_ios_url?'<span class="muted">Versión para iPhone publicada</span>':''; $('#form-title').textContent='Editar producto'; $('#cancel-edit').classList.remove('hidden'); window.scrollTo({top:0,behavior:'smooth'}); }
  function uniqueUploadId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    if (globalThis.crypto?.getRandomValues) {
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
  async function uploadImage(file) { const ext=(file.name.split('.').pop()||'jpg').toLowerCase(); const path='products/'+uniqueUploadId()+'.'+ext; const {error}=await db.storage.from('product-images').upload(path,file,{upsert:false,contentType:file.type}); if(error) throw error; return db.storage.from('product-images').getPublicUrl(path).data.publicUrl; }
  async function uploadModel3d(file, format) { if (file.size > 25 * 1024 * 1024) throw new Error('El modelo 3D excede 25 MB. Optimízalo antes de subirlo.'); const ext=(file.name.split('.').pop()||format).toLowerCase(); if (ext !== format) throw new Error('Selecciona un archivo .'+format+'.'); const path='models-3d/'+uniqueUploadId()+'.'+ext; const contentType=format === 'glb' ? 'model/gltf-binary' : 'model/vnd.usdz+zip'; const {error}=await db.storage.from('product-images').upload(path,file,{upsert:false,contentType}); if(error) throw error; return db.storage.from('product-images').getPublicUrl(path).data.publicUrl; }
  $('#login-form').addEventListener('submit', async e => { e.preventDefault(); status('#login-status','Ingresando…'); const {error}=await db.auth.signInWithPassword({email:$('#email').value,password:$('#password').value}); if(error) return status('#login-status',error.message,true); if(await ensureAdmin()) status('#login-status',''); });
  $('#activate-form').addEventListener('submit', async e => { e.preventDefault(); const password=$('#new-password').value; if(password !== $('#confirm-password').value) return status('#activate-status','Las contraseñas no coinciden.',true); status('#activate-status','Guardando contraseña…'); const {error}=await db.auth.updateUser({password}); if(error) return status('#activate-status',error.message,true); history.replaceState(null,'',location.pathname); status('#activate-status','Contraseña creada.'); await ensureAdmin(); });
  $('#logout').addEventListener('click', async e=>{e.preventDefault();await db.auth.signOut();location.reload();});
  $('#image').addEventListener('change', e=>{selectedImage=e.target.files[0]||null; $('#image-preview').innerHTML=selectedImage?'<span class="muted">Foto lista: '+esc(selectedImage.name)+'</span>':'';});
  $('#model-3d').addEventListener('change', e=>{selectedModel3d=e.target.files[0]||null; $('#model-3d-preview').innerHTML=selectedModel3d?'<span class="muted">Modelo GLB listo: '+esc(selectedModel3d.name)+'</span>':'';});
  $('#model-3d-ios').addEventListener('change', e=>{selectedModel3dIos=e.target.files[0]||null; $('#model-3d-ios-preview').innerHTML=selectedModel3dIos?'<span class="muted">Modelo USDZ listo: '+esc(selectedModel3dIos.name)+'</span>':'';});
  $('#cancel-edit').addEventListener('click',resetForm); $('#refresh').onclick = async () => { status('#inventory-status',''); await loadProducts(); await loadProfitability(); };
  $('#refresh-profit').addEventListener('click',loadProfitability);
  $('#sale-product').addEventListener('change',()=>{const p=products.find(x=>x.id===$('#sale-product').value);if(p)$('#sale-price').value=p.price;});
  function resetSaleForm(){ $('#sale-form').reset(); $('#sale-id').value=''; $('#sale-date').value=new Date().toISOString().slice(0,10); $('#sale-form-title').textContent='Registrar venta'; $('#save-sale').textContent='Registrar venta'; $('#cancel-sale-edit').classList.add('hidden'); status('#sale-status',''); }
  function editSale(sale){ if(!sale)return; showEntry('sales-entry',true); $('#sale-id').value=sale.id; $('#sale-product').value=sale.product_id; $('#sale-quantity').value=sale.quantity; $('#sale-price').value=sale.unit_sale_price; $('#sale-charged').value=sale.shipping_charged||0; $('#sale-shipping-cost').value=sale.shipping_cost||0; $('#sale-payment-fee').value=sale.payment_fee||0; $('#sale-marketing-cost').value=sale.marketing_cost||0; $('#sale-date').value=sale.sold_at; $('#sale-notes').value=sale.notes||''; $('#sale-form-title').textContent='Corregir venta registrada'; $('#save-sale').textContent='Guardar corrección'; $('#cancel-sale-edit').classList.remove('hidden'); $('#sale-form').scrollIntoView({behavior:'smooth',block:'center'}); }
  $('#cancel-sale-edit').onclick = () => { resetSaleForm(); showEntry('sales-entry',false); };
  $('#lot-unit-usd').step='0.001'; $('#lot-unit-usd').inputMode='decimal'; $('#lot-exchange-rate').inputMode='decimal';
  const exchangeRateNote=document.createElement('small'); exchangeRateNote.id='exchange-rate-note'; exchangeRateNote.className='exchange-rate-note'; exchangeRateNote.textContent='Selecciona una fecha para consultar una referencia.'; $('#lot-exchange-rate').insertAdjacentElement('afterend',exchangeRateNote);
  async function loadReferenceExchangeRate(){const date=$('#lot-date').value;if(!date){exchangeRateNote.textContent='Selecciona una fecha para consultar una referencia.';return}exchangeRateNote.textContent='Consultando tipo de cambio referencial…';try{const response=await fetch('https://api.frankfurter.dev/v2/rate/USD/PEN?date='+encodeURIComponent(date));if(!response.ok)throw new Error('No disponible');const data=await response.json();if(!data?.rate)throw new Error('Sin tasa');$('#lot-exchange-rate').value=Number(data.rate).toFixed(4);exchangeRateNote.textContent='Referencia USD/PEN del '+data.date+'. Cámbialo por el tipo de cambio que realmente pagaste si fue distinto.'}catch{exchangeRateNote.textContent='No se pudo obtener una referencia. Ingresa el tipo de cambio que realmente pagaste.'}}
  $('#lot-date').addEventListener('change',loadReferenceExchangeRate);
  $('#lot-form').addEventListener('submit',async e=>{e.preventDefault();const qty=Number($('#lot-quantity').value),usd=Number($('#lot-unit-usd').value),rate=Number($('#lot-exchange-rate').value),extra=Number($('#lot-freight').value||0)+Number($('#lot-duties').value||0)+Number($('#lot-other-costs').value||0);const {error}=await db.from('purchase_lots').insert({product_id:$('#lot-product').value,purchased_at:$('#lot-date').value,supplier:$('#lot-supplier').value.trim()||null,quantity_received:qty,quantity_remaining:qty,unit_cost_usd:usd,exchange_rate:rate,freight_cost:$('#lot-freight').value||0,duties_cost:$('#lot-duties').value||0,other_cost:$('#lot-other-costs').value||0,unit_landed_pen:usd*rate+extra/qty,notes:$('#lot-notes').value.trim()||null});if(error)return status('#lot-status',error.message,true);e.target.reset();$('#lot-date').value=new Date().toISOString().slice(0,10);showEntry('lots-entry',false);status('#lot-status','Lote histórico guardado.');await loadProfitability();});
  $('#sale-form').addEventListener('submit',async e=>{e.preventDefault();const product=products.find(p=>p.id===$('#sale-product').value);if(!product)return;const existing=sales.find(s=>s.id===$('#sale-id').value);const f=finances.find(x=>x.product_id===product.id)||{};const qty=Number($('#sale-quantity').value);const price=Number($('#sale-price').value);const payment=Number($('#sale-payment-fee').value||price*qty*Number(f.payment_fee_percent||0)/100);const payload={product_id:product.id,quantity:qty,unit_sale_price:price,unit_cost:existing?.unit_cost??(Number(f.cost_price||0)+Number(f.packaging_cost||0)),shipping_charged:Number($('#sale-charged').value||0),shipping_cost:Number($('#sale-shipping-cost').value||f.shipping_cost||0),payment_fee:payment,marketing_cost:Number($('#sale-marketing-cost').value||f.marketing_cost||0),sold_at:$('#sale-date').value,notes:$('#sale-notes').value.trim()||null};const {error}=existing?await db.from('sales').update(payload).eq('id',existing.id):await db.from('sales').insert(payload);if(error)return status('#sale-status',error.message,true);const message=existing?'Venta corregida. La ganancia ya fue recalculada.':'Venta registrada.';resetSaleForm();showEntry('sales-entry',false);status('#sale-status',message);await loadProfitability();});
  $('#sale-date').value=new Date().toISOString().slice(0,10);
  $('#lot-date').value=new Date().toISOString().slice(0,10);
  $('#product-form').addEventListener('submit', async e => { e.preventDefault(); const button=e.submitter; button.disabled=true; $('#cancel-edit').disabled=true; status('#form-status','Guardando…'); try { let imageUrl, model3dUrl, model3dIosUrl; const existing=products.find(p=>p.id===$('#product-id').value); if(selectedImage) imageUrl=await uploadImage(selectedImage); if(selectedModel3d) model3dUrl=await uploadModel3d(selectedModel3d,'glb'); if(selectedModel3dIos) model3dIosUrl=await uploadModel3d(selectedModel3dIos,'usdz'); const product=row({id:$('#product-id').value,slug:existing?.slug,name:$('#name').value,brand:$('#brand').value,category:categories.find(c=>c.name===$('#category').value)?.slug || await ensureCategory($('#category').value),type:$('#type').value,condition:$('#condition').value,price:$('#price').value,stock:$('#stock').value,shipping:$('#shipping').value,summary:$('#summary').value,specs:$('#specs').value,model_3d_url:model3dUrl || existing?.model_3d_url || '',model_3d_ios_url:model3dIosUrl || existing?.model_3d_ios_url || '',model:$('#model').value,sku:$('#sku').value,gtin:$('#gtin').value,mpn:$('#mpn').value,warranty:$('#warranty').value,image_alt:$('#image-alt').value,seo_title:$('#seo-title').value,seo_description:$('#seo-description').value,active:$('#active').checked}); for(const key of parcelFields)product[key]=Number($('#'+key).value)||null; product.gallery_urls=await galleryUrls(); if(imageUrl) product.image_url=imageUrl; else if(existing && existing.image_url) product.image_url=existing.image_url; const isEditing=Boolean(product.id); if(!isEditing) delete product.id;
    const request = isEditing ? db.from('products').update(product).eq('id',product.id) :
      db.from('products').insert(product);
    const {data:saved,error} = await request.select('id').single();
    if (error) throw error;
    $('#product-id').value = saved.id;
    const finance={cost_price:Number($('#cost-price').value||0),packaging_cost:Number($('#packaging-cost').value||0),shipping_cost:Number($('#default-shipping-cost').value||0),payment_fee_percent:Number($('#payment-fee-percent').value||0),marketing_cost:Number($('#marketing-cost').value||0)};
    const result = await db.from('product_finances').upsert({...finance,product_id:saved.id},{onConflict:'product_id'});
    await Promise.all([loadCategories(),loadProducts()]);
    if (result.error) throw new Error('Producto guardado. Revisa los costos y vuelve a guardar. ' + result.error.message);
    resetForm();
    window.scrollTo(0,0);
    status('#inventory-status', product.active ? 'Producto publicado.' : 'Producto guardado como oculto.');
    await loadProfitability();
 } catch(err) {status('#form-status',err.message||'No se pudo guardar.',true);} finally {button.disabled=false; $('#cancel-edit').disabled=false;} });
  function parseCSV(text) { const rows=[]; let row=[], cell='', quote=false; for(let i=0;i<text.length;i++){const ch=text[i],next=text[i+1];if(ch==='"'&&quote&&next==='"'){cell+='"';i++;}else if(ch==='"'){quote=!quote;}else if(ch===','&&!quote){row.push(cell.trim());cell='';}else if((ch==='\n'||ch==='\r')&&!quote){if(ch==='\r'&&next==='\n')i++;row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell='';}else cell+=ch;}if(cell||row.length){row.push(cell.trim());rows.push(row);}const headers=rows.shift().map(h=>h.replace(/^\uFEFF/,'').toLowerCase());return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||''])));}
  $('#import-csv').addEventListener('click', async () => { const file=$('#csv').files[0]; if(!file)return status('#csv-status','Elige un archivo CSV primero.',true); const rows=parseCSV(await file.text()); const required=['name','category','type','condition','price','stock']; const invalid=rows.filter(r=>required.some(k=>!r[k])||!['fisico','digital'].includes(r.type)||!['nuevo','reacondicionado','usado','openbox','repuestos'].includes(r.condition)||Number(r.price)<0||Number(r.stock)<0); $('#csv-preview').textContent=rows.length+' filas detectadas'+(invalid.length?' · '+invalid.length+' con errores':' · listas para importar')+'.'; if(invalid.length)return status('#csv-status','Corrige las filas inválidas antes de importar.',true); status('#csv-status','Creando categorías e importando…'); try { for(const category of [...new Set(rows.map(r=>r.category))]) await ensureCategory(category); const payload=rows.map(r=>({slug:slugify(r.slug||r.name),name:r.name,brand:r.brand||null,category:slugify(r.category),type:r.type,condition:r.condition,price:Number(r.price),stock:Number(r.stock),shipping:r.shipping||null,summary:r.summary||null,image_url:r.image_url||null,model_3d_url:r.model_3d_url||null,model_3d_ios_url:r.model_3d_ios_url||null,model:r.model||null,sku:r.sku||null,gtin:r.gtin||null,mpn:r.mpn||null,warranty:r.warranty||null,image_alt:r.image_alt||null,seo_title:r.seo_title||null,seo_description:r.seo_description||null,active:!['false','0','no'].includes((r.active||'true').toLowerCase()),specs:specsToObject(r.specs)})); const {error}=await db.from('products').upsert(payload,{onConflict:'slug'}); if(error)throw error; status('#csv-status',payload.length+' productos importados correctamente.'); await loadCategories(); await loadProducts(); } catch(err) {status('#csv-status',err.message||'No se pudo importar.',true);} });
  $('#add-category').addEventListener('click',async()=>{try{await ensureCategory($('#new-category').value);$('#new-category').value='';await loadCategories();status('#category-status','Categoría creada.');}catch(err){status('#category-status',err.message||'No se pudo crear.',true)}});
  let aiDrafts=[];
  const aiOptions={category:['','laptops','componentes','licencias','accesorios','audio','scooters-electricos'],type:['','fisico','digital'],condition:['','nuevo','reacondicionado','usado','openbox','repuestos']};
  const aiLabel={category:'categoría',type:'tipo',condition:'condición',name:'nombre',price:'precio',stock:'stock'};
  const aiSelect=(field,value)=>field==='category'?'<input data-draft-field="category" value="'+esc(value||'')+'" placeholder="La IA puede proponer una nueva">':'<select data-draft-field="'+field+'">'+aiOptions[field].map(v=>'<option value="'+v+'" '+(v===value?'selected':'')+'>'+({laptops:'Laptops',componentes:'Componentes',licencias:'Licencias',accesorios:'Accesorios',audio:'Audio','scooters-electricos':'Scooters eléctricos',fisico:'Físico',digital:'Digital',nuevo:'Nuevo',reacondicionado:'Reacondicionado',usado:'Usado',openbox:'Open Box',repuestos:'Para repuestos','':'Seleccionar'}[v])+'</option>').join('')+'</select>';
  function aiMissing(d){return ['name','category','type','condition','price','stock'].filter(k=>d[k]===undefined||d[k]===null||d[k]===''||((k==='price'||k==='stock')&&Number(d[k])<0));}
  function renderDrafts(){ const host=$('#drafts'); host.innerHTML=aiDrafts.map((d,i)=>{const missing=aiMissing(d), qs=missing.length?'La IA no puede confirmar: '+missing.map(k=>aiLabel[k]).join(', ')+'. Completa estos campos antes de publicar.':'Datos listos para revisar.'; return '<article class="draft-card '+(missing.length?'invalid':'')+'" data-draft="'+i+'"><img class="draft-photo" src="'+d.preview+'" alt="Foto de '+esc(d.name||d.file.name)+'"><div class="draft-body"><h3>Producto '+(i+1)+'</h3><div class="draft-fields"><label class="wide">Nombre<input data-draft-field="name" value="'+esc(d.name||'')+'" placeholder="¿Qué producto es?"></label><label>Marca<input data-draft-field="brand" value="'+esc(d.brand||'')+'" placeholder="Opcional"></label><label>Categoría'+aiSelect('category',d.category||'')+'</label><label>Tipo'+aiSelect('type',d.type||'')+'</label><label>Condición'+aiSelect('condition',d.condition||'')+'</label><label>Precio (S/)<input data-draft-field="price" type="number" min="0" step="0.01" value="'+esc(d.price??'')+'" placeholder="¿Precio?"></label><label>Stock<input data-draft-field="stock" type="number" min="0" step="1" value="'+esc(d.stock??'')+'" placeholder="¿Unidades?"></label><label class="wide">Envío<input data-draft-field="shipping" value="'+esc(d.shipping||'Envío a todo Lima')+'"></label><label class="wide">Descripción<textarea data-draft-field="summary">'+esc(d.summary||'')+'</textarea></label><label class="wide">Especificaciones<textarea data-draft-field="specs">'+esc(d.specs||'')+'</textarea></label></div><p class="questions '+(missing.length?'':'ok')+'">'+qs+'</p></div></article>';}).join(''); host.querySelectorAll('[data-draft]').forEach(card=>card.querySelectorAll('[data-draft-field]').forEach(input=>input.addEventListener('input',()=>{const d=aiDrafts[Number(card.dataset.draft)];d[input.dataset.draftField]=input.value; card.classList.toggle('invalid',aiMissing(d).length>0);const q=card.querySelector('.questions'),m=aiMissing(d);q.textContent=m.length?'La IA no puede confirmar: '+m.map(k=>aiLabel[k]).join(', ')+'. Completa estos campos antes de publicar.':'Datos listos para revisar.';q.classList.toggle('ok',!m.length)}))); $('#review-drafts').disabled=!aiDrafts.length; }
  const imageData=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
  function fallbackDraft(file,preview){return {file,preview,name:file.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' '),brand:'',category:'',type:'fisico',condition:'',price:'',stock:'',shipping:'Envío a todo Lima',summary:'',specs:''};}
  $('#analyze-images').addEventListener('click',async()=>{const files=[...$('#ai-images').files];if(!files.length)return status('#ai-status','Elige una o más imágenes primero.',true);if(files.length>8)return status('#ai-status','Carga hasta 8 imágenes por análisis.',true);status('#ai-status','Analizando fotos y preparando borradores…');const raw=await Promise.all(files.map(imageData));try{const {data,error}=await db.functions.invoke('analyze-product-images',{body:{images:files.map((file,i)=>({name:file.name,dataUrl:raw[i]}))}});if(error)throw error;const suggested=data?.products||[];aiDrafts=files.map((file,i)=>({...fallbackDraft(file,raw[i]),...(suggested[i]||{}),file,preview:raw[i]}));status('#ai-status','La IA propuso los datos. Revisa las preguntas marcadas antes de publicar.');}catch(err){aiDrafts=files.map((file,i)=>fallbackDraft(file,raw[i]));status('#ai-status','La IA aún no está configurada. Se crearon borradores para completar manualmente; revisa la guía de configuración.',true);}renderDrafts();});
  $('#review-drafts').addEventListener('click',async()=>{const incomplete=aiDrafts.filter(d=>aiMissing(d).length);if(incomplete.length){renderDrafts();return status('#ai-status','Faltan datos en '+incomplete.length+' producto(s). Completa los campos marcados.',true);}if(!window.confirm('Publicar '+aiDrafts.length+' producto(s) en el catálogo ahora? Esta acción los hará visibles inmediatamente.'))return;const button=$('#review-drafts');button.disabled=true;status('#ai-status','Subiendo fotos y publicando productos…');try{for(const d of aiDrafts){const image_url=await uploadImage(d.file);const product=row({...d,id:'',category:await ensureCategory(d.category),active:true});delete product.id;product.image_url=image_url;await db.from('products').insert(product).throwOnError();}aiDrafts=[];$('#ai-images').value='';renderDrafts();status('#ai-status','Productos publicados correctamente.');await loadCategories();await loadProducts();}catch(err){status('#ai-status',err.message||'No se pudo publicar todo el lote.',true);}finally{button.disabled=!aiDrafts.length;}});
  $('#analyze-receipt').addEventListener('click',async()=>{const file=$('#receipt-image').files[0];if(!file)return status('#receipt-status','Elige una captura o factura primero.',true);status('#receipt-status','Leyendo comprobante…');try{const dataUrl=await imageData(file);const {data,error}=await db.functions.invoke('analyze-purchase-receipt',{body:{image:{name:file.name,dataUrl}}});if(error)throw error;const d=data?.purchase||{};if(d.purchased_at)$('#lot-date').value=d.purchased_at;if(d.supplier)$('#lot-supplier').value=d.supplier;if(d.quantity_received)$('#lot-quantity').value=d.quantity_received;if(d.item_cost_usd)$('#lot-unit-usd').value=d.item_cost_usd;const missing=(d.questions||[]).join(' · ');$('#receipt-review').innerHTML='<b>Propuesta lista.</b> '+esc(d.product_name||'Producto sin identificar')+(d.order_id?' · Pedido '+esc(d.order_id):'')+(d.total_paid_usd?' · Total US$ '+esc(d.total_paid_usd):'')+(missing?'<br><span class="muted">Confirma: '+esc(missing)+'</span>':'');status('#receipt-status','Revisa los campos del lote y completa el tipo de cambio antes de guardar.');}catch(err){status('#receipt-status','La IA no está configurada aún. Completa el lote manualmente; el comprobante no se publicó.',true);}});
  const isRecoveryLink = () => location.hash.includes('type=recovery') || new URLSearchParams(location.search).has('code') || new URLSearchParams(location.search).get('recovery') === '1';
  const callbackError = new URLSearchParams(location.hash.slice(1)).get('error_code') || new URLSearchParams(location.search).get('error_code');
  db.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') showActivation(true); });
  db.auth.getSession().then(({data:{session}})=>{ if (callbackError === 'otp_expired') return status('#login-status','El enlace de recuperación venció o ya fue usado. Solicita uno nuevo y ábrelo de inmediato.',true); if (isRecoveryLink()) return showActivation(true); if (!session) return; if (location.hash.includes('type=invite')) showActivation(false); else ensureAdmin(); });
})();
