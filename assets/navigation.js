(() => {
  const $ = selector => document.querySelector(selector);
  const header = $('.topbar');
  const menu = $('#shop-menu');
  const body = $('#menu-body');
  const triggers = document.querySelectorAll('[data-panel]');
  const titles = {tech:'Explora por categoría', licenses:'Licencias', saved:'Favoritos', help:'¿En qué te ayudamos?'};
  let ready = false;
  function add(parent, tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }
  function action(text, handler) {
    add(body,'button',text,'menu-action').onclick = handler;
  }
  function catalog(parent, label, group) {
    const link = add(parent,'a',label,group ? 'menu-family' : 'menu-action');
    link.href = group ? '/?familia='+group.id+'#catalogo' : '/#catalogo';
    if (group) {
      const img = new Image(84,84);
      img.alt = '';
      img.src = '/assets/brand/'+group.id+'.webp';
      link.prepend(img);
    }
    link.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      menu.close();
      const target = group ? $('.visual-category[data-family="'+group.id+'"]') : $('.browse-title a');
      if (target) {
        event.preventDefault();
        target.click();
        if (!group) $('#catalogo').scrollIntoView();
      }
    };
  }
  function assist() {
    action('Elegir una licencia →',()=>open('licenses'));
    action('Explorar por categoría →',()=>open('tech'));
    action('Buscar con una foto →',()=>{
      menu.close();
      $('.topbar .search-camera').click();
    });
    const product = $('.ficha h1')?.textContent.trim();
    const chat = product ? 'Hola, tengo una consulta sobre '+product : 'Hola, necesito ayuda para elegir un producto.';
    for (const [label,message] of [
      ['Consultar compatibilidad',chat+' ¿Me ayudan a comprobar si es compatible con mi equipo?'],
      ['Hablar con una persona por WhatsApp ↗',chat]
    ]) {
      const link = add(body,'a',label,'menu-action');
      link.href = Anluv.waLink(message);
      link.target = '_blank';
      link.rel = 'noopener';
    }
  }
  function render(panel) {
    body.replaceChildren();
    if (panel==='help') return assist();
    if (!ready) return add(body,'p','Cargando productos…');
    if (panel==='tech') {
      const grid = add(body,'div','','menu-grid');
      for (const group of AnluvFamilies(AnluvCategories())) catalog(grid,group.name,group);
      catalog(body,'Ver todo el catálogo →');
      return;
    }
    const saved = panel==='saved';
    const products = saved ? PRODUCTOS.filter(p=>AnluvWish.tiene(p.id)) :
      PRODUCTOS.filter(p=>p.tipo==='digital'||/^(antivirus|licencias?|software)$/i.test(p.cat))
        .sort((a,b)=>Number(b.stock>0)-Number(a.stock>0));
    if (!products.length) add(body,'p',saved ? 'Toca el corazón de un producto para guardarlo en este dispositivo.' : 'Por ahora no hay licencias en el catálogo.');
    for (const p of products) {
      const row = add(body,'div','','menu-row');
      row.append(AnluvSuggestion(p));
      if (saved) {
        const remove = add(row,'button','×');
        remove.setAttribute('aria-label','Quitar de favoritos '+p.nombre);
        remove.onclick = ()=>{
          AnluvWish.toggle(p.id);
          AnluvWish.restaurar();
          render(panel);
          ($('#menu-body button') || $('.menu-head button')).focus();
        };
      }
    }
    if (saved) catalog(body,'Ver todo el catálogo →');
    else action('Necesito ayuda para elegir →',()=>open('help'));
  }
  function open(panel) {
    menu.dataset.panelName = panel;
    $('#menu-name').textContent = titles[panel];
    render(panel);
    triggers.forEach(el=>el.setAttribute('aria-expanded',String(el.dataset.panel===panel)));
    if (!menu.open) menu.showModal();
    menu.scrollTop = 0;
    $('.menu-head button').focus();
  }
  triggers.forEach(el=>{
    el.setAttribute('aria-controls',menu.id);
    el.setAttribute('aria-haspopup','dialog');
    el.setAttribute('aria-expanded','false');
    el.onclick = ()=>open(el.dataset.panel);
  });
  $('.menu-head button').onclick = ()=>menu.close();
  menu.onclose = ()=>triggers.forEach(el=>el.setAttribute('aria-expanded','false'));
  menu.onclick = e=>{
    if (e.target!==menu) return;
    const r = menu.getBoundingClientRect();
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) menu.close();
  };
  function count() {
    const badge = $('.saved span');
    const n = ready ? PRODUCTOS.filter(p=>AnluvWish.tiene(p.id)).length : AnluvWish.items.length;
    badge.hidden = !n;
    badge.textContent = n;
    $('.saved').setAttribute('aria-label',n ? 'Favoritos ('+n+')' : 'Favoritos');
  }
  document.addEventListener('anluv:favorites',count);
  count();
  window.AnluvCatalogReady.then(()=>{
    ready = true;
    count();
    if (menu.open) render(menu.dataset.panelName);
  });
  let last = scrollY;
  const home = $('.dock a');
  const explore = $('.dock [data-panel="tech"]');
  function sync() {
    const y = scrollY;
    if (home) {
      const browsing = $('#seleccion').getBoundingClientRect().top < innerHeight*.35;
      home.classList.toggle('current',!browsing);
      explore.classList.toggle('current',browsing);
    }
    if (Math.abs(y-last)<8 && y>140) return;
    header.classList.toggle('away',y>140 && y>last && !menu.open && !$('.search-panel.open'));
    last = y;
  }
  header.addEventListener('focusin',()=>header.classList.remove('away'));
  addEventListener('scroll',sync,{passive:true});
  sync();
})();
