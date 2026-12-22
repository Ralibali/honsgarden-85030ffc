// Isolated browser contract checks. No external API, mail or payment is contacted.
import {createServer} from "vite";
import {chromium} from "playwright";
import {readFile,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
assert.ok(process.cwd().endsWith("/tmp/butik"),"Use the isolated CI staging directory");
const theme=JSON.parse(await readFile("src/butik/theme.json","utf8"));
const app=await readFile("src/App.tsx","utf8");
for(const path of ["/butik","/butik/angra","/butik/integritet","/butik/villkor"])
  assert.ok(app.includes('path="'+path+'" element={<ShopEntry />}'),'Public route '+path);
await writeFile("index.html",'<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style><div id="root"></div><script type="module" src="/check.tsx"></script>');
await writeFile("check.tsx",'import {createRoot} from "react-dom/client"; import Store from "./src/butik/Store";createRoot(document.querySelector("#root")!).render(<Store/>);');
const server=await createServer({esbuild:{jsx:"automatic"},server:{host:"127.0.0.1"}});await server.listen();
const local=server.resolvedUrls.local[0],localOrigin=new URL(local).origin;
const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{channel:"chrome"});
try{
  for(const width of [375,1440]){
    const page=await browser.newPage({viewport:{width,height:900}}),errors=[],actions=[];
    page.setDefaultTimeout(7500);page.on("pageerror",e=>errors.push(String(e)));
    let opened=true,version="v1",rejectWithdrawal=true,sent=false,checkoutAttempts=0;
    const receiptTime=Date.UTC(2026,11,14,12,30,0);
    const invalidProofs=[{ok:true,at:0,sent:false},{ok:true,at:receiptTime,sent:"false"},{ok:false,at:receiptTime,sent:false}];
    await page.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===localOrigin)return route.continue();
      if(url.hostname==="cyymcdqkpvcvwjoqxbco.functions.supabase.co"&&url.pathname==="/butik"){
        const body=req.postDataJSON();actions.push(body);assert.equal(body.channel,theme.channel);
        if(body.action==="catalog")return route.fulfill({json:opened?{opened:true,test:true,products:theme.products.map(p=>({...p,stock:50,mode:"stock",lead:"",images:["https://example.org/"+p.sku+".png"],group:"",prompt:""})),settings:{version,shipping:3900,free:99900,
          seller:"Testbolag",reg:"TEST",email:"test@example.org",phone:"+46700000000",returns:"Testadress",delivery:"Testfrakt",terms:"Testvillkor "+version,notice:"Testinformation om personuppgifter"}}:{opened:false}});
        if(body.action==="checkout"){
          assert.equal(body.accepted,true);assert.equal(body.termsVersion,version);
          if(++checkoutAttempts===2)return route.abort();
          version="v2";return route.fulfill({status:409,json:{error:"Villkoren ändrades. Läs dem igen."}});
        }
        if(body.action==="withdraw"){
          assert.equal(body.confirmed,true);assert.ok(body.name&&body.email&&body.number&&body.message);
          if(rejectWithdrawal){rejectWithdrawal=false;return route.fulfill({status:409,json:{error:"Kontrollera orderuppgifterna."}});}
          if(invalidProofs.length)return route.fulfill({json:invalidProofs.shift()});
          return route.fulfill({json:{ok:true,at:receiptTime,sent}});
        }
        if(body.action==="receipt")return route.fulfill({json:{paid:true,number:321,total:25800,tracking:"",status:"paid",requested:false,items:[{name:"Testvara",quantity:1}]}});
        throw Error("Unexpected API action "+body.action);
      }
      // Product images are synthetic here; the existing preview job checks visual assets.
      if(req.resourceType()==="image")return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#ddd"/></svg>'});
      return route.abort();
    });
    await page.goto(local+"butik");await page.locator(".shop-catalog").waitFor();
    const idx=theme.channel==="odling"?2:0;
    await page.locator("article .shop-quick>button").nth(idx).click();
    const checkout=page.getByRole("button",{name:/Till kassan/}),accept=page.getByLabel("Jag har läst och godkänner köpvillkoren");
    assert.ok(await checkout.isDisabled());assert.equal(actions.filter(a=>a.action==="checkout").length,0);
    await accept.check();assert.ok(await checkout.isEnabled());
    await page.locator("dialog .line .buy").first().getByRole("button",{name:"Öka",exact:true}).click();
    assert.ok(!await accept.isChecked()&&await checkout.isDisabled(),"Changing a basket resets acceptance");
    await accept.check();await checkout.click();
    await page.getByRole("alert").filter({hasText:"Villkoren ändrades"}).waitFor();
    await checkout.waitFor();assert.ok(!await accept.isChecked());assert.ok(await checkout.isDisabled());
    const first=actions.find(a=>a.action==="checkout");assert.equal(first.termsVersion,"v1");
    await accept.check();await checkout.click();await checkout.waitFor();
    const checkouts=actions.filter(a=>a.action==="checkout");assert.equal(checkouts[1].termsVersion,"v2");assert.notEqual(checkouts[0].id,checkouts[1].id);
    const catalogs=actions.filter(a=>a.action==="catalog").length;
    await accept.check();await checkout.click();await checkout.waitFor();
    const recovered=actions.filter(a=>a.action==="checkout");assert.equal(recovered[2].id,recovered[1].id,"Transport retry preserves reservation id");
    assert.equal(actions.filter(a=>a.action==="catalog").length,catalogs+1);
    version="";await page.goto(local+"butik");await page.locator(".shop-catalog").waitFor();
    await page.getByRole("button",{name:/^Varukorg, /}).click();await accept.check();
    assert.ok(await checkout.isDisabled(),"Missing server terms version blocks checkout");
    assert.equal(actions.filter(a=>a.action==="checkout").length,3);version="v2";
    opened=false;
    await page.goto(local+"butik");await page.getByRole("heading",{name:"Butiken är stängd"}).waitFor();
    await page.getByRole("button",{name:"Ångra köp",exact:true}).click();
    await page.getByRole("dialog",{name:"Ångra köp"}).waitFor();
    await page.goto(local+"butik/angra");
    const form=page.locator("form.withdraw");await form.waitFor();
    await form.getByLabel("Namn",{exact:true}).fill("Testkund");
    await form.getByLabel("Ordernummer",{exact:true}).fill("109");
    await form.getByLabel("E-post från beställningen").fill("test@example.org");
    await form.getByLabel("Varor som du ångrar").fill("En testvara");
    await form.getByRole("button",{name:"Granska uppgifterna"}).click();
    assert.equal(actions.filter(a=>a.action==="withdraw").length,0,"Review must not send");
    await page.getByRole("button",{name:"Ändra uppgifter"}).click();
    assert.equal(await form.getByLabel("Varor som du ångrar").inputValue(),"En testvara");
    await form.getByRole("button",{name:"Granska uppgifterna"}).click();
    const send=page.getByRole("button",{name:"Bekräfta att jag ångrar köpet"});await send.click();
    await page.getByRole("alert").filter({hasText:"Vi kunde inte bekräfta"}).waitFor();
    assert.equal(await page.getByRole("button",{name:"Spara mottagningsbevis"}).count(),0,"No false proof after rejection");
    for(let invalid=0;invalid<3;invalid++){
      await send.click();await page.getByRole("alert").filter({hasText:"Vi kunde inte bekräfta"}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Spara mottagningsbevis"}).count(),0,"No proof from malformed server acknowledgement");
    }
    await send.click();const proof=page.getByRole("status").filter({hasText:"Mottagningsbevis för ånger"});await proof.waitFor();
    assert.match(await proof.innerText(),/E-postutskicket är inte bekräftat/);assert.match(await proof.innerText(),/13:30/);
    const withdrawal=actions.filter(a=>a.action==="withdraw");for(const attempt of withdrawal)assert.deepEqual(attempt,withdrawal[0]);
    assert.deepEqual(withdrawal[1],{number:"109",name:"Testkund",email:"test@example.org",message:"En testvara",confirmed:true,action:"withdraw",channel:theme.channel});
    const downloading=page.waitForEvent("download");await page.getByRole("button",{name:"Spara mottagningsbevis"}).click();
    const download=await downloading,text=await readFile(await download.path(),"utf8");
    assert.equal(download.suggestedFilename(),"Angerbevis-109.txt");assert.ok(text.includes(theme.name)&&text.includes("Order #109")&&text.includes("En testvara"));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:width+"-withdrawal-contract.png"});
    await page.goto(local+"butik#order=38d2e8ef-56f2-4c87-89d5-bd2f24863c07");
    await page.getByRole("dialog",{name:"Din order"}).getByRole("button",{name:"Ångra köp"}).click();
    assert.equal(await form.getByLabel("Ordernummer").inputValue(),"321");
    sent=true;await form.getByLabel("Namn",{exact:true}).fill("Testkund");await form.getByLabel("E-post från beställningen").fill("test@example.org");
    await form.getByRole("button",{name:"Granska uppgifterna"}).click();await send.click();
    await page.getByRole("status").filter({hasText:"Beviset skickades även till din e-post"}).waitFor();
    const count=actions.length;await page.goto(local+"butik/angra?forhandsvisa=1");
    await form.getByLabel("Namn",{exact:true}).fill("Testkund");await form.getByLabel("Ordernummer").fill("109");await form.getByLabel("E-post från beställningen").fill("test@example.org");
    await form.getByRole("button",{name:"Granska uppgifterna"}).click();await send.click();
    await page.getByRole("status").filter({hasText:"Test av ångerfunktionen. Inget skickades."}).waitFor();assert.equal(actions.length,count);
    assert.deepEqual(errors,[]);await page.close();console.log(theme.channel,width,"versioned terms and public withdrawal contract OK");
  }
  // Production builds must never accept the preview query as a catalog source.
  // This is a real Vite production bundle, not the development fixture server.
  const {build,preview:serveProduction}=await import("vite");
  // createServer set NODE_ENV=development earlier; match the production CLI.
  process.env.NODE_ENV="production";
  // A fresh test code in this isolated directory exercises exactly the
  // production decrypt path without including the real code anywhere in CI.
  const {randomBytes,pbkdf2Sync,createCipheriv}=await import("node:crypto");
  const code=randomBytes(12).toString("hex");
  const path="src/butik/preview.json";
  const original=await readFile(path,"utf8");
  const envelope=JSON.parse(original);
  const {products,...branding}=theme;
  assert.deepEqual(envelope.theme,branding);
  assert.equal(Buffer.from(envelope.sealed,"base64").length,Buffer.byteLength(JSON.stringify(products))+16);
  const salt=randomBytes(16),iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",pbkdf2Sync(code,salt,envelope.iterations,32,"sha256"),iv);
  cipher.setAAD(Buffer.from(theme.channel));
  const sealed=Buffer.concat([cipher.update(JSON.stringify(products)),cipher.final(),cipher.getAuthTag()]);
  try{
    await writeFile(path,JSON.stringify({...envelope,salt:salt.toString("base64"),iv:iv.toString("base64"),sealed:sealed.toString("base64")}));
    const output=await build({configFile:false,esbuild:{jsx:"automatic"},build:{outDir:"production-contract",emptyOutDir:true}});
    for(const chunk of output.output){
      if(chunk.type==="chunk")assert.ok(!chunk.code.includes(products[0].description),"cleartext demo data in production JS");
    }
  }finally{
    await writeFile(path,original);
  }
  const production=await serveProduction({configFile:false,build:{outDir:"production-contract"},preview:{host:"127.0.0.1",port:0}});
  const productionLocal=production.resolvedUrls.local[0],productionOrigin=new URL(productionLocal).origin;
  const productionPage=await browser.newPage({viewport:{width:375,height:900}}),productionActions=[];
  productionPage.setDefaultTimeout(7500);
  try{
    await productionPage.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===productionOrigin)return route.continue();
      if(url.hostname==="cyymcdqkpvcvwjoqxbco.functions.supabase.co"&&url.pathname==="/butik"){
        const body=req.postDataJSON();productionActions.push(body);assert.equal(body.channel,theme.channel);
        if(body.action==="catalog")return route.fulfill({json:{opened:false}});
        if(body.action==="withdraw")return route.fulfill({json:{ok:true,at:Date.UTC(2026,11,14,12,30,0),sent:false}});
        throw Error("Unexpected production API action "+body.action);
      }
      return route.abort();
    });
    await productionPage.goto(productionLocal+"butik?forhandsvisa=1");
    await productionPage.getByRole("heading",{name:"Butiken är stängd"}).waitFor();
    assert.deepEqual(productionActions.map(action=>action.action),["catalog"]);
    assert.equal(await productionPage.locator(".shop-item").count(),0);
    assert.equal(await productionPage.getByText("Förhandsvisning",{exact:false}).count(),0);
    const input=productionPage.getByLabel("Butikskod",{exact:true});
    await input.fill("wrong");
    await productionPage.getByRole("button",{name:"Visa butiken"}).click();
    await productionPage.getByText("Fel butikskod. Försök igen.").waitFor();
    assert.equal(await productionPage.locator(".shop-item").count(),0);
    await input.fill(code);
    await input.press("Enter");
    await productionPage.locator("article .shop-quick>button").nth(theme.channel==="odling"?2:0).click();
    await productionPage.getByText("Prova kassan",{exact:false}).click();
    await productionPage.getByText("Simulera köp").click();
    await productionPage.getByText("Testet är klart").waitFor();
    assert.deepEqual(productionActions.map(a=>a.action),["catalog"]);
    assert.ok(!productionPage.url().includes(code));
    assert.ok(!await productionPage.evaluate(value=>JSON.stringify([localStorage,sessionStorage]).includes(value),code));
    await productionPage.getByText("Tillbaka till butiken").click();
    await productionPage.getByRole("button",{name:"Lås butiken"}).click();
    await input.waitFor();
    assert.equal(await productionPage.locator(".shop-item").count(),0);
    console.log(theme.channel,"locked catalog, wrong code, unlock, simulated checkout and lock OK");
    await productionPage.goto(productionLocal+"butik/angra?forhandsvisa=1");
    const form=productionPage.locator("form.withdraw");await form.waitFor();
    await form.getByLabel("Namn",{exact:true}).fill("Testkund");
    await form.getByLabel("Ordernummer",{exact:true}).fill("109");
    await form.getByLabel("E-post från beställningen").fill("test@example.org");
    await form.getByLabel("Varor som du ångrar").fill("En redan beställd vara");
    await form.getByRole("button",{name:"Granska uppgifterna"}).click();
    await productionPage.getByRole("button",{name:"Bekräfta att jag ångrar köpet"}).click();
    await productionPage.getByRole("status").filter({hasText:"Mottagningsbevis för ånger"}).waitFor();
    assert.equal(productionActions.filter(action=>action.action==="withdraw").length,1);
    assert.equal(await productionPage.getByText("Test av ångerfunktionen. Inget skickades.",{exact:false}).count(),0);
    assert.equal(await productionPage.locator(".shop-item").count(),0);
    console.log(theme.channel,"production query cannot reveal fixtures or simulate withdrawal");
  }finally{
    await productionPage.close();
    await new Promise((resolve,reject)=>production.httpServer.close(error=>error?reject(error):resolve()));
  }
}finally{await browser.close();await server.close();}
