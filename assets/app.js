/* ============================================================
   ANLUV — Lógica compartida del prototipo (es-PE)
   Tema claro/oscuro · moneda S/ / $ · carrito pop-up ·
   compra rápida en 2 pantallas · buscador multimodal · toasts.
   ============================================================ */
(function () {
  'use strict';

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  const A = window.ANLUV;

  /* ---------- Iconos (monolínea, currentColor) ---------- */
  const I = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.96L2 22l5.2-1.5A9.9 9.9 0 1 0 12.04 2Zm5.77 14.06c-.24.68-1.4 1.3-1.95 1.35-.5.05-1.13.24-3.8-.79-3.2-1.26-5.24-4.53-5.4-4.74-.16-.21-1.3-1.73-1.3-3.3 0-1.57.82-2.34 1.11-2.66.29-.32.63-.4.84-.4h.6c.2 0 .46-.07.71.55.26.63.87 2.17.95 2.33.08.16.13.34.03.55-.11.21-.16.34-.32.53-.16.18-.34.42-.48.56-.16.16-.33.34-.14.66.18.32.82 1.35 1.76 2.19 1.21 1.08 2.23 1.42 2.55 1.58.32.16.5.13.69-.08.18-.21.79-.92 1-1.24.21-.32.42-.26.71-.16.29.11 1.85.87 2.17 1.03.32.16.53.24.61.37.08.14.08.79-.16 1.6Z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
  };

  /* ---------- Tema claro / oscuro ---------- */
  const system = matchMedia('(prefers-color-scheme: dark)');
  const choice = $('#appearance');
  const themeToggle = $('#appearance-toggle');
  const savedTheme = () => localStorage.getItem('anluv:tema') || 'auto';
  function applyTheme() {
    const preference = choice ? choice.value : savedTheme();
    const resolved = preference === 'auto' ? (system.matches ? 'dark' : 'light') : preference;
    document.documentElement.dataset.theme = resolved;
    if (themeToggle) {
      themeToggle.innerHTML = resolved === 'dark' ? I.sun : I.moon;
      themeToggle.setAttribute('aria-label', resolved === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
      themeToggle.title = resolved === 'dark' ? 'Usar modo claro' : 'Usar modo oscuro';
    }
  }
  if (choice) {
    choice.value = savedTheme();
    choice.onchange = () => { localStorage.setItem('anluv:tema', choice.value); applyTheme(); };
  }
  if (themeToggle) themeToggle.onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('anluv:tema', next);
    if (choice) choice.value = next;
    applyTheme();
  };
  if (choice || themeToggle) { system.addEventListener('change', applyTheme); applyTheme(); }

  /* ---------- Moneda ---------- */
  let moneda = localStorage.getItem('anluv:moneda') || 'PEN';
  const fmt = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function precio(soles) {
    if (moneda === 'USD') return '$ ' + fmt.format(soles / A.tipoCambio);
    return 'S/ ' + fmt.format(soles);
  }
  /* Precio dual para tarjetas: soles resaltado + referencia en dólares (es-PE).
     Devuelve HTML; el <span class="precio-alt"> se muestra pequeño bajo el precio. */
  function precioDual(soles, nota) {
    const alt = '$ ' + fmt.format(soles / A.tipoCambio) + (nota ? ' · ' + nota : '');
    return 'S/ ' + fmt.format(soles) + '<span class="precio-alt">' + alt + '</span>';
  }
  function simbolo() { return moneda === 'USD' ? '$' : 'S/'; }
  function setMoneda(m) {
    moneda = m;
    localStorage.setItem('anluv:moneda', m);
    $$('.moneda-toggle button').forEach(b => b.classList.toggle('sel', b.dataset.moneda === m));
    document.dispatchEvent(new CustomEvent('anluv:moneda'));
  }
  $$('.moneda-toggle button').forEach(b => {
    b.classList.toggle('sel', b.dataset.moneda === moneda);
    b.addEventListener('click', () => setMoneda(b.dataset.moneda));
  });

  /* ---------- Toast ---------- */
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = I.check + '<span></span>';
    toastEl.lastElementChild.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  /* ---------- WhatsApp ---------- */
  function waLink(mensaje) {
    return 'https://wa.me/' + A.whatsapp + '?text=' + encodeURIComponent(mensaje);
  }

  /* ---------- Carrito (pop-up) ---------- */
  const Cart = {
    items: JSON.parse(localStorage.getItem('anluv:carrito') || '[]'),
    save() { localStorage.setItem('anluv:carrito', JSON.stringify(this.items)); document.dispatchEvent(new Event('anluv:cart')); },
    add(id, qty) {
      const p = PRODUCTOS.find(x => x.id === id);
      if (!p || p.stock <= 0) return;
      const found = this.items.find(i => i.id === id);
      if (found && found.qty>=p.stock) { pintarCarrito(); abrirDrawer('#drawer-carrito'); return; }
      if (found) found.qty = Math.min(found.qty + (qty || 1), p.stock);
      else this.items.push({ id, qty: qty || 1 });
      this.save(); pintarCarrito();
      hit('cart',id);
      abrirDrawer('#drawer-carrito');
    },
    setQty(id, qty) {
      const it = this.items.find(i => i.id === id);
      if (!it) return;
      const p = PRODUCTOS.find(x => x.id === id);
      it.qty = Math.max(1, Math.min(qty, p ? p.stock : 99));
      this.save(); pintarCarrito();
    },
    remove(id) {
      this.items = this.items.filter(i => i.id !== id);
      this.save(); pintarCarrito();
    },
    count() { return this.items.reduce((n, i) => n + i.qty, 0); },
    subtotal() {
      return this.items.reduce((s, i) => {
        const p = PRODUCTOS.find(x => x.id === i.id);
        return s + (p ? p.precio * i.qty : 0);
      }, 0);
    },
  };
  window.AnluvCart = Cart;
  function syncCart(){
    try {
      const items=JSON.parse(localStorage.getItem('anluv:carrito') || '[]');
      if(!Array.isArray(items)) return;
      Cart.items=items;
      pintarCarrito();
      document.dispatchEvent(new Event('anluv:cart'));
    } catch {}
  }
  window.addEventListener('pageshow',e=>{ if(e.persisted) syncCart(); });
  window.addEventListener('storage',e=>{ if(e.key==='anluv:carrito') syncCart(); });

  function thumbHTML(p, cls) {
    if (p.img) return '<img class="' + (cls || '') + '" src="' + p.img + '" alt="' + p.nombre + '" width="48" height="48" loading="lazy" decoding="async">';
    const ini = p.marca.slice(0, 1);
    return '<div class="thumb-digital ' + (cls || '') + '" role="img" aria-label="' + p.nombre + '">' + ini + '</div>';
  }

  function pintarCarrito() {
    const n = Cart.count();
    $('#drawer-carrito .drawer-foot').hidden = !n;
    if($('#cart-pill'))$('#cart-pill').textContent=n||'';
    $$('.cart-btn').forEach(btn=>btn.setAttribute('aria-label',n?'Abrir carrito ('+n+')':'Abrir carrito'));
    $$('.cart-count').forEach(c => {
      c.textContent = n;
      c.classList.toggle('show', n > 0);
    });
    const needsUpdate=Cart.items.some(i=>!PRODUCTOS.some(p=>p.id===i.id && p.stock>=i.qty));
    $('#cart-checkout').disabled=needsUpdate;
    $('#cart-checkout').textContent=needsUpdate?'Revisa las cantidades':'Continuar con la compra →';
    const lista = $('#cart-items');
    if (!lista) return;
    if (!Cart.items.length) {
      lista.innerHTML =
        '<div class="cart-vacio">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1.5"/><circle cx="19" cy="21" r="1.5"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6"/></svg>' +
        '<p><b>Tu carrito está vacío.</b><br>Elige un producto y toca «+ Carrito».</p><a class="btn btn-accent" href="/#catalogo">Ver productos →</a></div>';
      $('a',lista).onclick=()=>{cerrarDrawers();$('.browse-title a')?.click();};
    } else {
      lista.innerHTML = Cart.items.map(i => {
        const p = PRODUCTOS.find(x => x.id === i.id);
        if (!p) return '';
        return (
          '<div class="cart-item" data-id="' + p.id + '">' +
          thumbHTML(p) +
          '<div><h4>' + p.nombre + '</h4>' +
          '<div class="ci-precio">' + precio(p.precio) + '</div>' +
          (i.qty>p.stock?'<small class="cart-stock">'+(p.stock?'Solo quedan '+p.stock+'. Reduce la cantidad.':'Agotado. Retíralo para continuar.')+'</small>':'') +
          '<div class="qty"><button type="button" data-menos aria-label="Quitar uno">−</button><b>' + i.qty + '</b><button type="button" data-mas '+(i.qty>=p.stock?'disabled':'')+' aria-label="Añadir uno">+</button></div></div>' +
          '<button type="button" class="ci-quitar icon-btn" data-quitar aria-label="Quitar del carrito">' + I.trash + '</button>' +
          '</div>'
        );
      }).join('');
      $$('.cart-item', lista).forEach(row => {
        const id = row.dataset.id;
        $('[data-menos]', row).addEventListener('click', () => {
          const it = Cart.items.find(x => x.id === id);
          if (it.qty <= 1) Cart.remove(id); else Cart.setQty(id, it.qty - 1);
        });
        $('[data-mas]', row).addEventListener('click', () => {
          const it = Cart.items.find(x => x.id === id);
          Cart.setQty(id, it.qty + 1);
        });
        $('[data-quitar]', row).addEventListener('click', () => Cart.remove(id));
      });
    }
    pintarTotales();
  }

  function pintarTotales() {
    const sub = Cart.subtotal();
    const igv = sub - sub / (1 + A.igv);
    const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    setTxt('#cart-igv', precio(igv));
    setTxt('#cart-total', precio(sub));
    const ivaNota = $('#cart-igv-nota');
    if (ivaNota) ivaNota.textContent = precio(igv);
  }

  /* Drawer / overlay genérico */
  let drawerTrigger = null;
  function abrirDrawer(id, trigger) {
    const d = $(id);
    if (!d) return;
    drawerTrigger = trigger || document.activeElement;
    d.inert=false;
    d.style.removeProperty('transform');
    $('#overlay').classList.add('open');
    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    const focusTarget = $('h3[tabindex],button[data-close]', d);
    focusTarget?.focus({ preventScroll: true });
  }
  function cerrarDrawers() {
    if(sending)return;
    $('#overlay').classList.remove('open');
    const refreshDelivery=$('#drawer-quickbuy')?.classList.contains('open');
    $$('.drawer').forEach(d => { d.inert=true; d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); });
    if(refreshDelivery)window.AnluvDelivery?.refresh?.();
    document.body.classList.remove('no-scroll');
    if (drawerTrigger && typeof drawerTrigger.focus === 'function') drawerTrigger.focus({ preventScroll: true });
    drawerTrigger = null;
  }
  $$('[data-open-cart]').forEach(b => b.addEventListener('click', () => { pintarCarrito(); abrirDrawer('#drawer-carrito', b); }));
  $$('[data-close]').forEach(b => b.addEventListener('click', cerrarDrawers));
  const ov = $('#overlay');
  if (ov) ov.addEventListener('click', cerrarDrawers);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { cerrarDrawers(); return; }
    if (e.key !== 'Tab') return;
    const abierto = $('.drawer.open');
    if (!abierto) return;
    const focusables = $$('summary, button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])', abierto).filter(el => el.getClientRects().length && !el.closest('[inert]'));
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === heading)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* En móvil, la hoja responde al dedo: sigue el arrastre y conserva la intención al soltar. */
  $$('[data-sheet-handle]').forEach(handle => {
    const sheet = handle.closest('.drawer');
    let drag = null, frame = 0;
    handle.addEventListener('pointerdown', event => {
      if (sending || !window.matchMedia('(max-width: 640px)').matches || !sheet.classList.contains('open')) return;
      handle.setPointerCapture(event.pointerId);
      drag = { pointerId: event.pointerId, startY: event.clientY, offset: 0, samples: [{ y: event.clientY, time: performance.now() }] };
      sheet.classList.add('dragging');
    });
    handle.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag.offset = Math.max(0, event.clientY - drag.startY);
      drag.samples.push({ y: event.clientY, time: performance.now() });
      if (drag.samples.length > 5) drag.samples.shift();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { sheet.style.transform = 'translateY(' + drag.offset + 'px)'; });
    });
    const terminarArrastre = event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const first = drag.samples[0], last = drag.samples[drag.samples.length - 1];
      const velocity = (last.y - first.y) / Math.max(1, last.time - first.time);
      const shouldClose = drag.offset > sheet.getBoundingClientRect().height * .24 || velocity > .78;
      sheet.classList.remove('dragging');
      if (shouldClose) cerrarDrawers();
      else sheet.style.removeProperty('transform');
      drag = null;
    };
    handle.addEventListener('pointerup', terminarArrastre);
    handle.addEventListener('pointercancel', terminarArrastre);
  });

  const isLicense = p => p.tipo === 'digital' || /^(licencias?|software|antivirus)$/i.test(p.cat);
  const department = p => isLicense(p) ? 'licencias' :
    /^(laptops?|notebooks?|macbooks?|portatiles|computadoras-portatiles)$/i.test(p.cat) ? 'laptops' :
    /^(celular(es)?|smartphones?|telefonos(-moviles)?|moviles|iphones?)$/i.test(p.cat) ? 'celulares' : 'otros';
  function intent(text){
    const q=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    if(/\b(licencias?|antivirus|eset|renovar|renovacion|software|office|windows)\b/.test(q))return 'licencias';
    if(/\b(laptops?|macbooks?|notebooks?|portatiles?)\b/.test(q))return 'laptops';
    if(/\b(celular(?:es)?|iphones?|smartphones?|movil|moviles|galaxy|redmi|android|telefonos?)\b/.test(q))return 'celulares';
    return 'otros';
  }
  function equipmentFacts(p){
    const source=[p.resumen,...Object.entries(p.specs||{}).map(([k,v])=>k+': '+v)].join('\n');
    const facts=[];
    const memory=source.match(/(?:memoria(?: ram)?|ram)\s*:\s*(\d+\s*GB)\b/i);
    const disk=source.match(/(?:almacenamiento|disco)\s*:\s*(\d+\s*(?:GB|TB)(?:\s+SSD)?)/i);
    const health=source.match(/(?:salud (?:de (?:la )?)?bater[ií]a|estado de la bater[ií]a)\s*:\s*(\d{1,3}%)/i);
    if(memory)facts.push(memory[1]+' RAM');
    if(disk)facts.push(disk[1]);
    if(health)facts.push('Salud de batería '+health[1]);
    if(p.warranty)facts.push('Garantía de '+p.warranty);
    return facts;
  }
  const label = p => isLicense(p) && p.marca && !p.nombre.toLowerCase().includes(p.marca.toLowerCase())
    ? p.marca+' '+p.nombre : p.nombre;
  function hit(kind,product_slug) {
    const cfg = window.ANLUV_SUPABASE;
    if (!cfg?.url || location.hostname !== 'anluv.com' || navigator.doNotTrack==='1') return;
    fetch(cfg.url+'/rest/v1/rpc/store_hit',{method:'POST',keepalive:true,
      headers:{apikey:cfg.anonKey,'Content-Type':'application/json'},
      body:JSON.stringify({kind,product_slug})}).catch(()=>{});
  }
  function recent() {
    try {
      const ids = JSON.parse(localStorage.getItem('anluv:recent') || '[]');
      return Array.isArray(ids) ? ids.map(id=>PRODUCTOS.find(p=>p.id===id)).filter(Boolean) : [];
    } catch { return []; }
  }
  function viewed(p) {
    hit('view',p.id);
    const ids = [p.id,...recent().map(x=>x.id).filter(id=>id!==p.id)].slice(0,6);
    try { localStorage.setItem('anluv:recent',JSON.stringify(ids)); } catch {}
  }
  function available(items) {
    if (items.length && items.every(i => Number.isInteger(i.qty) && i.qty>0 && PRODUCTOS.some(p => p.id===i.id && p.stock>=i.qty))) return true;
    toast('Revisa el stock y las cantidades del carrito.');
    return false;
  }
  let order;
  function abrirQuickBuy(items,preferences={}) {
    if (sending || !available(items)) return;
    submit.disabled=false;
    $('#street-field').hidden=true;
    $('#street-field input').value='';
    $('#lic-accept input').checked=false;
    const lines = items.map(i=>({p:PRODUCTOS.find(p=>p.id===i.id),qty:i.qty}));
    const total = lines.reduce((sum,{p,qty})=>sum+p.precio*qty,0);
    const physical = lines.some(({p})=>p.tipo!=='digital');
    const license = lines.some(({p})=>isLicense(p));
    const summary = $('#qb-resumen');
    summary.replaceChildren();
    for (const {p,qty} of lines) {
      const row = productSuggestion(p);
      $('span',row).textContent = qty+' × '+label(p);
      $('strong',row).textContent = soles(p.precio*qty);
      row.removeAttribute('href');
      summary.append(row);
      hit('checkout',p.id);
    }
    $('#qb-help').href=waLink('Hola ANLUV, necesito ayuda para comprar '+lines.slice(0,5).map(({p,qty})=>qty+' × '+label(p)).join(', ')+'.');
    $('#qb-district').hidden = !physical;
    $('#qb-system').hidden = !license;
    $('#lic-accept').hidden=!license;
    const eset = lines.some(({p})=>p.id==='antivirus-1-ano');
    $('#qb-intent').hidden = !license;
    const intentSelect=$('#qb-intent select');
    intentSelect.options[2].disabled=physical;
    intentSelect.selectedIndex=preferences.renew?1:0;
    const renewal=document.createElement('small');
    $('#qb-intent small')?.remove();
    renewal.textContent='Confirmaremos si esta oferta aplica a tu renovación y cuál será el precio final antes de pagar.';
    $('#qb-intent').append(renewal);
    intentSelect.onchange=()=>{
      renewal.hidden=intentSelect.selectedIndex!==1;
      $('#lic-accept').hidden=!license||intentSelect.selectedIndex===2;
      $('#qb-activation').hidden=!eset||intentSelect.selectedIndex===2;
      updateTotal();
    };

    $('#qb-activation select').selectedIndex = $('#activation')?.selectedIndex || 0;
    $('#qb-delivery').textContent = eset ? 'Entrega digital sin costo. Coordinamos la activación por WhatsApp.' : '';
    $('#qb-system input').value = '';

    $('#qb-receipt').selectedIndex = 0;
    $('#payment-options').open = false;
    order = {lines,total,physical,license,cart:preferences.cart};
    $('#qb-options .delivery-fields').hidden=!physical;
    const trigger=drawerTrigger;
    if ($('#drawer-carrito').classList.contains('open')) cerrarDrawers();
    window.AnluvDelivery?.start(physical,total,lines);
    intentSelect.onchange();
    abrirDrawer('#drawer-quickbuy',trigger);
    showStep(1);
  }
  window.AnluvQuickBuy = abrirQuickBuy;
  const submit=$('#qb-confirmar'), notice=$('#web-status');
  const heading=$('#drawer-quickbuy h3'), back=$('#qb-back');
  const soles=n=>'S/ '+fmt.format(n);
  let sending=false, lastAttempt;
  function deliveryInfo(){
    if(!order.physical)return {zone:'Digital',fee:0};
    return window.AnluvDelivery?.current() || {zone:'Cotización',fee:null};
  }
  function updateTotal(){
    if(!order)return;
    const {fee,pending}=deliveryInfo();
    const renewal=order.license && $('#qb-intent select').selectedIndex===1;
    const advice=order.license && $('#qb-intent select').selectedIndex===2;
    const title=fee===null?'Subtotal sin envío':renewal?'Total por confirmar':'Total con IGV';
    $('#qb-total span').textContent=title;
    $('#qb-total strong').textContent=soles(order.total+(fee||0));
    $('#qb-total').hidden=advice;
    submit.textContent=advice?'Consultar por WhatsApp ↗':pending?'Calculando envío…':
      order.step===1?'Continuar →':fee===null?'Solicitar cotización':renewal?'Solicitar renovación':'Enviar pedido';
    submit.disabled=sending||!!pending;
    $('#drawer-quickbuy .nota').textContent=advice?'Revisa el mensaje antes de enviarlo.':
      order.step===1?'Siguiente paso · Contacto y pago':
      fee===null?'Te cotizamos el envío antes de que pagues.':'Sin cobro ni reserva. Espera la confirmación.';
  }
  $('.qb-body .delivery-fields').addEventListener('deliverychange',updateTotal);
  function clearError(){
    notice.textContent='';
    const field=$('.qb-body [aria-invalid]');
    if(field){
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
  }
  $('.qb-body').addEventListener('input',clearError);
  function invalid(selector,message){
    if(order.step===2 && selector!=='#web-phone')showStep(1);
    const field=$(selector);
    notice.textContent=message;
    field.setAttribute('aria-invalid','true');
    field.setAttribute('aria-describedby','web-status');
    field.focus({preventScroll:true});
    field.closest('label').scrollIntoView({block:'center',behavior:'instant'});
  }
  function showStep(step){
    clearError();
    order.step=step;
    const first=step===1;
    back.hidden=first&&!order.cart;
    back.textContent=first?'← Carrito':'← Atrás';
    $('#qb-step').textContent='Paso '+step+' de 2';
    heading.textContent=first?(order.physical?'Entrega':'Tu licencia'):'Contacto y pago';
    $('#qb-options').hidden=!first;
    $('#qb-contact').hidden=first;
    $('#qb-success').hidden=true;
    $('#qb-help').hidden=false;
    $('#qb-resumen').hidden=false;
    $('#drawer-quickbuy .nota').hidden=false;
    if(!first){
      const {zone,fee}=deliveryInfo();
      const shipping=zone==='Recojo'?'Recojo gratis · '+$('#pickup-point').value:
        'Envío a '+($('#delivery-sector').value||$('#qb-district input').value.trim())+
        (fee===null?' · Costo por confirmar':fee?' · '+soles(fee):' · Gratis');
      $('#qb-summary').textContent=[
        order.physical && shipping,
        order.physical && !$('#street-field').hidden && $('#street-field input').value.trim(),
        order.license && $('#qb-intent select').value,
        !$('#qb-activation').hidden && $('#qb-activation select').value
      ].filter(Boolean).join('\n');
    }
    updateTotal();
    $('.qb-body').scrollTop=0;
    heading.focus({preventScroll:true});
  }
  $('#qb-edit').onclick=()=>showStep(1);
  back.onclick=()=>{
    if(sending||!order)return;
    if(order.step===2)return showStep(1);
    const trigger=drawerTrigger;
    cerrarDrawers();
    pintarCarrito();
    abrirDrawer('#drawer-carrito',trigger);
  };
  function showSuccess(code,fee,payment,renewal){
    renderPaymentOptions(payment);
    order=null;
    lastAttempt=null;
    back.hidden=true;
    $('#qb-step').textContent='ANLUV';
    heading.textContent=fee===null?'Solicitud recibida':'Pedido recibido';
    $('#qb-contact').hidden=$('#qb-resumen').hidden=$('#qb-help').hidden=true;
    $('#drawer-quickbuy .nota').hidden=true;
    $('#qb-code').textContent=code;
    $('#qb-next').textContent='Guarda este código. '+(fee===null?'Te enviaremos el costo de envío y el total por WhatsApp.':
      renewal?'Validaremos la renovación y el precio por WhatsApp.':'Te escribiremos por WhatsApp para confirmar el stock y la entrega.')+
      ' Espera nuestra confirmación antes de pagar por '+payment+'.';
    $('#qb-track').href=waLink('Hola ANLUV, quiero coordinar mi solicitud '+code+'.');
    $('#qb-success').hidden=false;
    notice.textContent='';
    submit.textContent='Volver a la tienda';
    $('#web-phone').value=$('#street-field input').value='';
    $('.qb-body').scrollTop=0;
    heading.focus({preventScroll:true});
  }
  submit.onclick=async ()=>{
    if(sending)return;
    if(!order){cerrarDrawers();return;}
    const {lines,physical,license,cart}=order;
    if(license && $('#qb-intent select').selectedIndex===2){
      window.open(waLink('Hola, necesito ayuda para elegir una licencia. '+$('#qb-system input').value.trim()),'_blank','noopener');
      return;
    }
    clearError();
    const {zone,fee,pending}=deliveryInfo();
    if(pending)return;
    if(physical && zone!=='Recojo'){
      if(!$('#qb-district input').value.trim())return invalid('#qb-district input','Escribe tu distrito o elige recojo gratis.');
      if(!$('#sector-label').hidden&&!$('#delivery-sector').value)return invalid('#delivery-sector','Elige tu sector para calcular el envío.');
    }
    const address=$('#street-field').hidden?'':$('#street-field input').value.trim();
    if(!$('#street-field').hidden&&address.length<5)return invalid('#street-field input','Escribe la calle y el número de entrega.');
    const accepted=$('#lic-accept input').checked;
    if(license&&!accepted)return invalid('#lic-accept input','Revisa y acepta las condiciones de activación.');
    if(order.step===1)return showStep(2);
    const phone=$('#web-phone').value.replace(/[\s()-]/g,'').replace(/^\+?51/,'');
    if(!/^9\d{8}$/.test(phone))return invalid('#web-phone','Ingresa un celular peruano de 9 dígitos que empiece con 9.');
    const options=[
      'Comprobante: '+$('#qb-receipt').value,
      physical && (window.AnluvDelivery?.message()||$('#qb-district input').value.trim()),
      license && $('#qb-intent select').value,
      !$('#qb-activation').hidden && $('#qb-activation select').value,
      license && $('#qb-system input').value.trim()
    ].filter(Boolean);
    const payload={phone,zone,fee,address,accepted,payment:$('#web-payment input:checked').value,details:options.join('\n'),
      items:lines.map(({p,qty})=>({slug:p.id,qty,price:p.precio}))};
    sending=true;
    submit.disabled=true;
    $('.qb-body').inert=true;
    notice.textContent='Registrando…';
    try{
      const key=JSON.stringify(payload);
      if(lastAttempt?.key!==key){
        const uuid=crypto.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
          const v=crypto.getRandomValues(new Uint8Array(1))[0]&15;
          return (c==='x'?v:(v&3)|8).toString(16);
        });
        lastAttempt={key,ticket:uuid};
      }
      const cfg=window.ANLUV_SUPABASE;
      const res=await fetch(cfg.url+'/rest/v1/rpc/place_order',{method:'POST',
        headers:{apikey:cfg.anonKey,'Content-Type':'application/json'},
        signal:AbortSignal.timeout(18000),body:JSON.stringify({...payload,ticket:lastAttempt.ticket})});
      const data=await res.json();
      if(!res.ok || !/^WEB-[A-F0-9]{12}$/.test(data)){
        if(data?.message==='rate'){
          showStep(1);
          window.AnluvDelivery?.start(physical,order.total,lines);
        }
        notice.textContent=data?.message==='rate'?'La tarifa cambió. Revisa el envío antes de continuar.':data?.message==='check_catalog'?'Cambió el precio o el stock. Actualiza la página antes de continuar.':
          data?.message==='order_limit'?'Hay varios pedidos recientes. Espera 10 minutos o consulta por WhatsApp.':
          'No pudimos verificar el pedido. Reintenta con los mismos datos.';
        return;
      }
      showSuccess(data,fee,payload.payment,license&&$('#qb-intent select').selectedIndex===1);
      if(cart){
        try{
          Cart.items=Cart.items.filter(i=>!lines.some(l=>l.p.id===i.id&&l.qty===i.qty));
          Cart.save();pintarCarrito();
        }catch{}
      }
    }catch{
      notice.textContent='No pudimos confirmar el registro. Reintenta con los mismos datos para evitar duplicados.';
    }finally{
      sending=false;
      $('.qb-body').inert=false;
      if(order)updateTotal();
      else submit.disabled=false;
    }
  };
  $('#cart-checkout').onclick=()=>abrirQuickBuy(Cart.items.slice(),{cart:true});

  // Una sola fuente para los datos visibles y los botones de copia.
  function renderPaymentOptions(payment){
    const {titular, plin, yape, soles, dolares}=A.pago;
    const panel=$('#payment-options');
    $('strong',panel).textContent=titular;
    const list=$('.copiables',panel);
    list.replaceChildren();
    const methods=[
      ['Plin',plin],
      ['Yape',yape],
      ['Cuenta Simple Soles · Interbank',soles.cuenta],
      ['CCI Soles · Interbank',soles.cci],
      ['Cuenta Simple Dólares · Interbank',dolares.cuenta],
      ['CCI Dólares · Interbank',dolares.cci]
    ];
    // Mostrar primero el método elegido al hacer el pedido.
    const selected=payment==='Transferencia'?methods.slice(2):methods.filter(([name])=>name===payment);
    for(const [name,value] of [...selected,...methods.filter(row=>!selected.includes(row))]){
      const row=document.createElement('div');
      row.className='copiable';
      row.innerHTML='<div><span class="c-label"></span><div class="c-valor"></div></div>'+
        '<button class="copiar-btn" type="button">'+I.copy+'<span>Copiar</span></button>';
      $('.c-label',row).textContent=name;
      $('.c-valor',row).textContent=value;
      const button=$('button',row);
      button.dataset.copiar=value;
      button.setAttribute('aria-label','Copiar '+name);
      list.append(row);
    }
    enlazarCopiables(list);
  }

  /* Copiar al portapapeles con feedback */
  function enlazarCopiables(ctx) {
    $$('[data-copiar]', ctx).forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', async () => {
        if(btn.classList.contains('ok'))return;
        const valor = btn.dataset.copiar;
        try { await navigator.clipboard.writeText(valor.replace(/\s/g, '')); }
        catch (_) {
          const ta = document.createElement('textarea');
          ta.value = valor; document.body.appendChild(ta); ta.select();
          try {
            if(!document.execCommand('copy'))throw new Error();
          } catch {
            toast('Selecciona el número y cópialo manualmente.');
            return;
          } finally { ta.remove(); }
        }
        const original = btn.innerHTML;
        btn.classList.add('ok');
        btn.innerHTML = I.check + '<span>Copiado</span>';
        setTimeout(() => { btn.classList.remove('ok'); btn.innerHTML = original; }, 1800);
      });
    });
  }

  /* ---------- Favoritos (wishlist) — persisten en localStorage ---------- */
  const Wish = {
    clave: 'anluv:favoritos',
    items: [],
    init() {
      try { this.items = JSON.parse(localStorage.getItem(this.clave) || '[]'); } catch (_) { this.items = []; }
      if (!Array.isArray(this.items)) this.items = [];
      this.restaurar();
    },
    tiene(id) { return this.items.includes(id); },
    restaurar(root) {
      $$('[data-wish]', root).forEach(b => {
        const on = this.tiene(b.dataset.wish);
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    },
    toggle(id) {
      const i = this.items.indexOf(id);
      if (i >= 0) this.items.splice(i, 1); else this.items.push(id);
      localStorage.setItem(this.clave, JSON.stringify(this.items));
      document.dispatchEvent(new Event('anluv:favorites'));
      return i < 0; // true si quedó guardado
    }
  };
  Wish.init();

  /* Botones «Comprar Ahora», «Añadir» y «Favorito» por delegación */
  document.addEventListener('click', e => {
    const buy = e.target.closest('[data-buy]');
    if (buy) { abrirQuickBuy([{ id: buy.dataset.buy, qty: 1 }]); return; }
    const add = e.target.closest('[data-add]');
    if (add) { Cart.add(add.dataset.add, 1); return; }
    const wish = e.target.closest('[data-wish]');
    if (wish) {
      const guardado = Wish.toggle(wish.dataset.wish);
      wish.classList.toggle('on', guardado);
      wish.setAttribute('aria-pressed', guardado ? 'true' : 'false');
      toast(guardado ? 'Guardado en tus favoritos' : 'Quitado de favoritos');
    }
  });
  /* Re-sincroniza al inyectar contenido dinámico (cards, relacionados) */
  document.addEventListener('anluv:render', e => Wish.restaurar(e.detail && e.detail.root));

  /* ---------- Buscador multimodal ---------- */
  /* Historial compartido entre todas las cajas de búsqueda */
  function historialBusquedas() {
    try { return JSON.parse(localStorage.getItem('anluv:busquedas') || '[]'); } catch (_) { return []; }
  }
  function guardarBusqueda(q) {
    if (!q) return;
    let h = historialBusquedas().filter(x => x.toLowerCase() !== q.toLowerCase());
    h.unshift(q);
    localStorage.setItem('anluv:busquedas', JSON.stringify(h.slice(0, 5)));
  }

  function productSuggestion(p) {
    const link = document.createElement('a');
    const slug = encodeURIComponent(p.id);
    link.href = window.staticProductIds?.includes(p.id) ? '/p/'+slug+'/' : '/producto.html?id='+slug;
    link.className = 'search-product';
    const image = new Image();
    image.alt = '';
    image.onerror = () => { image.onerror=null; image.src='/assets/brand/logo-mark.svg?v=4'; };
    image.src = p.img || '/assets/brand/logo-mark.svg?v=4';
    const name = document.createElement('span');
    name.textContent = label(p);
    const price = document.createElement('strong');
    price.textContent = precio(p.precio);
    if (!p.stock) {
      const note = document.createElement('small');
      note.textContent = 'Agotado';
      price.append(note);
    }
    link.append(image,name,price);
    return link;
  }

  const photo = document.createElement('dialog');
  photo.id = 'photo-search';
  photo.setAttribute('aria-labelledby','photo-title');
  photo.innerHTML = `
    <div class="photo-heading"><strong id="photo-title">Buscar por foto</strong>
      <button type="button" aria-label="Cerrar búsqueda por foto">×</button></div>
    <p>Elige una foto con el producto centrado. La comparación se hace en tu dispositivo, sin subir tu foto.</p>
    <div class="photo-tools">
      <button type="button">Elegir imagen</button><input type="file" accept="image/*" hidden>
      <button type="button" class="take-photo">Tomar foto</button><input type="file" accept="image/*" capture="environment" hidden>
    </div>
    <div class="photo-state"><img alt="Tu foto" hidden><span role="status"></span></div>
    <div class="photo-results"></div>`;
  document.body.append(photo);
  const preview = $('img',photo), message = $('[role=status]',photo), results = $('.photo-results',photo);
  let task = 0, worker, timer;
  function stopPhoto() {
    ++task;
    clearTimeout(timer);
    worker?.terminate();
    if (preview.hasAttribute('src')) URL.revokeObjectURL(preview.src);
    preview.removeAttribute('src');
    preview.hidden = true;
    results.replaceChildren();
    message.textContent = '';
  }
  $('.photo-heading button',photo).onclick = () => photo.close();
  photo.onclose = stopPhoto;
  photo.onclick = e => {
    const r = photo.getBoundingClientRect();
    if (e.target===photo && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) photo.close();
  };
  $$('.photo-tools button',photo).forEach(btn => {
    const picker = btn.nextElementSibling;
    btn.onclick = () => picker.click();
    picker.onchange = async () => {
      const file = picker.files[0];
      picker.value='';
      if (!file) return;
      stopPhoto();
      const id = task;
      if (file.size > 20*1024*1024 || !/^image\/(jpeg|png|webp|avif|gif|heic|heif)$/i.test(file.type)) {
        message.textContent='Prueba con una imagen JPG, PNG o WebP de hasta 20 MB.';
        return;
      }
      preview.src = URL.createObjectURL(file);
      message.textContent='Preparando la búsqueda visual…';
      try {
        await preview.decode();
        if (task!==id) return;
        preview.hidden=false;
        const canvas = document.createElement('canvas');
        canvas.width=canvas.height=224;
        const ctx=canvas.getContext('2d');
        ctx.fillStyle='#fff';
        ctx.fillRect(0,0,224,224);
        ctx.drawImage(preview,0,0,224,224);
        const pixels=new Uint8Array(ctx.getImageData(0,0,224,224).data.buffer);
        message.textContent='Comparando con el catálogo… La primera búsqueda puede tardar unos segundos.';
        const ranking = await new Promise((resolve,reject)=>{
          worker = new Worker('/assets/photo-worker.js?v=1');
          timer=setTimeout(reject,45000);
          worker.onerror=reject;
          worker.onmessage=e=>e.data ? resolve(e.data) : reject();
          worker.postMessage(pixels,[pixels.buffer]);
        });
        clearTimeout(timer);
        worker.terminate();
        await window.AnluvCatalogReady;
        if (task!==id) return;
        const scores = new Map(ranking.ranked);
        const ranked = PRODUCTOS.filter(p=>scores.has(p.img)).sort((a,b)=>scores.get(b.img)-scores.get(a.img));
        const best = scores.get(ranked[0]?.img) || 0;
        const related = ranking.label && best < 0.94
          ? ranked.filter(p=>(p.nombre+' '+p.cat).toLowerCase().includes(ranking.label)) : [];
        const matches = (related.length ? related : ranked.filter(p=>scores.get(p.img)>=best-0.09)).slice(0,6);
        message.textContent = !matches.length ? 'No hay fotos para comparar en este momento.' :
          related.length ? 'Posibles coincidencias por tipo de producto y apariencia.' :
          best < 0.65 ? 'Sin una coincidencia clara. Estas son las opciones más cercanas. Prueba con otro ángulo.' :
          'Similitud visual. Comprueba el modelo y las medidas.';
        results.replaceChildren(...matches.map(productSuggestion));
      } catch {
        if (task===id) {
          clearTimeout(timer);
          worker?.terminate();
          message.textContent=preview.hidden ? 'No se pudo leer la imagen. Prueba con un JPG o PNG.' : 'No se pudo completar la búsqueda. Revisa tu conexión o busca por nombre.';
        }
      }
    };
  });

  function crearBuscador(root) {
    const input = $('input[type="search"]', root);
    if (!input) return null;
    let panel = $('.search-panel', root);
    if (!panel) {
      panel = document.createElement('div');
      panel.className='search-panel';
      panel.innerHTML='<ul class="suggest-list"></ul>';
      root.append(panel);
    }
    const camera = document.createElement('button');
    camera.type='button';
    camera.className='search-camera';
    camera.title='Buscar por foto';
    camera.setAttribute('aria-label',camera.title);
    camera.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"><path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>';
    root.insertBefore(camera,panel);
    camera.onclick=()=>{buscador.cerrar();photo.showModal();};
    input.autocomplete='off';
    const ul = $('.suggest-list',panel);
    const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      .replace(/\braton(es)?\b/g,'mouse').replace(/\bpilas?\b/g,'bateria').replace(/\blicencias?\b/g,'licencia');
    const buscador = {
      abrir() {
        this.pintarSugerencias();
        panel.classList.toggle('open',!!ul.children.length);
        panel.scrollTop=0;
      },
      cerrar() {panel.classList.remove('open');},
      pintarSugerencias() {
        ul.replaceChildren();
        const q=input.value.trim();
        const query=plain(q);
        const terms=query.replace(/\b(?:smartphones?|celulares|moviles)\b/g,'celular').replace(/\b(?:laptops|notebooks?)\b/g,'laptop').split(/\s+/).filter(t=>!['de','para','un','una'].includes(t));
        function add(node) {
          const li=document.createElement('li');
          li.append(node);
          ul.append(li);
        }
        function action(label,value) {
          const b=document.createElement('button');
          b.type='button';
          b.textContent=label;
          b.onclick=()=>{input.value=value;buscador.ejecutar(value);};
          add(b);
        }
        if (!query) {
          PRODUCTOS.filter(p=>p.stock>0 && (p.tipo==='digital'||p.cat==='antivirus')).slice(0,2).forEach(p=>add(productSuggestion(p)));
          [...new Set([...historialBusquedas(),'Antivirus','Laptop','Celular','Mouse'])].slice(0,5).forEach(t=>action(t,t));
          return;
        }
        const matches=[];
        for (const p of PRODUCTOS) {
          if (terms.length===1 && ['celular','laptop','licencia'].includes(terms[0]) && department(p)!==terms[0]+(terms[0]==='celular'?'es':'s')) continue;
          const name=plain(p.nombre);
          const text=plain([name,department(p),p.marca,p.cat,p.model,p.sku,p.tipo,p.tipo==='digital'||p.cat==='antivirus'?'licencia':'',p.resumen,...Object.values(p.specs||{})].join(' '));
          if (terms.every(t=>text.includes(t))) matches.push({p,rank:(p.stock?0:4)+(name.startsWith(query)?0:name.includes(query)?1:2)});
        }
        matches.sort((a,b)=>a.rank-b.rank).slice(0,5).forEach(({p})=>add(productSuggestion(p)));
        const segment=intent(query);
        if(!matches.some(m=>m.p.stock>0) && segment!=='otros' && window.AnluvAdvice){
          const ask=document.createElement('button');
          ask.type='button';
          ask.textContent=segment==='licencias'?'Consultar licencia o renovación →':'Cotizar por modelo y presupuesto →';
          ask.onclick=()=>{buscador.cerrar();AnluvAdvice(segment,null,{query:q});};
          add(ask);
        }
        action(matches.length ? 'Ver resultados en el catálogo →' : 'Buscar «'+q+'» en el catálogo →',q);
      },
      ejecutar(q) {
        guardarBusqueda(q);
        this.cerrar();
        input.blur();
        window.AnluvCatalogReady.then(()=>document.dispatchEvent(new CustomEvent('anluv:buscar',{detail:{q}})));
      }
    };
    input.addEventListener('focus',()=>buscador.abrir());
    input.addEventListener('input',()=>buscador.abrir());
    document.addEventListener('click',e=>{if(!root.contains(e.target)) buscador.cerrar();});
    root.addEventListener('keydown',e=>{
      if(e.key==='Escape') { e.preventDefault(); input.focus(); buscador.cerrar(); }
      if(e.target===input && e.key==='Enter' && !e.isComposing) buscador.ejecutar(input.value.trim());
      if(['ArrowDown','ArrowUp'].includes(e.key) && panel.classList.contains('open')){
        e.preventDefault();
        const items=[input,...$$('a,button',ul)];
        const delta=e.key==='ArrowDown'?1:-1;
        items[(items.indexOf(e.target)+delta+items.length)%items.length].focus();
      }
    });
    root.addEventListener('focusout',e=>{if(e.relatedTarget && !root.contains(e.relatedTarget)) buscador.cerrar();});
    window.AnluvCatalogReady?.then(()=>{if(document.activeElement===input)buscador.abrir();});
    return buscador;
  }
  const buscadores = $$('.searchbox-wrap').map(crearBuscador).filter(Boolean);
  window.AnluvBuscador = buscadores[0] || null;

  /* ---------- Reveal al hacer scroll ---------- */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    $$('.reveal').forEach(el => io.observe(el));
  } else {
    $$('.reveal').forEach(el => el.classList.add('in'));
  }

  window.AnluvCategories = function() {
      const categoryName = slug => slug.replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
      return [...new Set(PRODUCTOS.map(p => p.cat))].sort().map(id => ({ id, nombre: window.ANLUV_CATEGORY_NAMES?.[id] || (CATEGORIAS.find(c => c.id === id) || {}).nombre || categoryName(id) }));
  };
  window.AnluvFamilies = function(categoriasCatalogo) {
      const groupDefinitions = [
        {id:'laptops',name:'Laptops',match:/^(laptops?|notebooks?|macbooks?|portatiles|computadoras-portatiles) /},
        {id:'celulares',name:'Celulares',match:/^(celular(es)?|smartphones?|telefonos(-moviles)?|moviles|iphones?) /},
        {id:'perifericos',name:'Periféricos',match:/mouse|teclad|webcam|para-laptop/},
        {id:'audio',name:'Audio',match:/audio|auricular|audifono|parlante|microfono|headset/},
        {id:'movilidad',name:'Movilidad',match:/scooter|movilidad/},
        {id:'mochilas',name:'Mochilas',match:/mochila/},
        {id:'auto',name:'Para el auto',match:/auto|vehiculo|carro/}
      ];
      const assignedCategories = new Set();
      const groupedCategories = groupDefinitions.map(group => {
        const categories = categoriasCatalogo.filter(category => !assignedCategories.has(category.id) && group.match.test((category.id + ' ' + category.nombre).toLowerCase()));
        categories.forEach(category => assignedCategories.add(category.id));
        return {...group, categories};
      }).filter(group => group.categories.length);
      const remainingCategories = categoriasCatalogo.filter(category => !assignedCategories.has(category.id) && !/^(antivirus|licencias?|software)$/i.test(category.id));
      if (remainingCategories.length) groupedCategories.push({id:'otros',name:'Otros',detail:'Productos especiales y novedades',categories:remainingCategories});
      return groupedCategories;
  };
  window.AnluvSuggestion = productSuggestion;

  /* ---------- Utilidades exportadas ---------- */
  window.Anluv = {
    precio, precioDual, simbolo, toast, waLink, I, department, intent, equipmentFacts, isLicense, label, recent, viewed, hit,
    setMoneda,
    get moneda() { return moneda; },
  };
  window.AnluvWish = Wish;

  pintarCarrito();
  window.AnluvCatalogReady.then(()=>{
    if (!PRODUCTOS.length) return;
    const count=Cart.items.length;
    Cart.items=Cart.items.filter(i=>PRODUCTOS.some(p=>p.id===i.id));
    if (Cart.items.length!==count) {Cart.save();toast('Se retiraron productos que ya no están publicados.');}
    pintarCarrito();
  });
  document.addEventListener('anluv:moneda', () => { pintarCarrito(); });
})();
