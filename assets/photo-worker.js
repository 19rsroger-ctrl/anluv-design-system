// Solo recibe píxeles reducidos. No envía imágenes ni datos del cliente.
importScripts('vision/tf.min.js');
const ready = (async () => {
  await tf.setBackend('cpu');
  const [net, index] = await Promise.all([
    tf.loadLayersModel(new URL('vision/model.json',self.location.href).href),
    fetch('vision/index.json',{cache:'no-cache'}).then(r=>r.json())
  ]);
  const encoder = tf.model({inputs:net.inputs,outputs:net.getLayer('global_average_pooling2d_1').output});
  return {encoder:tf.model({inputs:net.inputs,outputs:[encoder.output,net.output]}),index};
})();
self.onmessage = async ({data}) => {
  try {
    const {encoder,index} = await ready;
    const [features,classes] = tf.tidy(() => {
      const pixels = tf.tensor3d(data,[224,224,4]).slice([0,0,0],[224,224,3]);
      return encoder.predict(pixels.expandDims().div(127.5).sub(1)).map(t=>t.dataSync());
    });
    const norm = Math.hypot(...features);
    const ranked = Object.entries(index).map(([url,v]) => {
      const dot = v.reduce((sum,n,i)=>sum+n*features[i],0);
      return [url,dot/(norm*Math.hypot(...v)||1)];
    }).sort((a,b)=>b[1]-a[1]);
    // Clases ImageNet de MobileNet V1 que corresponden a familias de la tienda.
    const labels = {402:'guitarra',414:'mochila',508:'teclado',546:'guitarra',613:'mando',
      620:'laptop',632:'parlante',650:'micrófono',670:'scooter',673:'mouse',681:'laptop',774:'sandalia'};
    const confidence = Math.max(...classes);
    const label = confidence >= 0.35 ? labels[classes.indexOf(confidence)] : null;
    postMessage({ranked,label});
  } catch { postMessage(null); }
};
