(()=>{
  const book=location.pathname.includes('reclamaciones');
  const root=document.querySelector('#care'),form=document.createElement('form');
  root.append(form);
  form.innerHTML=`<h2>${book?'Hoja de reclamación':'Solicita atención'}</h2>
  <label>Solicitud<select name="tipo">${(book?['Reclamo','Queja']:['Cambio','Devolución','Garantía']).map(x=>'<option>'+x+'</option>').join('')}</select></label>
  <label>Nombre y apellidos<input name="nombre" required autocomplete="name" maxlength="120"></label>
  <label>Correo para la respuesta<input name="correo" type="email" required maxlength="150" autocomplete="email"></label>
  <label>Teléfono<input type="tel" name="telefono" required maxlength="20"></label>
  ${book?`<label>Domicilio<input name="domicilio" required maxlength="180"></label>
  <label>Documento<select name="documento"><option>DNI</option><option>CE</option><option>Pasaporte</option><option>Otro</option></select></label>
  <label>Número de documento<input name="numero" required maxlength="24"></label>
  <label>Padre, madre o representante si eres menor de edad<input name="representante" maxlength="140"></label>
  <label>Bien contratado<select name="bien"><option>Producto</option><option>Servicio</option></select></label>
  <label>Monto reclamado en soles, si aplica<input name="monto" type="number" min="0" step=".01"></label>`:''}
  <label>Referencia de pedido o comprobante${book?' (opcional)':''}<input name="referencia" ${book?'':'required'} maxlength="100"></label>
  <label>Producto o servicio<input name="producto" required maxlength="180"></label>
  <label>Detalle del caso<textarea name="detalle" required maxlength="1800"></textarea></label>
  <label>¿Qué solución solicitas?<textarea name="pedido" required maxlength="800"></textarea></label>
  <label>Fotos opcionales · hasta 2 de 4 MB<input type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
  <small>Revisa la <a href="/privacidad/">política de privacidad</a>. No adjuntes claves ni datos de pago.</small>
  <button class="primary">Registrar y obtener constancia</button>`;
  const status=document.createElement('p');status.role='status';root.append(status);
  const cfg=window.ANLUV_SUPABASE;
  const newTicket=()=>crypto.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
    const v=crypto.getRandomValues(new Uint8Array(1))[0]&15;
    return (c==='x'?v:(v&3)|8).toString(16);
  });
  let ticket=newTicket();
  form.oninput=()=>ticket=newTicket();
  form.onsubmit=async e=>{
    e.preventDefault();
    const files=Array.from(form.querySelector('[type=file]').files);
    if(files.length>2||files.some(x=>x.size>4000000||!['image/png','image/jpeg','image/webp'].includes(x.type))){
      status.textContent='Elige hasta dos fotos JPG, PNG o WebP de hasta 4 MB cada una.';return;
    }
    const payload=Object.fromEntries(new FormData(form));
    const category=payload.tipo;
    form.inert=true;status.textContent='Registrando…';
    try{
      const res=await fetch(cfg.url+'/rest/v1/rpc/send_case',{method:'POST',headers:{apikey:cfg.anonKey,'Content-Type':'application/json'},body:JSON.stringify({ticket,category,payload}),signal:AbortSignal.timeout(18000)});
      if(!res.ok)throw Error();
      const data=await res.json();
      const summary=document.createElement('pre');
      summary.textContent='ANLUV · '+category+' N.º '+data.numero+' · '+new Date(data.fecha).toLocaleString('es-PE',{timeZone:'America/Lima'})+'\n'+Object.entries(payload).filter(([,v])=>v).map(([k,v])=>k+' · '+v).join('\n');
      const printBtn=document.createElement('button');printBtn.className='primary';printBtn.textContent='Imprimir o guardar PDF';printBtn.onclick=()=>window.print();
      form.replaceWith(summary,printBtn);
      status.textContent='Registro recibido. Conserva esta constancia.';
      for(const [i,file] of files.entries()){
        const upload=await fetch(cfg.url+'/storage/v1/object/care-private/'+ticket+'/'+(i+1),{method:'POST',headers:{apikey:cfg.anonKey,'Content-Type':file.type},body:file,signal:AbortSignal.timeout(20000)}).catch(()=>null);
        if(!upload?.ok)status.textContent='Registro recibido. No se adjuntó alguna foto. Coordina su envío indicando el número de caso.';
      }
    }catch{form.inert=false;status.textContent='No pudimos confirmar el registro. Revisa los campos y reintenta o contacta a ANLUV.';}
  };
})();
