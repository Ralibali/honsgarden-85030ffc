import {createServer} from 'vite';
import {chromium} from 'playwright';
import {writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
assert.ok(process.cwd().endsWith('/tmp/butik'),'Only run inside the isolated CI staging directory');
const theme=JSON.parse(await readFile('./src/butik/theme.json','utf8'));
await writeFile('index.html','<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style><div id="root"></div><script type="module" src="/check.tsx"></script>');
await writeFile('check.tsx','import {createRoot} from "react-dom/client"; import Store from "./src/butik/Store"; createRoot(document.querySelector("#root")!).render(<Store/>);');
const server=await createServer({esbuild:{jsx:'automatic'},server:{host:'127.0.0.1'}});
await server.listen();
const browser=await chromium.launch({channel:'chrome'});
try{
  for(const width of [375,1440]){
    const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    p.setDefaultTimeout(7500);
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    let requests=0;
    await p.route('**/butik',route=>{requests++;return route.abort()});
    await p.goto(server.resolvedUrls.local[0]+'?forhandsvisa=1',{waitUntil:'domcontentloaded'});
    await p.locator('.shelf').waitFor();
    await p.locator('.store img').evaluateAll(async imgs=>{for(const img of imgs)img.loading="eager";await Promise.all(imgs.map(img=>img.decode()));await document.fonts.ready;});
    await p.screenshot({path:width+'-start.png',fullPage:true});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await p.locator('.product-card').count(),theme.products.length);
    const imageOK=await p.locator('.hero img').evaluate(i=>i.naturalWidth>0);
    const geometry=await p.locator('.store').evaluate(el=>[...el.querySelectorAll('.top,.hero,.hero button,.product-card,.copy>button')].map(e=>[e.className,e.clientWidth,e.scrollWidth,e.clientHeight,getComputedStyle(e).opacity]));
    console.log(JSON.stringify({geometry,imageOK}));
    assert.ok(geometry.every(([,w,sw,h])=>w>0&&sw<=w+2&&h>0));
    assert.ok(imageOK,'Juice hero asset');
    const q=p.locator('input[aria-label="Sök i butiken"]');
    await q.fill('osannolik-varunamn');
    assert.equal(await p.locator('.product-card').count(),0);
    await q.fill('');
    await p.locator('article .copy>button').nth(theme.channel==='odling'?2:0).click();
    await p.getByText('Passar ihop med ditt val').waitFor();
    await p.locator('.pair .outline').first().click();
    await p.getByText('Varukorg (2)',{exact:true}).waitFor();
    await p.screenshot({path:width+'-cart.png'});
    await p.keyboard.press('Escape');
    await p.getByRole('button',{name:'Anpassa',exact:true}).first().click();
    await p.locator('dialog textarea').fill('Saga');
    await p.locator('dialog .buy .primary').click();
    await p.getByText('Varukorg (3)',{exact:true}).waitFor();
    await p.getByText('Prova kassan',{exact:false}).click();
    await p.getByText('Simulera köp').click();
    await p.getByText('Testet är klart').waitFor();
    await p.getByText('Tillbaka till butiken').click();
    await p.getByRole('button',{name:'Ångra köp',exact:true}).click();
    await p.getByLabel('Namn',{exact:true}).fill('Testkund');
    await p.getByLabel('Ordernummer').fill('1234');
    await p.getByLabel('E-post från beställningen').fill('demo@example.org');
    await p.getByText('Granska uppgifterna').click();
    await p.getByText('Bekräfta att jag ångrar köpet').click();
    await p.getByText('Spara mottagningsbevis').waitFor();
    assert.equal(requests,0);
    assert.deepEqual(errors,[]);
    // The normal shop must call only its own channel and must not reuse sample cart lines.
    await p.unroute('**/butik');
    const actions=[];
    await p.route('**/butik',async route=>{
      const payload=route.request().postDataJSON();
      actions.push(payload);
      await route.fulfill({json:payload.action==='catalog'?{opened:true,products:theme.products,test:true,settings:{shipping:3900,free:99900}}:{error:'Kontrollerat stopp i testkassan'}});
    });
    await p.goto(server.resolvedUrls.local[0]);
    await p.locator('.shelf').waitFor();
    await p.getByRole('button',{name:'Varukorg, 0 varor'}).waitFor();
    const idx=theme.channel==='odling'?2:0;
    await p.locator('article .copy>button').nth(idx).click();
    assert.ok(await p.getByText('Till kassan',{exact:false}).isDisabled());
    await p.getByText('Så hanterar vi dina uppgifter').click();
    await p.getByText('Integritet i butiken',{exact:true}).waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('checkbox').check();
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
  const compiled=await bundle({entryPoints:['check.tsx'],bundle:true,format:'iife',jsx:'automatic',platform:'browser',write:false,outdir:'out',minify:true,define:{'process.env.NODE_ENV':'"production"'},plugins:[{
    name:"shop-style",setup(build){
      build.onLoad({filter:/\.css$/},async args=>args.suffix==='?raw'?{loader:'text',contents:await readFile(args.path,'utf8')}:undefined);
    }
  }]});
  const js=compiled.outputFiles.find(x=>x.path.endsWith('.js')).text;
  const filename='butik-'+theme.channel+'.html';
  await writeFile(filename,'<!doctype html><html lang="sv"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"><style>body{margin:0}</style><div id="root"></div><script>'+js.replaceAll('</script','<\\/script')+'</script></html>');
  const standalone=await browser.newPage();
  standalone.on('pageerror',err=>console.error('Review error',err.message));
  standalone.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,200));});
  await standalone.goto('file://'+process.cwd()+'/'+filename);
  await standalone.locator('.shelf').waitFor({timeout:5000});
  await standalone.getByText(/Förhandsvisning/).first().waitFor({timeout:5000});
  await standalone.close();
}finally{await browser.close();await server.close();}
