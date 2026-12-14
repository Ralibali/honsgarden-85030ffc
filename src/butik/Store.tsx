import {useCallback,useEffect,useRef,useState, type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Heart,ShoppingBag,Search,X,ArrowRight,Plus,Minus,Check} from "lucide-react";
import {searchShopProducts,shopSearchSuggestions,type ShopSort} from "../lib/shop/search";
import theme from "./theme.json";
import design from "./juice.css?raw";
import layout from "./store.css?raw";

type Product = typeof theme.products[number];
type Item = {sku:string;quantity:number;text:string;extra:boolean};
type Settings = {shipping:number;free:number;email?:string;delivery?:string;terms?:string;privacy?:string;seller?:string;reg?:string;address?:string;hero?:string;intro?:string;cover?:string};
type Catalog = {opened:boolean;test:boolean;settings:Settings;products:Product[]};
type Receipt = {paid:boolean;number:number;total:number;tracking:string;status:string;requested:boolean;items:{name:string;quantity:number}[]};
const endpoint="https://cyymcdqkpvcvwjoqxbco.functions.supabase.co/butik";
const brand=theme.channel, hen=brand==="hons", garden=brand==="odling";
const key="aurora.shop.1."+brand;
const money=(ore:number)=>new Intl.NumberFormat("sv-SE",{style:"currency",currency:"SEK",minimumFractionDigits:0,maximumFractionDigits:2}).format(ore/100);

