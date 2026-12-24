(()=>{
  const $=selector=>document.querySelector(selector);
  const config=window.ANLUV_SUPABASE;
  async function query(path,payload){
    const response=await fetch(config.url+'/rest/v1/'+path,{
      method:payload?'POST':'GET',
      headers:{apikey:config.anonKey,'Content-Type':'application/json'},
      body:payload?JSON.stringify(payload):undefined,
      signal:AbortSignal.timeout(7000)
    });
    if(!response.ok) throw new Error('Servicio no disponible');
    return response.json();
  }

  const normalize=s=>s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
  const baseZones=["ate — hasta puruchuco", "santa anita", "el agustino", "la molina", "san luis", "la victoria", "san borja", "barranco", "breña", "cercado de lima", "jesús maría", "lince", "magdalena del mar", "miraflores", "pueblo libre", "rímac", "san isidro", "san juan de lurigancho — hasta bayóvar", "san miguel", "santiago de surco", "surquillo", "bellavista", "carmen de la legua reynoso", "la perla", "chorrillos", "comas", "independencia", "los olivos", "san juan de miraflores", "san martín de porres", "villa el salvador", "villa maría del triunfo", "ate — vitarte", "ate — santa clara", "callao", "carabayllo", "puente piedra", "lurín", "pachacámac — manchay", "ate — huaycán", "la punta", "ventanilla — hasta la municipalidad", "chaclacayo", "lurigancho — chosica", "lurigancho — ñaña", "mi perú", "ancón", "cieneguilla", "pachacámac — otros sectores", "pucusana", "punta hermosa", "punta negra", "san bartolo", "santa maría del mar", "santa rosa", "ate — gloria grande", "ate — otros sectores", "san juan de lurigancho — otros sectores", "ventanilla — otros sectores", "lurigancho — otros sectores"];
  const pen=n=>'S/ '+n.toFixed(2);
  function special(lines){
    // Insured delivery takes precedence in a mixed cart.
    if(lines.some(({p})=>/^(laptops?|celulares?|smartphones?|iphone|macbook|notebook|telefono-movil)(-|$)/.test(p.cat)||/^(iphone|macbook|laptop|smartphone|celular)-/.test(p.id))) return 'Envío asegurado por cotizar';
    let grams=0,height=0;
    for(const {p,qty} of lines){
      if(/^(scooter|guitarra|silla)-/.test(p.id)||/^(scooter|guitarra)/.test(p.cat)) return 'Envío especial por cotizar';
      const [g,...sides]=p.parcel||[null,null,null,null];
      if(!g||!sides.every(Boolean)){
        if(!g&&!sides.some(Boolean)&&lines.length===1&&qty===1&&/^(mouse-|cable-|cubierta-de-plastico-|pila-)/.test(p.id)) continue;
        return 'Confirmaremos peso, medidas y envío';
      }
      const [l,w,h]=sides.sort((a,b)=>b-a);
      grams+=g*qty;
      height+=h*qty;
      if(grams>1500||l>30||w>20||height>15) return 'Envío especial por cotizar';
    }
    return '';
  }
  function estimate(eta){
    const match=eta.match(/^(\d+)\s*[–-]\s*(\d+)\s*h$/i);
    if(!match)return eta;
    const fmt=new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'numeric',month:'short'});
    const now=Date.now();
    return eta+' · '+match.slice(1).map(h=>fmt.format(now+h*3600000)).join(' – ')+' si confirmas hoy';
  }
  let fallback;
  function choice(){
    try{return fallback||JSON.parse(sessionStorage.getItem('anluv.delivery'))||{};}catch{return fallback||{};}
  }
  function calculator(root,prefix=''){
    const $=selector=>root.querySelector(selector.replace('#','#'+prefix));
    const district=$('#qb-district input');
    const point=$('#pickup-point');
    const methods=root.querySelectorAll('.choices input');
    const pickupOption=root.querySelector('input[value="pickup"]');
    const isPickup=()=>pickupOption.checked;
    const sectors=$('#delivery-sector');
    const quote=$('#delivery-quote');
    let prices=[],zones=[],total,items,reason,session=0,revision=0,loading,summary;
    let delivery;
    function show(text,zone='Cotización',fee=null,pending=false){
      delivery={zone,fee,pending};
      if(!prefix) $('#street-field').hidden=fee===null||isPickup()||root.hidden;
      summary=text;
      quote.textContent=text;
      if(!prefix)root.dispatchEvent(new Event('deliverychange'));
    }
    async function calculate(reset){
      const token=++revision;
      const pickup=isPickup();
      $('#pickup-label').hidden=!pickup;
      $('#qb-district').hidden=pickup;
      const name=district.value.trim();
      const matches=zones.filter(z=>normalize(z.split(' — ')[0])===normalize(name));
      const split=matches.some(z=>z.includes(' — '));
      $('#sector-label').hidden=pickup||!split;
      if(reset){
        sectors.replaceChildren(new Option('Selecciona tu sector',''));
        for(const z of matches) sectors.add(new Option((z.split(' — ')[1]||'General').replace(/(^| )\p{L}/gu,c=>c.toUpperCase()),z));
      }
      if(pickup)return show('Recojo gratis en '+point.value+'. Coordinamos el horario por WhatsApp.'+(prefix?'\nTotal: '+pen(total):''),'Recojo',0);
      if(!name)return show(reason?'Indica tu distrito. Te confirmaremos el costo del envío por WhatsApp.':'Escribe tu distrito para calcular el envío.');
      if(split&&!sectors.value)return show('Elige tu sector para calcular el envío.');
      const zone=split?sectors.value:name;
      const rate=prices.find(r=>normalize(r.zone)===normalize(zone));
      if(reason)return show(reason+'. Te enviaremos el total por WhatsApp antes de pagar.');
      if(loading)return show('Consultando envío…','Cotización',null,true);
      if(!rate)return show('Envío y plazo por cotizar en WhatsApp antes de pagar.');
      const fee=Number(rate.fee);
      show('Calculando envío…','Cotización',null,true);
      let discount=0;
      try{
        const value=await query('rpc/delivery_discount',{items,destination:rate.zone});
        if(Number.isFinite(value)&&value>0)discount=Math.min(value,fee);
      }catch{
        if(token===revision)show('Tarifa base: '+pen(fee)+' · Confirma descuentos y total por WhatsApp.');
        return;
      }
      if(token!==revision)return;
      show('Envío: '+(fee===discount?'gratis':pen(fee-discount))+(discount?' · Ahorras '+pen(discount):'')+'\n'+estimate(rate.eta)+(prefix?'\nTotal: '+pen(total+fee-discount):''),rate.zone,Number((fee-discount).toFixed(2)));
    }
    function populate(saved){
      const names=[...new Set(zones.map(z=>z.split(' — ')[0]))].sort((a,b)=>a.localeCompare(b,'es'));
      $('#district-list').replaceChildren(...names.map(n=>new Option('',n.replace(/(^| )\p{L}/gu,c=>c.toUpperCase()))));
      calculate(true);
      if(saved && [...sectors.options].some(o=>o.value===saved)){
        sectors.value=saved;
        calculate(false);
      }
    }
    function remember(){
      const known=zones.find(z=>normalize(z.split(' — ')[0])===normalize(district.value));
      // Only keep a catalog district, never free-form address text.
      const selection={pickup:isPickup()?point.value:false,district:known?district.value.trim():'',sector:sectors.value};
      try{sessionStorage.setItem('anluv.delivery',JSON.stringify(selection));}catch{}
      fallback=selection;
    }
    district.oninput=()=>{calculate(true);remember();};
    for(const control of [...methods,point,sectors])control.onchange=()=>{calculate(false);remember();};
    return {
      async start(physical,amount,lines){
        const id=++session;
        ++revision;
        root.hidden=quote.hidden=$('#sector-label').hidden=!physical;
        if(!physical){delivery={zone:'Digital',fee:0};return;}
        const savedChoice=choice();
        const selected=savedChoice.pickup?pickupOption:root.querySelector('input[value="ship"]');
        selected.checked=true;
        const legacy=['pickup-gloria','pickup-computelectronic','pickup-cyberplaza'];
        const location=Array.from(point.options).findIndex(o=>o.value===savedChoice.pickup);
        point.selectedIndex=location>=0?location:Math.max(0,legacy.indexOf(savedChoice.pickup));
        district.value=savedChoice.district||'';
        total=amount;
        const parcels=lines.filter(({p})=>p.tipo!=='digital');
        reason=special(parcels);
        items=parcels.map(({p,qty})=>({slug:p.id,qty}));
        prices=[];
        zones=baseZones;
        loading=true;
        populate(savedChoice.sector);
        try{
          const data=await query('store_rates?select=zone,fee,eta&enabled=eq.true&order=zone');
          if(id!==session)return;
          prices=data;
          zones=[...new Set([...baseZones,...prices.map(r=>r.zone)])];
        }catch{if(id!==session)return;}
        loading=false;
        populate(sectors.value||choice().sector);
      },
      current(){return delivery;},
      message(){
        if(isPickup())return summary;
        const zone=sectors.value||district.value.trim();
        return 'Destino: '+(zone||'por coordinar')+'\n'+(!zone||(!$('#sector-label').hidden&&!sectors.value)||delivery.pending?'Envío por cotizar en WhatsApp.':summary);
      }
    };
  }
  const fields=$('.delivery-fields');
  const checkout=calculator(fields);
  window.AnluvDelivery=checkout;
  checkout.preview=(p,quantity)=>{
    const panel=$('#delivery-preview');
    if(!panel)return;
    const clone=fields.cloneNode(true);
    clone.querySelectorAll('[id]').forEach(el=>el.id='preview-'+el.id);
    clone.querySelectorAll('input[type=radio]').forEach(input=>input.name='preview-delivery');
    clone.querySelector('input[list]').setAttribute('list','preview-district-list');
    clone.querySelector('#preview-street-field').hidden=true;
    panel.append(clone);
    panel.hidden=false;
    const preview=calculator(clone,'preview-');
    let timer;
    function refresh(){
      clearTimeout(timer);
      if(!panel.open)return;
      const qty=quantity();
      preview.start(true,p.precio*qty,[{p,qty}]);
    }
    checkout.refresh=refresh;
    panel.ontoggle=refresh;
    const update=()=>{
      if(!panel.open)return;
      clearTimeout(timer);
      clone.querySelector('[role=status]').textContent='Actualizando total…';
      timer=setTimeout(refresh,200);
    };
    $('#qty').addEventListener('input',update);
    for(const id of ['#qty-menos','#qty-mas'])$(id).addEventListener('click',update);
  };

  const banner=$('#resume-cart');
  if(banner){
    let dismissed=false;
    function showCart(){
      const cart=AnluvCart.items;
      const products=cart.map(i=>PRODUCTOS.find(p=>p.id===i.id));
      banner.hidden=dismissed || !cart.length || products.some(p=>!p);
      if(banner.hidden) return;
      const ok=products.every((p,i)=>p.stock>=cart[i].qty);
      $('#resume-amount').textContent=ok ? AnluvCart.count()+' en tu carrito · '+Anluv.precio(AnluvCart.subtotal()) : 'Revisa la disponibilidad de tu carrito';
      $('#resume-product').textContent=Anluv.label(products[0])+(products.length>1?' y '+(products.length-1)+' más':'');
      $('#resume-image').src=products[0].img || '/assets/brand/logo-mark.svg';
    }
    $('#resume-dismiss').onclick=()=>{dismissed=true;banner.hidden=true;};
    window.AnluvCatalogReady.then(showCart);
    document.addEventListener('anluv:cart',showCart);
    window.addEventListener('pageshow',showCart);
  }

  const voices=$('#customer-voices');
  if(voices) window.AnluvCatalogReady.then(async()=>{
    try{
      const reviews=await query('rpc/storefront_reviews',{});
      const list=voices.querySelector('div');
      for(const entry of reviews){
        const product=PRODUCTOS.find(p=>p.id===entry.slug);
        if(!product)continue;
        const card=document.createElement('article');
        const score=document.createElement('strong');
        score.textContent=entry.stars+' de 5 · Compra verificada';
        const text=document.createElement('blockquote');
        text.textContent=entry.body;
        const link=AnluvSuggestion(product);
        link.href=link.href.split('#')[0]+'#reviews';
        card.append(score,text,link);
        list.append(card);
      }
      voices.hidden=!list.childElementCount;
    }catch{voices.hidden=true;}
  });
  const host=$('#reviews');
  if(!host) return;
  const token=location.hash.match(/^#opinar=([0-9a-f-]{36})$/i)?.[1];
  if(token) history.replaceState(null,'',location.pathname+location.search+'#reviews');
  window.AnluvCatalogReady.then(async()=>{
    const item=document.body.dataset.slug || new URLSearchParams(location.search).get('id');
    if(!PRODUCTOS.some(p=>p.id===item)) return;
    if(token){
      host.hidden=false;
      const form=$('#review-form');
      form.hidden=false;
      const info=$('#review-status');
      form.onsubmit=async e=>{
        e.preventDefault();
        const body=form.elements.opinion.value.trim();
        if(body.length<3){info.textContent='Escribe al menos tres caracteres.';return;}
        const button=form.querySelector('button');
        button.disabled=true;
        try {
          const ok=await query('rpc/leave_feedback',{item,code:token,comment_text:body,score:Number(form.elements.rating.value)});
          info.textContent=ok?'Gracias por tu opinión. Quedó pendiente de revisión.':'El enlace ya se utilizó, venció o no corresponde a este pedido.';
          form.hidden=true;
          history.replaceState(null,'',location.pathname+location.search+'#reviews');
        } catch {
          info.textContent='No se pudo enviar. Inténtalo de nuevo.';
          button.disabled=false;
        }
      };
      requestAnimationFrame(()=>host.scrollIntoView());
    }
    try {
      const reviews=await query('rpc/read_feedback',{item});
      if(!reviews.length) return;
      host.hidden=false;
      for(const r of reviews){
        const block=document.createElement('article');
        const title=document.createElement('strong');
        title.textContent='★'.repeat(r.stars)+' '+r.stars+'/5 · Compra verificada · '+r.day;
        const text=document.createElement('p');
        text.textContent=r.body;
        block.append(title,text);
        host.append(block);
      }
    } catch { /* Las opiniones no bloquean la ficha. */ }
  });
})();
