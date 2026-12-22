import {createServer} from 'vite';
import {chromium} from 'playwright';
import {writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
assert.ok(process.cwd().endsWith('/tmp/butik'),'Only run inside the isolated CI staging directory');
const theme=JSON.parse(await readFile('./src/butik/theme.json','utf8'));
const photos=JSON.parse(await readFile('./src/butik/photoFiles.json','utf8'));
const originals=JSON.parse(await readFile('./src/butik/photoSources.json','utf8'));
assert.deepEqual(Object.keys(photos).sort(),theme.products.map(p=>p.sku).sort());
assert.equal(new Set(Object.values(photos)).size,39);
for(const [sku,path] of Object.entries(photos)){
  assert.match(path,new RegExp('^/butik-foton/'+sku.toLowerCase()+'-[a-f0-9]{12}\\.webp$'));
  assert.ok(originals[sku].startsWith('https://'));
}
await writeFile('index.html','<!doctype html><html lang="sv"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fonts/site-fonts.css"><style>body{margin:0}</style><div id="root"></div><script type="module" src="/check.tsx"></script>');
await writeFile('check.tsx','import {createRoot} from "react-dom/client"; import Store from "./src/butik/Store"; createRoot(document.querySelector("#root")!).render(<Store/>);');
const server=await createServer({esbuild:{jsx:'automatic'},server:{host:'127.0.0.1'}});
await server.listen();
const browser=await chromium.launch({channel:'chrome'});
try{
  for(const width of [375,1440]){
    const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    p.setDefaultTimeout(7500);
    const errors=[];
    const wholesale=[];
    p.on('request',req=>{if(/\.(?:faire|ankorstore)\.com$/.test(new URL(req.url()).hostname)) wholesale.push(req.url());});
    p.on('pageerror',e=>errors.push(String(e)));
    let requests=0;
    await p.route('**/butik',route=>{requests++;return route.abort()});
    await p.goto(server.resolvedUrls.local[0]+'?forhandsvisa=1',{waitUntil:'domcontentloaded'});
    await p.locator('.shop-catalog').waitFor();
    await p.getByRole('button',{name:'Lista',exact:true}).click();
    await p.locator('.shop-results.as-list .shop-info p').first().waitFor();
    await p.getByRole('button',{name:'Rutnät',exact:true}).click();
    if(width===375){
      // The phone filter panel takes focus, closes on Escape and hands focus back.
      const toggle=p.getByRole('button',{name:'Filter',exact:true});
      await toggle.click();
      assert.ok(await p.getByRole('dialog',{name:'Filtrera sortiment'}).getByRole('button',{name:'Stäng filter'}).evaluate(el=>el.matches(':focus')));
      await p.keyboard.press('Escape');
      await p.getByRole('dialog',{name:'Filtrera sortiment'}).waitFor({state:'detached'});
      assert.ok(await toggle.evaluate(el=>el.matches(':focus')));
      await toggle.click();
    }
    await p.getByLabel("Maxpris i kr",{exact:true}).fill('0');
    assert.equal(await p.locator('.shop-item').count(),0);
    if(width===375)await p.getByRole('button',{name:'Visa 0 varor',exact:true}).click();
    await p.getByRole('button',{name:'Visa hela sortimentet',exact:true}).click();
    await p.getByLabel("Sök i butiken").fill(theme.products[0].sku);
    assert.ok((await p.locator('.shop-item h3').first().innerText()).includes(theme.products[0].name));
    await p.getByLabel("Sök i butiken").fill('');
    assert.equal(await p.locator('.shop-item').count(),24);
    await p.locator('.shop-more').click();
    assert.equal(await p.locator('.shop-item').count(),theme.products.length);
    await p.locator('.store img').evaluateAll(async imgs=>{for(const img of imgs)img.loading="eager";await Promise.all(imgs.map(img=>img.decode()));await document.fonts.ready;});
    await p.screenshot({path:width+'-start.png',fullPage:true});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await p.locator('.shop-item').count(),theme.products.length);
    assert.equal(theme.products.length,39);
    assert.equal(new Set(theme.products.map(p=>p.sku)).size,39);
    assert.equal(theme.products.reduce((n,x)=>n+x.related.length,0),76);
    assert.ok(theme.products.every(p=>/^HG[0-9]{2}$/.test(p.sku)&&p.price_ore>0&&p.related.every(k=>theme.products.some(r=>r.sku===k))));
    assert.ok(!/https?:|supplier|production|draftRef|wholesale|ankorstore|faire\.com|internal_source|review_ref|cost|inventory/i.test(JSON.stringify(theme.products)));
    const publicNames=await p.locator(".shop-catalog article h3 a").allTextContents();
    assert.deepEqual(publicNames,theme.products.map(x=>x.name));
    assert.ok(!/Exempelprodukter|Äggkartong, 10-pack|Äggstämpel/.test(await p.locator(".store").innerText()));
    const pictures=await p.locator('.shop-catalog article .shop-photo img').evaluateAll(imgs=>imgs.map(i=>({path:i.getAttribute('src'),alt:i.alt,width:i.naturalWidth,height:i.naturalHeight})));
    assert.deepEqual(pictures.map(x=>x.path),theme.products.map(p=>photos[p.sku]));
    assert.deepEqual(pictures.map(x=>x.alt),theme.products.map(p=>p.name));
    assert.ok(pictures.every(x=>x.width>=175&&x.height>=175));
    console.log('Verified',pictures.length,'local product photos',width);
    const imageOK=await p.locator('.shop-cover img').evaluate(i=>i.naturalWidth>0);
    const geometry=await p.locator('.store').evaluate(el=>[...el.querySelectorAll('.shop-bar,.shop-cover,.shop-cover button,.shop-item,.shop-quick>button')].map(e=>[e.className,e.clientWidth,e.scrollWidth,e.clientHeight,getComputedStyle(e).opacity]));
    console.log(JSON.stringify({geometry,imageOK}));
    assert.ok(geometry.every(([,w,sw,h])=>w>0&&sw<=w+2&&h>0));
    assert.ok(imageOK,'Cover photo');
    // A category tile narrows the list to that category.
    const category=theme.products[0].category;
    await p.locator('.shop-tile-name').getByText(category,{exact:true}).click();
    assert.equal(await p.locator('#shop-catalog-title').evaluate(h=>h.firstChild.textContent),category);
    assert.equal(await p.locator('.shop-item').count(),Math.min(24,theme.products.filter(x=>x.category===category).length));
    await p.getByRole('button',{name:'Rensa allt',exact:true}).click();
    assert.equal(await p.locator('.shop-item').count(),24);
    const productLink=p.locator('.shop-catalog article h3 a').first();
    const href=await productLink.getAttribute('href');
    assert.equal(href,'/butik/vara/'+theme.products[0].sku+'?forhandsvisa=1');
    // Product pages are real pages with their own address.
    await productLink.click();
    await p.locator('.shop-product').waitFor();
    assert.ok(p.url().endsWith(href));
    await p.reload();
    await p.locator('.shop-product').waitFor();
    assert.equal(await p.locator('.shop-product h1').textContent(),theme.products[0].name);
    assert.equal(await p.locator('.shop-stage .large').getAttribute('src'),photos[theme.products[0].sku]);
    assert.equal(await p.locator('.shop-more-in .shop-pick').count(),Math.min(4,theme.products.filter(x=>x.category===category).length-1));
    assert.equal(await p.locator('script[type="application/ld+json"]').count(),0);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===375){
      // The phone buy bar appears once the main buy button has scrolled away.
      await p.locator('.shop-about').scrollIntoViewIfNeeded();
      await p.locator('.shop-dock.shown').waitFor();
    }
    await p.screenshot({path:width+'-product.png'});
    await p.getByRole('button',{name:'Tillbaka',exact:true}).click();
    await p.locator('.shop-catalog').waitFor();
    assert.ok(!p.url().includes('/vara/'));
    if(width===375){
      await p.getByLabel("Sök i butiken").click();
      assert.ok(await p.getByLabel("Sök i butiken").evaluate(el=>el.matches(":focus")));
    }
    await productLink.click();
    await p.getByRole("button",{name:"Öka",exact:true}).click();
    const pair=p.getByText("Lägg till båda",{exact:false}).first();
    const combined=(theme.products[0].price_ore*2+theme.products.find(p=>p.sku===theme.products[0].related[0]).price_ore)/100;
    assert.ok((await pair.innerText()).includes(String(combined)));
    await pair.click();
    await p.getByText("Varukorg (3)",{exact:true}).waitFor();
    assert.ok((await p.locator('.summary').innerText()).includes(String(combined+(combined>=499?0:59))));
    await p.getByRole("button",{name:"Ta bort"}).first().click();
    await p.getByRole("button",{name:"Ta bort"}).first().click();
    await p.getByText('Varukorgen är tom').waitFor();
    await p.keyboard.press('Escape');
    const q=p.locator('input[aria-label="Sök i butiken"]');
    await q.fill('osannolik-varunamn');
    assert.equal(await p.locator('.shop-item').count(),0);
    await q.fill('');
    await p.locator('.shop-catalog article .shop-quick>button').nth(theme.channel==='odling'?2:0).click();
    await p.getByText('Passar ihop med ditt val').waitFor();
    await p.locator('.pair .outline').first().click();
    await p.getByText('Varukorg (2)',{exact:true}).waitFor();
    await p.screenshot({path:width+'-cart.png'});
    await p.keyboard.press('Escape');
    await p.locator('.shop-catalog article .shop-quick>button').nth(1).click();
    await p.getByText('Varukorg (3)',{exact:true}).waitFor();
    await p.getByText('Prova kassan',{exact:false}).click();
    await p.getByText('Simulera köp').click();
    await p.getByText('Testet är klart').waitFor();
    await p.getByText('Tillbaka till butiken').click();
    await p.getByRole("button",{name:"Kontakta oss",exact:true}).click();
    const compose=p.getByRole("button",{name:"Öppna i mitt e-postprogram"});
    assert.ok(await compose.isDisabled());
    await p.getByLabel("Ditt meddelande").fill("Fråga om färger");
    assert.ok(await compose.isEnabled());
    await p.keyboard.press("Escape");
    await p.getByRole("button",{name:"Kontakta oss",exact:true}).click();
    assert.equal(await p.getByLabel("Ditt meddelande").inputValue(),"");
    await p.keyboard.press("Escape");
    await p.getByRole('button',{name:'Ångra köp',exact:true}).click();
    await p.getByLabel('Namn',{exact:true}).fill('Testkund');
    await p.getByLabel('Ordernummer').fill('1234');
    await p.getByLabel('E-post från beställningen').fill('demo@example.org');
    await p.getByText('Granska uppgifterna').click();
    await p.getByText('Bekräfta att jag ångrar köpet').click();
    await p.getByText('Spara mottagningsbevis').waitFor();
    assert.equal(requests,0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(wholesale,[]);
    // The normal shop must call only its own channel and must not reuse sample cart lines.
    await p.unroute('**/butik');
    const actions=[];
    await p.route('**/butik',async route=>{
      const payload=route.request().postDataJSON();
      actions.push(payload);
      await route.fulfill({json:payload.action==='catalog'?{opened:true,products:theme.products.map(p=>({...p,stock:5,mode:"stock",lead:"",images:[originals[p.sku]],group:"",prompt:""})),test:true,settings:{version:"test-terms-v1",shipping:3900,free:99900}}:{error:'Kontrollerat stopp i testkassan'}});
    });
    await p.goto(server.resolvedUrls.local[0]);
    await p.locator('.shop-catalog').waitFor();
    await p.getByRole('button',{name:'Varukorg, 0 varor'}).waitFor();
    assert.equal(await p.locator('.shop-item').count(),24);
    await p.locator('.shop-more').click();
    assert.equal(await p.locator('.shop-item').count(),theme.products.length);
    assert.deepEqual(await p.locator(".shop-catalog article .shop-photo img").evaluateAll(nodes=>nodes.map(i=>i.getAttribute("src"))),theme.products.map(p=>photos[p.sku]));
    const idx=theme.channel==='odling'?2:0;
    await p.locator('.shop-catalog article .shop-quick>button').nth(idx).click();
    assert.ok(await p.getByText('Till kassan',{exact:false}).isDisabled());
    await p.getByText('Så hanterar vi dina uppgifter').click();
    await p.getByText('Integritet i butiken',{exact:true}).waitFor();
    await p.keyboard.press('Escape');
    await p.getByLabel('Jag har läst och godkänner köpvillkoren').check();
    await p.getByText('Till kassan',{exact:false}).click();
    await p.getByRole('alert').waitFor();
    assert.deepEqual(actions.map(a=>a.action),['catalog','checkout']);
    assert.ok(actions.every(a=>a.channel===theme.channel));
    assert.equal(actions[1].total,theme.products[idx].price_ore+3900);
    assert.equal(actions[1].accepted,true);
    assert.equal(actions[1].lines.length,1);
    assert.equal(actions[1].lines[0].sku,theme.products[idx].sku);
    await p.close();
    console.log(theme.name,width,'OK');
  }
  // A downloadable review copy for owners without access to the hosting provider.
  const {build:bundle}=await import('esbuild');
  const coverPath='/blog-images/hens-garden.jpg';
  const coverData='data:image/jpeg;base64,'+(await readFile('public'+coverPath)).toString('base64');
  const faces=new Map();
  for(const [,subset,body] of (await readFile('public/fonts/site-fonts.css','utf8')).matchAll(/\/\* ([\w-]+) \*\/\s*@font-face \{([^}]*)\}/g)){
    const family=body.match(/font-family: '([^']+)'/)[1];
    if(subset!=='latin'||!['Young Serif','Inter'].includes(family))continue;
    const file=body.match(/url\((\/fonts\/[\w.-]+\.woff2)\)/)[1],weight=Number(body.match(/font-weight: (\d+)/)[1]);
    const face=faces.get(file)||{family,min:weight,max:weight};
    faces.set(file,{family,min:Math.min(face.min,weight),max:Math.max(face.max,weight)});
  }
  assert.deepEqual([...faces.values()].map(f=>f.family).sort(),['Inter','Young Serif']);
  let fontFaces='';
  for(const [file,{family,min,max}] of faces)fontFaces+="@font-face{font-family:'"+family+"';font-weight:"+min+" "+max+";font-display:swap;src:url(data:font/woff2;base64,"+(await readFile('public'+file)).toString('base64')+") format('woff2')}";
  const compiled=await bundle({entryPoints:['check.tsx'],bundle:true,format:'iife',jsx:'automatic',platform:'browser',write:false,outdir:'out',minify:true,define:{'process.env.NODE_ENV':'"production"','import.meta.env.DEV':'true'},plugins:[{
    name:"shop-style",setup(build){
      build.onLoad({filter:/photoFiles\.json$/},async ()=>{
        const embedded={};
        for(const [sku,path] of Object.entries(photos))embedded[sku]="data:image/webp;base64,"+(await readFile("public"+path)).toString("base64");
        return {loader:"json",contents:JSON.stringify(embedded)};
      });
      build.onLoad({filter:/\.css$/},async args=>args.suffix==='?raw'?{loader:'text',contents:await readFile(args.path,'utf8')}:undefined);
      build.onLoad({filter:/Store\.tsx$/},async args=>{
        const source=await readFile(args.path,'utf8');
        assert.ok(source.includes(JSON.stringify(coverPath)),'Cover photo path');
        return {loader:'tsx',contents:source.replace(JSON.stringify(coverPath),JSON.stringify(coverData))};
      });
    }
  }]});
  const js=compiled.outputFiles.find(x=>x.path.endsWith('.js')).text;
  const filename='butik-'+theme.channel+'.html';
  await writeFile(filename,'<!doctype html><html lang="sv"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"><style>body{margin:0}'+fontFaces+'</style><div id="root"></div><script>'+js.replaceAll('</script','<\\/script')+'</script></html>');
  const standalone=await browser.newPage();
  standalone.on('pageerror',err=>console.error('Review error',err.message));
  standalone.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,200));});
  await standalone.goto('file://'+process.cwd()+'/'+filename);
  await standalone.locator('.shop-catalog').waitFor({timeout:5000});
  await standalone.getByText(/Förhandsvisning/).first().waitFor({timeout:5000});
  assert.ok(await standalone.locator('.shop-cover img').evaluate(async i=>{await i.decode();return i.naturalWidth>0;}),'Review copy cover photo');
  assert.ok(await standalone.evaluate(async()=>{await document.fonts.load("16px 'Young Serif'");return document.fonts.check("16px 'Young Serif'");}),'Review copy fonts');
  await standalone.locator('.shop-more').click();
  assert.equal(await standalone.locator('.shop-catalog article .shop-photo img[src^="data:image/webp"]').count(),39);
  await standalone.close();
}finally{await browser.close();await server.close();}