async function request<T>(action:string,data:object={}):Promise<T>{
  const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,action,channel:brand}),signal:AbortSignal.timeout(18000)});
  const v=await r.json();if(!r.ok||v.error)throw new Error(v.error||"Försök igen om en stund.");return v;
}
function read<T>(id:string,fallback:T):T{
  try{return JSON.parse(sessionStorage.getItem(id)||"null")??fallback;}catch{return fallback;}
}
function write(id:string,data:unknown){try{sessionStorage.setItem(id,JSON.stringify(data));}catch{/* In-memory cart still works. */}}
function photo(p:Product){return <img loading="lazy" decoding="async" src={p.images[0]} alt={p.name}/>;}
function Dialog({children,label,close,wide=false}:{children:ReactNode;label:string;close:()=>void;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const d=ref.current!;const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";d.showModal();
    return ()=>{d.close();document.body.style.overflow=previous;};
  },[]);
  return <dialog aria-label={label} ref={ref} className={wide?"panel wide":"panel"} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current)close();}}>
    <div className="inside"><div className="paneltop"><strong>{label}</strong><button className="tool" aria-label="Stäng" onClick={close}><X/></button></div>{children}</div>
  </dialog>;
}
export default function Store(){
  const [shadow,setShadow]=useState<ShadowRoot | undefined>(undefined);
  const mount=useCallback((el:HTMLDivElement|null)=>{if(el)setShadow(el.shadowRoot||el.attachShadow({mode:"open"}));},[]);
  useEffect(()=>{
    const old=document.title;document.title="Butik · "+theme.name;
    const link=document.createElement("link");link.rel="stylesheet";link.href=theme.font;document.head.append(link);
    const robots=document.createElement("meta");robots.name="robots";robots.content="noindex,follow";document.head.append(robots);
    return ()=>{link.remove();robots.remove();document.title=old;};
  },[]);
  return <div ref={mount}>{shadow&&createPortal(<><style>{design+layout}</style><Shop/></>,shadow)}</div>;
}
function Shop(){
  const preview=location.protocol==="file:"||new URLSearchParams(location.search).get("forhandsvisa")==="1";
  const [data,setData]=useState<Catalog | undefined>(()=>preview?{opened:true,test:true,products:theme.products,settings:{shipping:5900,free:49900,delivery:"Simulerad leverans inom Sverige"}}:undefined),[error,fail]=useState("");
  const [query,search]=useState(""),[category,filter]=useState("all"),[sort,sortBy]=useState<ShopSort>("featured");
  const [onlySaved,favorites]=useState(false);
  const [saved,save]=useState<string[]>(()=>read<string[]>(key+".saved",[]));
  const orderId=preview?undefined:location.hash.match(/^#order=([a-f0-9-]{36})$/)?.[1];
  const cartKey=key+(preview?".demo":".cart");
  const [cart,setCart]=useState<Item[]>(()=>read<Item[]>(cartKey,[]));
  const [panel,setPanel]=useState(orderId?"order":location.hash==="#korg"?"cart":"");
  const [receipt,setReceipt]=useState<Receipt | undefined>(undefined),[busy,setBusy]=useState(false);
  const [product,pick]=useState<Product | undefined>(undefined),[image,showImage]=useState(0),[custom,personalize]=useState("");
  const [qty,quantity]=useState(1),[extra,up]=useState(false);
  const [resume,backTo]=useState("");
  const shelf=useRef<HTMLElement>(null),input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    let alive=true;
    async function init(){
      const cancelled=location.hash.match(/^#avbruten=([a-f0-9-]{36})$/)?.[1];
      if(cancelled&&cancelled===read(cartKey+".id","")){
        const r=await request<{cancelled:boolean}>("cancel",{id:cancelled});
        if(!alive)return;
        if(!r.cancelled){location.replace(location.pathname+"#order="+cancelled);location.reload();return;}
        write(cartKey+".id","");history.replaceState(null,"",location.pathname);setPanel("cart");
      }
      const c=await request<Catalog>("catalog");
      if(alive)setData(c);
    }
    if(!preview)void init().catch(()=>{if(alive)fail("Kunde inte hämta butiken.");});
    return ()=>{alive=false;};
  },[preview,cartKey]);
  useEffect(()=>{
    if(!orderId||preview)return;
    let alive=true,timer=0,attempt=0;
    async function poll(){
      try{
        const r=await request<Receipt>("receipt",{id:orderId});if(!alive)return;
        setReceipt(r);
        if(r.paid&&read(cartKey+".id","")===orderId){setCart([]);write(cartKey,[]);write(cartKey+".id","");}
        else if(!r.paid&&r.status==="reserved"&&++attempt<12)timer=window.setTimeout(poll,2600);
      }catch{if(alive)fail("Det gick inte att läsa ordern. Ladda om sidan.");}
    }
    void poll();return ()=>{alive=false;clearTimeout(timer);};
  },[orderId,cartKey,preview]);
  const products=data?.products||[];
  const s:Settings=data?.settings||{shipping:0,free:0};
  const go=(focus=false)=>{shelf.current?.scrollIntoView({block:"start"});if(focus)input.current?.focus({preventScroll:true});};
  function reset(){favorites(false);filter("all");search("");sortBy("featured");}
  const filtered=searchShopProducts(onlySaved?products.filter(p=>saved.includes(p.sku)):products,query,category,sort);
  const stock=(p:Product)=>p.stock-cart.reduce((n,l)=>n+(l.sku===p.sku?l.quantity:0),0);
  const subtotal=cart.reduce((a,l)=>a+(products.find(p=>p.sku===l.sku)?.price_ore||0)*l.quantity,0);
  const shipping=s.free>0&&subtotal>=s.free?0:s.shipping;
  const total=subtotal+shipping;
  const stale=cart.some(l=>{const p=products.find(y=>y.sku===l.sku);return !p||stock(p)<0||!!p.prompt!==!!l.text;});
  const count=cart.reduce((n,l)=>n+l.quantity,0);
  const personal=products.find(p=>p.prompt&&p.stock>0&&p.category==="Skyltar")||products.find(p=>p.prompt&&p.stock>0);
  function open(p:Product,addon=false){
    pick(p);up(addon);quantity(1);showImage(0);personalize("");backTo(panel==="cart"?"cart":panel==="product"?resume:"");fail("");setPanel("product");
  }
  function change(items:Item[]){setCart(items);write(cartKey,items);write(cartKey+".id","");fail("");}
  function add(p:Product,q=1,text="",addon=false){
    if(q>stock(p)||q<1||q>50||busy)return;
    if(p.prompt&&!text.trim()){open(p,addon);return;}
    const same=cart.find(l=>l.sku===p.sku&&l.text===text.trim());
    if(same&&same.quantity+q>50){fail("Högst 50 per rad.");return;}
    change(same?cart.map(l=>l===same?{...l,quantity:l.quantity+q}:l):[...cart,{sku:p.sku,text:text.trim(),quantity:q,extra:addon}]);
    setPanel("cart");
  }
  function step(index:number,by:number){change(cart.map((l,i)=>i===index?{...l,quantity:l.quantity+by}:l).filter(l=>l.quantity>0));}
  function like(p:Product){
    const value=saved.includes(p.sku)?saved.filter(k=>k!==p.sku):[...saved,p.sku];
    write(key+".saved",value);save(value);
  }
  const close=()=>{if(!busy){setPanel(panel==="product"||panel==="terms"?resume:"");fail("");}};
  function terms(){backTo(panel);setPanel("terms");}
  function recommendations(list:Product[]){
    const excluded=new Set([...cart.map(l=>l.sku),...list.map(p=>p.sku)]);
    const related=list.flatMap(p=>p.related);
    const matches=products.filter(p=>p.stock>0&&!excluded.has(p.sku)&&related.includes(p.sku));
    if(!matches.length)return null;
    return <aside className="pair"><h3>Passar ihop med ditt val</h3>{matches.slice(0,2).map(p=><div className="line" key={p.sku}>
      <button className="thumb" onClick={()=>open(p,true)}>{photo(p)}</button><button className="read" onClick={()=>open(p,true)}>{p.name}<small>{money(p.price_ore)}</small></button>
      <button className="outline" aria-label={"Lägg till "+p.name} onClick={()=>add(p,1,"",true)}>{p.prompt?"Anpassa":"+ Lägg till"}</button></div>)}</aside>;
  }
  async function checkout(){
    if(!cart.length||stale||busy)return;
    if(preview){setPanel("demo");return;}
    setBusy(true);fail("");
    const id=read(cartKey+".id","")||crypto.randomUUID();write(cartKey+".id",id);
    try{
      const result=await request<{url:string}>("checkout",{id,total,lines:cart});
      if(new URL(result.url).origin!=="https://checkout.stripe.com")throw new Error("Ogiltig betallänk.");
      location.assign(result.url);
    }catch(e){fail(e instanceof Error?e.message:"Kunde inte öppna kassan.");setBusy(false);}
  }
  const banner=preview?"Förhandsvisning · Exempelprodukter och testpriser":data?.test?"Testläge · Använd endast testkort":s.free?"Fri frakt från "+money(s.free):s.delivery;
  const status:Record<string,string>={reserved:"Inväntar betalningsbekräftelse",paid:"Betald",making:"Under tillverkning",packing:"Packas",sent:"Skickad",done:"Slutförd",return:"Retur registrerad",refunded:"Återbetald",expired:"Reservationen har löpt ut",review:"Kontrolleras"};
  if((!orderId||panel!=="order")&&!data?.opened)return <div className="waiting"><a href="/">← {theme.name}</a><h1>{error||(!data?"Hämtar butiken …":"Butiken öppnar snart")}</h1>{error&&<button className="primary" onClick={()=>location.reload()}>Försök igen</button>}</div>;
  const title=s.hero||theme.title;
  return <div className={"store "+brand}>
    {banner&&<div className="notice">{banner}</div>}
    <header className="top">
      <nav><button onClick={()=>{reset();go();}}>Butik</button><button onClick={()=>go(true)}>Sök</button><button onClick={terms}>Leverans & retur</button></nav>
      <a className={brand==="agility"?"nav-wordmark":"wordmark"} href="/">{hen?theme.name:garden?theme.name.toUpperCase():"agility manager"}</a>
      <div className="actions">
        <button className="tool" aria-pressed={onlySaved} aria-label="Favoriter" onClick={()=>{reset();favorites(!onlySaved);go();}}><Heart fill={onlySaved?"currentColor":"none"}/></button>
        <button className="tool" aria-label={"Varukorg, "+count+" varor"} onClick={()=>setPanel("cart")}><ShoppingBag/><span>{count}</span></button>
      </div>
    </header>
    {data?.opened&&<>
    <section className="hero is-loaded">
      {garden?<><div className="hero__media"><img className="hero__img is-loaded" src={s.cover||theme.hero} alt=""/></div>
        <div className="hero__copy"><p className="hero__eyebrow is-loaded">Odlingsbutiken</p><h1 className="hero__title">{title}</h1><p className="hero__body is-loaded">{s.intro||theme.intro}</p>
          <div className="hero__cta-wrap is-loaded"><button className="pill pill--black" onClick={()=>go()}>SE SORTIMENTET</button></div></div></>:
      <><img className="hero-img" src={s.cover||theme.hero} alt=""/>
      {hen?<div className="hero-content"><div className="hero-title-mask"><h1 className="display-heading hero-title">{title}</h1></div>{s.intro&&<p style={{color:"white",margin:8}}>{s.intro}</p>}
        <div className="hero-cta-wrap"><button className="btn btn-hero" onClick={()=>go()}>Till butiken</button></div></div>:
        <><div className="hero-scrim"/><div className="hero-text"><h1>{title}</h1><p>{s.intro||theme.intro}</p><div className="hero-actions"><button className="btn btn-dark" onClick={()=>go()}>VISA ALLT</button>{personal&&<button className="btn btn-outline-white" onClick={()=>open(personal)}>PERSONALISERA</button>}</div></div></>}
      </>}
    </section>
    <section className="shelf" ref={shelf} aria-label="Sortiment">
      <h2 className={hen?"display-heading":""}>{onlySaved?"Dina favoriter":"I butiken"}</h2>
      <div className="filters">
        <label><Search size={18}/><input ref={input} type="search" aria-label="Sök i butiken" placeholder="Sök i butiken" list="suggest" value={query} onChange={e=>search(e.target.value)}/></label>
        <datalist id="suggest">{shopSearchSuggestions(products,category).map(n=><option key={n} value={n}/>)}</datalist>
        <select aria-label="Kategori" value={category} onChange={e=>filter(e.target.value)}><option value="all">Alla kategorier</option>{[...new Set(products.map(p=>p.category))].map(c=><option key={c}>{c}</option>)}</select>
        <select aria-label="Sortera" value={sort} onChange={e=>sortBy(e.target.value as ShopSort)}><option value="featured">Utvalt</option><option value="price_asc">Lägst pris</option><option value="price_desc">Högst pris</option></select>
      </div>
      {!filtered.length&&<p role="status">Inga varor att visa. <button className="under" onClick={reset}>Visa hela sortimentet</button></p>}
      <div className={(hen?"product-grid-4":garden?"product-grid":"bestsellers-grid")+" shelf-grid"}>
      {filtered.map((p,i)=><article key={p.sku} className={"product-card is-visible "+(hen?["bg-lilac","bg-peach","bg-ivory","bg-sage"][i%4]:"")}>
        <button className={(hen?"card-photo-wrap":garden?"product-card__media":"product-photo-wrap")+" view"} onClick={()=>open(p)}>{photo(p)}</button>
        <button className="like tool" aria-label={"Spara "+p.name} aria-pressed={saved.includes(p.sku)} onClick={()=>like(p)}><Heart size={18} fill={saved.includes(p.sku)?"currentColor":"none"}/></button>
        <div className={(hen?"card-body":garden?"product-card__info":"product-info")+" copy"}>
          <small>{p.variant||p.category}</small>
          <h3 className={hen?"card-title":garden?"product-card__name":"product-name"}><button onClick={()=>open(p)}>{p.name}</button></h3>
          <span>{money(p.price_ore)}</span>
          <button className={hen?"btn-card":garden?"pill pill--black":"product-add-btn"} disabled={stock(p)<=0} onClick={()=>p.prompt||p.group?open(p):add(p)}>{!p.stock?"Slutsåld":stock(p)<=0?"Alla i korgen":p.prompt?"Anpassa":p.group?"Välj variant":"Lägg i varukorg"}</button>
        </div>
      </article>)}</div>
    </section>
    {personal&&<section className="feature"><img loading="lazy" src={theme.band} alt=""/><div><h2 className={hen?"display-heading":""}>{preview?theme.focus:personal.name}</h2><p>{preview?theme.caption:personal.prompt}</p><button className="primary" onClick={()=>open(personal)}>Gör den personlig <ArrowRight size={17}/></button></div></section>}
    </>}
    <footer className="foot"><a href="/">← {theme.name}</a><button onClick={terms}>Köpvillkor och retur</button>{s.email&&<a href={"mailto:"+s.email}>{s.email}</a>}{s.privacy&&<a href={s.privacy}>Integritet</a>}</footer>
    {panel==="product"&&product&&<Dialog label={product.category} close={close} wide>
      <div className="detail"><div><img className="large" src={product.images[image]} alt={product.name}/>
        {product.images.length>1&&product.images.map((src,i)=><button className="thumb" key={src} onClick={()=>showImage(i)} aria-label={"Bild "+(i+1)}><img alt="" src={src}/></button>)}</div>
        <div><h2>{product.name}</h2><p>{money(product.price_ore)} inkl. moms</p><p className="pre">{product.description}</p>
        {product.group&&<label>Variant<select value={product.sku} onChange={e=>open(products.find(x=>x.sku===e.target.value)!,extra)}>{products.filter(p=>p.group===product.group).map(p=><option value={p.sku} key={p.sku}>{p.variant} · {money(p.price_ore)}</option>)}</select></label>}
        {product.prompt&&<label>{product.prompt}<textarea maxLength={160} value={custom} onChange={e=>personalize(e.target.value)}/>{custom.trim()&&<output className="proof">{custom}</output>}</label>}
        <p>{product.lead}</p><div className="buy"><button aria-label="Minska" disabled={qty<=1} onClick={()=>quantity(qty-1)}><Minus size={16}/></button>{qty}<button aria-label="Öka" disabled={qty>=Math.min(50,stock(product))} onClick={()=>quantity(qty+1)}><Plus size={16}/></button>
        <button className="primary" disabled={stock(product)<qty||!!product.prompt&&!custom.trim()} onClick={()=>add(product,qty,custom,extra)}>{stock(product)<qty?"Ej tillgänglig":"Lägg i varukorg · "+money(qty*product.price_ore)}</button></div>
        {error&&<p role="alert">{error}</p>}
        {recommendations([product])}</div>
      </div></Dialog>}
    {panel==="cart"&&<Dialog label={"Varukorg ("+count+")"} close={close}>
      {!cart.length?<><h2>Varukorgen är tom</h2><button className="primary" onClick={()=>{close();go();}}>Utforska sortimentet</button></>:
      <fieldset disabled={busy}>
      {s.free>0&&<div className="meter">{shipping?money(s.free-subtotal)+" kvar till fri frakt":"Du har fri frakt"}<progress value={Math.min(subtotal,s.free)} max={s.free}/></div>}
      {cart.map((l,i)=>{const p=products.find(x=>x.sku===l.sku);return <div className="line" key={i}>
        {p?<button className="thumb" onClick={()=>open(p)}>{photo(p)}</button>:<span/>}
        <div><strong>{p?.name||"Varan är inte längre tillgänglig"}</strong><small>{p?.variant}</small>
          {l.text&&<small className="pre">{l.text}</small>}
          <div className="buy"><button aria-label="Minska" onClick={()=>step(i,-1)}><Minus size={16}/></button>{l.quantity}
          <button aria-label="Öka" disabled={!p||stock(p)<=0||l.quantity>=50} onClick={()=>step(i,1)}><Plus size={16}/></button>
          <button className="under" onClick={()=>step(i,-l.quantity)}>Ta bort</button></div></div>
        <span>{p&&money(p.price_ore*l.quantity)}</span></div>;})}
      {recommendations(products.filter(p=>cart.some(l=>l.sku===p.sku)))}
      <div className="summary"><p>Varor <span>{money(subtotal)}</span></p><p>Frakt <span>{money(shipping)}</span></p><p><strong>Totalt inkl. moms</strong><strong>{money(total)}</strong></p>
      <small>{s.delivery}</small><button className="under" onClick={terms}>Leverans, köpvillkor och retur</button>
      {stale&&<p role="alert">En vara har ändrats. Minska antalet eller ta bort varan och välj igen.</p>}
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy||stale} onClick={checkout}>{busy?"Öppnar …":preview?"Prova kassan":"Till kassan"} · {money(total)} <ArrowRight size={18}/></button>
      <button className="continue" onClick={close}>Fortsätt handla</button></div></fieldset>}
    </Dialog>}
    {panel==="demo"&&<Dialog label="Provkassa" close={()=>setPanel("cart")}><h2>Din beställning</h2><p>Förhandsvisning. Inget skickas och inga pengar dras.</p>
      {cart.map((l,i)=><p key={i}>{l.quantity} × {products.find(p=>p.sku===l.sku)?.name} {l.text}</p>)}<p>Totalt med frakt {money(total)}</p>
      <button className="primary" onClick={()=>{change([]);setPanel("finish");}}>Simulera köp</button></Dialog>}
    {panel==="finish"&&<Dialog label="Förhandsvisning" close={close}><Check/><h2>Testet är klart</h2><p>Ingen order har skapats.</p><button className="primary" onClick={close}>Tillbaka till butiken</button></Dialog>}
    {panel==="terms"&&<Dialog label="Köpvillkor och retur" close={close}><h2>{s.seller||theme.name}</h2><p>{s.reg} {s.address}</p><p>{s.email}</p><p>{s.delivery}</p>
      {s.free>0&&<p>Fri frakt från {money(s.free)}.</p>}<p className="pre">{s.terms||"Exempelvy. Inga beställningar tas emot."}</p>{s.privacy&&<a className="under" href={s.privacy}>Integritetspolicy</a>}</Dialog>}
    {panel==="order"&&<Dialog label="Din order" close={()=>{history.replaceState(null,"",location.pathname);close();}}>
      {receipt?<><h2>{status[receipt.status]} · #{receipt.number}</h2>
      {receipt.items.map((p,i)=><p key={i}>{p.quantity} × {p.name}</p>)}<p>{money(receipt.total)}</p>
      {receipt.tracking&&<a className="under" href={receipt.tracking} rel="noreferrer">Spåra leverans</a>}
      <p>Spara länken för att följa leveransen eller begära retur.</p>
      {receipt.paid&&!receipt.requested&&receipt.status!=="refunded"&&<details><summary>Ångra köp eller begär retur</summary>
      <form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);fail("");
         try{await request("return",{id:orderId,email:f.get("email"),message:f.get("message")});setReceipt({...receipt,requested:true,status:"return"});}
         catch{fail("Kontrollera att e-postadressen stämmer med beställningen.");}finally{setBusy(false);}
       }}><label>E-post från beställningen<input name="email" type="email" required/></label><label>Vilka varor gäller det?<textarea name="message" maxLength={1200} required/></label><button className="primary" disabled={busy}>Skicka returbegäran</button></form></details>}
       {receipt.requested&&<p>Din returbegäran har registrerats.</p>}</>:!error&&<p>Hämtar order …</p>}{error&&<p role="alert">{error}</p>}
    </Dialog>}
  </div>;
}
