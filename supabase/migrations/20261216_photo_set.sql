update public.products set gallery_urls=array[
 '/assets/gallery/macbook-14-7.jpg','/assets/gallery/macbook-14-4.jpg',
 '/assets/gallery/macbook-14-5.jpg','/assets/gallery/macbook-14-6.jpg'
] where slug='macbook-pro-m1-pro-14-pulgadas-512gb-16gb-gris-espacial'
and cardinality(gallery_urls)=0 returning cardinality(gallery_urls) as fotos;
