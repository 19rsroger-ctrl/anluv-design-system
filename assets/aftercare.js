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

  const district=$('#qb-district input');
  const rates=document.createElement('datalist');
  rates.id='district-list';
  district.setAttribute('list',rates.id);
  const quote=document.createElement('p');
  quote.setAttribute('role','status');
  quote.id='delivery-quote';
  $('#qb-district').after(rates,quote);
  const normalize=value=>value.trim().toLowerCase().replace(/\s+/g,' ');
  let prices=[], current, request=0;
  function calculate(){
    const rate=prices.find(r=>normalize(r.zone)===normalize(district.value));
    const text=rate ? 'Envío: '+Anluv.precio(Number(rate.fee))+' · '+rate.eta+' · Total estimado: '+Anluv.precio(current+Number(rate.fee)) : '';
    quote.textContent=text || (district.value.trim()?'Zona sin tarifa publicada. Consulta el envío por WhatsApp.':'Indica tu distrito para estimar el envío. Si no hay tarifa, la confirmamos por WhatsApp.');
    return text;
  }
  district.oninput=calculate;
  window.AnluvDelivery={
    async start(physical,total){
      const id=++request;
      current=total;
      prices=[];
      rates.replaceChildren();
      quote.hidden=!physical;
      if(!physical) return;
      quote.textContent='Consultando tarifas…';
      try {
        const data=await query('store_rates?select=zone,fee,eta&enabled=eq.true&order=zone');
        if(id!==request) return;
        prices=data;
        for(const r of prices) rates.append(new Option(r.eta,r.zone));
        if(prices.length) calculate();
        else quote.textContent='Envío y plazo por confirmar en WhatsApp antes de pagar.';
      } catch {
        if(id===request) quote.textContent='No se pudo consultar la tarifa. Confirma el envío por WhatsApp.';
      }
    },
    message:()=>calculate() || 'Envío pendiente de cotización.'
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
