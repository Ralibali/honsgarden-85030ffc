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
const browser=await chromium.launch();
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
    await p.locator('.hero img').evaluate(img=>img.decode().catch(()=>{}));
    await p.screenshot({path:width+'-start.png',fullPage:true});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await p.locator('.product-card').count(),theme.products.length);
    assert.ok(await p.locator('.hero img').evaluate(i=>i.naturalWidth>0),'Juice hero asset');
    const q=p.getByRole('searchbox');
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
    assert.equal(requests,0);
    assert.deepEqual(errors,[]);
    await p.close();
    console.log(theme.name,width,'OK');
  }
}finally{await browser.close();await server.close();}
