(() => {
  let started=false, latest;
  const banner=document.querySelector('#new-order');
  const title=document.title;
  document.addEventListener('orders-loaded',event=>{
    latest=event.detail;
    banner.hidden=true;
    document.title=title;
  });

  window.startOrderAlerts=async (db,openOrders)=>{
    if(started)return;
    started=true;
    banner.onclick=openOrders;

    // Keep the panel useful without push permission. Never replace an editor mid-entry.
    let busy=false;
    async function check(){
      if(busy || !banner.hidden || document.hidden)return;
      busy=true;
      try{
        const {data,error}=await db.from('store_orders').select('web_id')
          .not('web_id','is',null).order('created_at',{ascending:false}).limit(1);
        if(error || !data.length || latest===data[0].web_id)return;
        banner.hidden=false;
        document.title='Nuevo pedido · ANLUV';
      }finally{busy=false}
    }
    const timer=setInterval(check,30000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('online',check);
    db.auth.onAuthStateChange(event=>{
      if(event!=='SIGNED_OUT')return;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',check);
      window.removeEventListener('online',check);
      banner.hidden=true;
      document.title=title;
    });

    const button=document.querySelector('#toggle-alerts');
    const status=document.querySelector('#alert-status');
    const help='Con el panel abierto verás aquí cada pedido nuevo.';
    if(!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)){
      status.textContent=help+(/iPhone|iPad|iPod/.test(navigator.userAgent)?
        ' Para recibir avisos en segundo plano, añade el panel a la pantalla de inicio desde Safari y ábrelo desde allí.':
        ' Para recibirlos también con el panel cerrado, usa un navegador compatible, como Chrome o Safari.');
      return;
    }
    navigator.serviceWorker.addEventListener('message',e=>{
      if(e.data==='open-orders')openOrders();
    });
    async function call(action,subscription){
      const {data,error}=await db.functions.invoke('order-alert',{body:{action,subscription}});
      if(error || !data)throw new Error('Avisos no disponibles');
      return data;
    }
    let enabled=false,registration;
    function show(active){
      enabled=active;
      status.textContent=active?'Recibirás un aviso en este dispositivo aunque cierres el panel.':
        'Actívalos en este dispositivo para recibirlos incluso con el panel cerrado.';
      button.textContent=active?'Desactivar avisos':'Activar avisos';
      button.hidden=false;
    }
    function blocked(){
      status.textContent=help+' Permite las notificaciones de anluv.com en tu navegador y vuelve a cargar la página.';
      button.hidden=true;
    }
    if(Notification.permission==='denied')return blocked();
    const register=async()=>{
      await navigator.serviceWorker.register('/order-alert-sw.js',{scope:'/admin.html'});
      return navigator.serviceWorker.ready;
    };
    button.onclick=async()=>{
      button.disabled=true;
      try{
        if(!enabled && await Notification.requestPermission()!=='granted'){
          if(Notification.permission==='denied')blocked();
          else status.textContent=help+' Activa los permisos para recibir avisos fuera del panel.';
          return;
        }
        status.textContent=enabled?'Desactivando avisos…':'Activando y enviando un aviso de prueba…';
        registration ||= await register();
        const manager=registration.pushManager;
        let sub=await manager.getSubscription();
        if(enabled){
          if(sub){
            await call('disable',sub);
            await sub.unsubscribe();
          }
          show(false);
        }else{
          if(!sub){
            const {key}=await call('key');
            const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
            sub=await manager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
          }
          await call('enable',sub);
          show(true);
        }
      }catch{
        status.textContent=enabled?'No se pudo confirmar la desactivación. Vuelve a intentarlo.':
          help+' No se pudieron activar los avisos externos. Revisa tu conexión o prueba otro navegador.';
      }finally{button.disabled=false}
    };
    try{
      registration=await register();
      const sub=await registration.pushManager.getSubscription();
      show(sub && (await call('status',sub)).enabled);
    }catch{
      show(false);
      status.textContent=help+' No se pudo verificar el estado de las notificaciones.';
    }
  };
})();
