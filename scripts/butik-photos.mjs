import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const sources=JSON.parse(await readFile('./src/butik/photoSources.json','utf8'));
const products=JSON.parse(await readFile('./src/butik/theme.json','utf8')).products;
const folder='./photos';
await mkdir(folder,{recursive:true});
const manifest={};
const tiles=[];
const errors=[];
const queue=[...Object.entries(sources).sort(([a],[b])=>a.localeCompare(b))];
async function prepare([sku,source]){
  if(!/^HG\d{2}$/.test(sku)||!products.some(p=>p.sku===sku))throw Error('Unknown product');
  const u=new URL(source);
  if(u.protocol!=='https:'||u.port||u.username||u.password||!((u.hostname==='cdn.faire.com'&&/^\/fastly\/[a-f0-9]{64}\.(?:png|jpe?g|webp)$/i.test(u.pathname))||(u.hostname==='img-cdn.ankorstore.com'&&/^\/api\/ankordam\/v1\/resize\/products\/images\/[0-9]+-[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(u.pathname))))throw Error('Invalid image address');
  const res=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(16000)});
  if(!res.ok||!/^image\/(?:jpeg|png|webp|avif)/.test(res.headers.get('content-type')||''))throw Error('Image HTTP '+res.status);
  const chunks=[];let n=0;
  for await (const chunk of res.body){n+=chunk.length;if(n>12*1024*1024)throw Error('Size');chunks.push(chunk)}
  const orig=Buffer.concat(chunks);
  const photo=sharp(orig,{limitInputPixels:24000000,failOn:'error'});
  const meta=await photo.metadata();
  if(Math.max(meta.width,meta.height)<175||!['jpeg','webp','png','heif'].includes(meta.format))throw Error('Small or unreadable photo');
  const {data,info}=await photo.rotate().resize({width:1100,height:1100,fit:'inside',withoutEnlargement:true}).webp({quality:86,effort:5}).toBuffer({resolveWithObject:true});
  const hash=createHash('sha256').update(data).digest('hex').slice(0,12);
  const file=sku.toLowerCase()+'-'+hash+'.webp';
  await writeFile(folder+'/'+file,data);
  manifest[sku]={file,width:info.width,height:info.height,bytes:data.length};
  const pos=Number(sku.slice(2))-1;
  const left=(pos%6)*164,top=Math.floor(pos/6)*180;
  const small=await sharp(data).resize(156,152,{fit:'contain',background:'white'}).png().toBuffer();
  tiles.push({left,top,input:small},{left,top:top+154,input:Buffer.from('<svg width="155" height="22" xmlns="http://www.w3.org/2000/svg"><text x="5" y="16" font-family="sans-serif" font-size="15">'+sku+'  '+info.width+'×'+info.height+'</text></svg>')});
}
async function worker(){
  while(queue.length){const pair=queue.shift();
    try{await prepare(pair)}catch(e){try{await prepare(pair)}catch(f){errors.push(pair[0]);console.error('Missing photo',pair[0],String(f.message).slice(0,65))}}
  }
}
await Promise.all(Array.from({length:4},()=>worker()));
await writeFile(folder+'/manifest.json',JSON.stringify(manifest,null,2));
await sharp({create:{width:984,height:1260,channels:3,background:'#f1f0eb'}}).composite(tiles).jpeg({quality:87}).toFile(folder+'/overview.jpg');
console.log('Photo check',Object.keys(manifest).length,'ready,',errors.length,'unavailable');
if(errors.length)process.exitCode=1;
