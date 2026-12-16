const tf = require('@tensorflow/tfjs');
const sharp = require('sharp');
const fs = require('node:fs/promises');
const path = require('node:path');
const directory = 'assets/vision';
const base = 'https://storage.googleapis.com/tfjs-models/tfjs/mobilenet_v1_0.50_224/';
async function read(url) {
  const res = await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!res.ok) throw Error('HTTP '+res.status);
  return Buffer.from(await res.arrayBuffer());
}
async function batch(items,fn) {
  const out = [];
  for(let i=0;i<items.length;i+=6) out.push(...await Promise.all(items.slice(i,i+6).map(fn)));
  return out;
}
async function build() {
  const products = JSON.parse(await fs.readFile('assets/catalog-snapshot.json','utf8'));
  const model = JSON.parse(await read(base+'model.json'));
  const weights = model.weightsManifest.flatMap(g=>g.weights);
  const shards = await batch(model.weightsManifest.flatMap(g=>g.paths), file=>read(base+file));
  const data = Buffer.concat(shards);
  const net = await tf.loadLayersModel(tf.io.fromMemory({modelTopology:model.modelTopology,weightSpecs:weights,
    weightData:data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)}));
  const encoder = tf.model({inputs:net.inputs,outputs:net.getLayer('global_average_pooling2d_1').output});
  const entries = await batch(products,async product=>{
    try {
      if(!product.image_url?.startsWith(process.env.SUPABASE_URL+'/storage/v1/object/public/product-images/')) return null;
      const raw = await sharp(await read(product.image_url),{limitInputPixels:50000000}).rotate().flatten({background:'#fff'})
        .resize(224,224,{fit:'fill'}).toColourspace('srgb').raw().toBuffer();
      const vector = tf.tidy(()=>Array.from(encoder.predict(tf.tensor4d(new Uint8Array(raw),[1,224,224,3]).div(127.5).sub(1)).dataSync(),n=>+n.toFixed(4)));
      return [product.image_url,vector];
    } catch(e) { console.warn('Foto omitida:',e.message);return null; }
  });
  const index = Object.fromEntries(entries.filter(Boolean));
  console.log('Imágenes indexadas:',Object.keys(index).length);
  if (!Object.keys(index).length && products.some(p=>p.image_url)) throw Error('Sin fotos indexadas');
  await fs.mkdir(directory,{recursive:true});
  model.weightsManifest=[{paths:['weights.bin'],weights}];
  await fs.writeFile(directory+'/weights.bin',data);
  await fs.writeFile(directory+'/model.json',JSON.stringify(model));
  const pkg = path.dirname(require.resolve('@tensorflow/tfjs/package.json'));
  await fs.copyFile(path.join(pkg,'dist/tf.min.js'),directory+'/tf.min.js');
  await fs.writeFile(directory+'/index.json',JSON.stringify(index));
}
build().catch(e=>{console.error(e);process.exitCode=1});
