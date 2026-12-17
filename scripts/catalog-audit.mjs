import { readFile } from 'node:fs/promises';

const path = process.argv[2] || 'assets/catalog-snapshot.json';
const products = JSON.parse(await readFile(path, 'utf8'));
const physical = products.filter(p => p.type !== 'digital');
const missing = field => products.filter(p => !String(p[field] ?? '').trim()).length;
const zeroWithPositiveCopy = products.filter(p => Number(p.stock) <= 0 && /\b(disponible|en stock)\b/i.test(`${p.summary || ''} ${p.shipping || ''}`));
const feedEligible = physical.filter(p => p.image_url && Number(p.price) > 0 && Number(p.stock) > 0 && ['nuevo','usado','reacondicionado','openbox'].includes(p.condition));
const report = {
  total: products.length,
  physical: physical.length,
  digital: products.length - physical.length,
  missingImages: missing('image_url'),
  missingSummaries: missing('summary'),
  missingSeoTitles: missing('seo_title'),
  missingSeoDescriptions: missing('seo_description'),
  outOfStock: products.filter(p => Number(p.stock) <= 0).length,
  stockCopyMismatches: zeroWithPositiveCopy.length,
  merchantEligible: feedEligible.length,
};
console.log(JSON.stringify(report, null, 2));
if (zeroWithPositiveCopy.length) {
  console.error('Productos agotados con texto que afirma disponibilidad:');
  for (const p of zeroWithPositiveCopy) console.error(`- ${p.slug || p.name}`);
}
