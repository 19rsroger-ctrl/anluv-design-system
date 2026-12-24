(() => {
  const $ = selector => document.querySelector(selector);
  const header = $('.topbar');
  const menu = $('#shop-menu');
  const body = $('#menu-body');
  const triggers = document.querySelectorAll('[data-panel]');
  const titles = {how:'¿Cómo comprar?', tech:'Explora por categoría', licenses:'Licencias', saved:'Favoritos', help:'¿En qué te ayudamos?'};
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
      img.src = group.id==='celulares' ? (PRODUCTOS.find(p=>Anluv.department(p)==='celulares')?.img || '/assets/brand/logo-mark.svg') : '/assets/brand/'+group.id+'.webp';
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
  window.AnluvAdvice = (key,product,options={})=>{
    const license = key==='licencias';
    const phone = key==='celulares';
    const inline=options.container;
    if(!inline){
      body.replaceChildren();
      menu.dataset.panelName='advice';
      $('#menu-name').textContent = license ? 'Comprueba la compatibilidad' : phone ? 'Encuentra tu celular' : 'Elige tu laptop';
    }
    const form = add(inline||body,'form','','advisor');
    const query=options.query||'';
    const fields = [];
    function field(title,choices,placeholder) {
      const label = add(form,'label',title);
      const input = add(label,choices?'select':'input');
      if (choices) choices.forEach(value=>input.add(new Option(value,value)));
      else { input.placeholder=placeholder; input.maxLength=70; }
      fields.push({title,input});
    }
    if (license) {
      field('Sistema',['Por confirmar','Windows','macOS','Android','iOS','Otro o no lo sé']);
      field('Equipos',['1','2','3','4 o más']);
      field('Necesito',['Una licencia nueva','Renovar mi licencia','Ayuda para elegir']);
    } else {
      if(!inline)field('Uso principal',phone?['Por definir','Uso diario','Fotos y video','Juegos','Trabajo']:['Por definir','Trabajo','Estudios','Diseño y edición','Juegos']);
      field('Modelo preferido',null,'Cualquier modelo');
      field('Presupuesto máximo (S/)',null,'Sin límite');
      const budget=fields.at(-1).input;
      const limit=query.match(/\b(?:hasta|menos de|m[aá]ximo|max(?!\s*\d+\s*(?:gb|tb)))\s*(?:s\/)?\s*(\d{1,3}(?:[., ]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil\b)?/i);
      if(limit)budget.value=Number(limit[1].replace(/[., ](?=\d{3}\b)/g,'').replace(',','.'))*(limit[2]?1000:1);
      fields.at(-2).input.value=query.replace(limit?.[0]||'','').replace(/\b(?:busco|quiero|una?|celulares?|celular|laptops?|smartphones?)\b/gi,'').trim().slice(0,70);
      budget.type='number';budget.min='1';budget.step='any';
    }
    if(license && (options.renew||/renov/i.test(query)))fields[2].input.selectedIndex=1;
    else if(license && query)fields[2].input.selectedIndex=2;
    if(license && query)add(form,'p','Tu búsqueda · '+query);
    const result = add(form,'div');
    result.setAttribute('aria-live','polite');
    const update=()=>{
      result.replaceChildren();
      if(inline){result.hidden=true;return;}
      const matches=PRODUCTOS.filter(p=>p.stock>0 && Anluv.department(p)===key &&
        (license || ((!fields.at(-1).input.value || p.precio<=Number(fields.at(-1).input.value)) &&
         [p.nombre,p.marca,p.model].join(' ').toLowerCase().includes(fields.at(-2).input.value.trim().toLowerCase()))));
      if (!license && matches.length) {
        add(result,'small','Disponibles por modelo y presupuesto');
        matches.slice(0,3).forEach(p=>result.append(AnluvSuggestion(p)));
      } else add(result,'p',license?'ANLUV verificará la versión y la cobertura de tu equipo antes de que pagues.':'Sin coincidencias en stock. Consulta opciones por WhatsApp.');
    };
    form.oninput=update;
    update();
    add(form,'button',inline?'Cotizar por WhatsApp →':'Consultar por WhatsApp →','btn btn-accent');
    if(inline)add(form,'small','Revisa el mensaje antes de enviarlo. Sin compromiso de compra.');
    form.onsubmit=e=>{
      e.preventDefault();
      const subject=product?Anluv.label(product):key;
      const msg=['Hola ANLUV, quisiera consultar sobre '+subject, ...(license&&query?['Busco: '+query]:[]),...fields.filter(f=>f.input.value.trim()).map(f=>f.title+': '+f.input.value.trim()),
        license?'¿Me confirman compatibilidad, activación y entrega?':'¿Qué modelos tienen disponibles y a qué precio?'].join('\n');
      Anluv.hit('inquiry','@'+key);
      window.open(Anluv.waLink(msg),'_blank','noopener');
    };
    if(inline)return;
    if (!menu.open) menu.showModal();
    menu.scrollTop=0;
    $('.menu-head button').focus();
  };
  function howToBuy() {
    const steps=add(body,'ol','','how-steps');
    for(const [title,description] of [
      ['Elige tu producto','Toca «Comprar ahora» o «Comprar licencia». Para llevar varios, usa «+ Carrito» y luego «Continuar con la compra».'],
      ['Elige la entrega','Puedes pedir envío a domicilio o recojo gratis. Para ESET, elige instalación remota o envío del código.'],
      ['Envía tu pedido','Indica tu WhatsApp y toca «Enviar pedido». Si falta calcular el envío, toca «Solicitar cotización». Guarda el código que aparece.'],
      ['Espera nuestra confirmación','Te escribiremos por WhatsApp para confirmar la entrega y el total. Después podrás pagar por Yape, Plin o transferencia.']
    ]){
      const row=add(steps,'li');
      add(row,'strong',title);
      add(row,'span',description);
    }
    if(AnluvCart.items.length)action('Ver mi carrito →',()=>{menu.close();$('.topbar [data-open-cart]').click();});
    if($('#ficha-comprar') && !$('#ficha-comprar').disabled){
      action('Comprar este producto →',()=>{menu.close();$('#ficha-comprar').click();});
    }else catalog(body,'Ver catálogo →');
    const link=add(body,'a','Pedir ayuda por WhatsApp ↗','menu-action');
    link.href=Anluv.waLink('Hola ANLUV, necesito ayuda para hacer un pedido.');
    link.target='_blank';
    link.rel='noopener';
  }
  function assist() {
    action('¿Cómo comprar? →',()=>open('how'));
    action('Elegir o renovar una licencia →',()=>AnluvAdvice('licencias'));
    action('Encontrar una laptop →',()=>AnluvAdvice('laptops'));
    action('Encontrar un celular →',()=>AnluvAdvice('celulares'));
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
    if (panel==='how') return howToBuy();
    if (panel==='help') return assist();
    if (!ready) return add(body,'p','Cargando productos…');
    if (panel==='tech') {
      const grid = add(body,'div','','menu-grid');
      for (const group of AnluvFamilies(AnluvCategories())) catalog(grid,group.name,group);
      action('Consultar celulares →',()=>AnluvAdvice('celulares'));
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
    else {
      add(body,'a','Guía de licencias →','menu-action').href='/licencias/';
      action('Renovar una licencia →',()=>AnluvAdvice('licencias',null,{renew:true}));
      action('Comprobar compatibilidad →',()=>AnluvAdvice('licencias'));
    }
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
    if (menu.open && menu.dataset.panelName!=='advice') render(menu.dataset.panelName);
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
    header.classList.toggle('away',!AnluvCart.items.length && y>140 && y>last && !menu.open && !$('.search-panel.open'));
    last = y;
  }
  document.addEventListener('anluv:cart',()=>header.classList.remove('away'));
  header.addEventListener('focusin',()=>header.classList.remove('away'));
  addEventListener('scroll',sync,{passive:true});
  sync();
})();
