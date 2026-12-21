import {useCallback,useEffect,useRef,useState, type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Heart,ShoppingBag,Search,X,ArrowRight,Plus,Minus,Check,ArrowDownRight,LayoutGrid,List,SlidersHorizontal} from "lucide-react";
import {searchShopProducts,shopSearchSuggestions,type ShopSort} from "../lib/shop/search";
import {PreviewAccess, type PreviewItems} from "./PreviewAccess";
import envelope from "./preview.json";
import originals from "./photoSources.json";
import localFiles from "./photoFiles.json";
import catalogStyle from "./catalog.css?raw";
import design from "./juice.css?raw";
import layout from "./store.css?raw";

const theme=envelope.theme;
type Product = PreviewItems[number] & {stock:number;prompt:string;group:string;mode:string;lead:string;images:string[];maker?:string;responsible?:string;safety?:string;identifier?:string};
type Item = {sku:string;quantity:number;text:string;extra:boolean};
type Settings = {phone?:string;returns?:string;notice?:string;version?:string;shipping:number;free:number;email?:string;delivery?:string;terms?:string;privacy?:string;seller?:string;reg?:string;address?:string;hero?:string;intro?:string;cover?:string};
type Catalog = {opened:boolean;test:boolean;settings:Settings;products:Product[]};
type Receipt = {paid:boolean;number:number;total:number;tracking:string;status:string;requested:boolean;items:{name:string;quantity:number}[]};
const endpoint="https://cyymcdqkpvcvwjoqxbco.functions.supabase.co/butik";
const sample=import.meta.env.DEV&&(location.protocol==="file:"||new URLSearchParams(location.search).get("forhandsvisa")==="1");
// Preview quantities limit the simulator only. Stock in the live shop comes exclusively from the server.
const photos:Record<string,string>=localFiles;
const approved:Record<string,string>=originals;
const photoNotes:Record<string,string>={
  HG04:"Bilden visar flera redenägg i ett värprede.",
  HG16:"På skylten står det ”Frische Eier”.",
  HG20:"Bilden visar tre redenägg. Förpackningen innehåller två.",
  HG32:"Bilden visar flera hållare. Varje hållare har plats för nio ägg.",
  HG36:"Bilden visar brickor i tre olika storlekar."
};
const previewProducts=(items:PreviewItems)=>items.map(p=>({...p,images:[photos[p.sku]],mode:"stock",group:"",prompt:"",
  stock:50,lead:"Lagersaldo är inte bekräftat."}));
// Match the approved source as well as the SKU. A later replacement in admin takes precedence.
function localProduct(p:Product):Product {
  if(!photos[p.sku]||!approved[p.sku])return p;
  return {...p,images:p.images.map(src=>src===approved[p.sku]?photos[p.sku]:src)};
}
const brand=theme.channel, hen=brand==="hons", garden=brand==="odling";
const key="aurora.shop.1."+brand;
const money=(ore:number)=>new Intl.NumberFormat("sv-SE",{style:"currency",currency:"SEK",minimumFractionDigits:0,maximumFractionDigits:2}).format(ore/100);

class RequestError extends Error{
  readonly status:number;
  constructor(message:string,status:number){super(message);this.status=status;}
}
async function request<T>(action:string,data:object={}):Promise<T>{
  const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,action,channel:brand}),signal:AbortSignal.timeout(18000)});
  const v=await r.json();if(!r.ok||v.error)throw new RequestError(v.error||"Försök igen om en stund.",r.status);return v;
}
function read<T>(id:string,fallback:T):T{
  try{return JSON.parse(sessionStorage.getItem(id)||"null")??fallback;}catch{return fallback;}
}
function write(id:string,data:unknown){try{sessionStorage.setItem(id,JSON.stringify(data));}catch{/* In-memory cart still works. */}}
function photo(p:Product){return <img referrerPolicy="no-referrer" loading="lazy" decoding="async" src={p.images[0]} alt={p.name}/>;}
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
    const link=document.createElement("link");link.rel="stylesheet";if(sample&&theme.font){link.href=theme.font;document.head.append(link);}
    const robots=document.createElement("meta");robots.name="robots";robots.dataset.shop="true";robots.content="noindex,follow";document.head.append(robots);
    return ()=>{link.remove();robots.remove();document.title=old;};
  },[]);
  return <div ref={mount}>{shadow&&createPortal(<><style>{design+layout+catalogStyle}</style><Shop/></>,shadow)}</div>;
}
function Withdrawal({number,preview,done}:{number?:number;preview:boolean;done:()=>void}){
  const [detail,review]=useState(false),[name,who]=useState(""),[email,address]=useState(""),[order,identify]=useState(String(number||""));
  const [message,change]=useState("Hela beställningen"),[busy,wait]=useState(false),[error,fail]=useState("");
  const [proof,setProof]=useState("");
  async function send(){
    if(busy)return;
    wait(true);fail("");
    try{
      const data=preview?{ok:true,at:Date.now(),sent:false}:await request<{ok:boolean;at:number;sent:boolean}>("withdraw",{number:order.trim(),name:name.trim(),email:email.trim(),message:message.trim(),confirmed:true});
      if(data.ok!==true||!Number.isSafeInteger(data.at)||data.at<=0||typeof data.sent!=="boolean")throw new Error("Mottagningsbevis saknas.");
      const time=new Date(data.at).toLocaleString("sv-SE",{timeZone:"Europe/Stockholm",timeZoneName:"short"});
      setProof([preview?"Test av ångerfunktionen. Inget skickades.":"Hönsgården · Mottagningsbevis för ånger", "Order #"+order, name, message, "Mottaget "+time, data.sent?"Beviset skickades även till din e-post.":"Spara beviset här. E-postutskicket är inte bekräftat.", "Mottagandet avgör inte om återbetalningen är klar.","aurora media AB · info@auroramedia.se"].join("\n"));
      done();
    }catch{fail("Vi kunde inte bekräfta att meddelandet kom fram. Kontrollera ordernummer och e-post eller mejla info@auroramedia.se direkt.");}
    finally{wait(false);}
  }
  if(proof)return <><p className="pre" role="status">{proof}</p><button className="primary" onClick={()=>{
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([proof],{type:"text/plain;charset=utf-8"}));a.download="Angerbevis-"+order+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }}>Spara mottagningsbevis</button></>;
  if(detail)return <><h2>Kontrollera din ånger</h2><p className="pre">{name} · Order #{order}{"\n"}{message}</p><p>Jag vill ångra detta köp och få mottagningsbeviset till {email}.</p>
    <button className="under" disabled={busy} onClick={()=>review(false)}>Ändra uppgifter</button>
    <button className="primary" disabled={busy} onClick={send}>{busy?"Skickar …":"Bekräfta att jag ångrar köpet"}</button>{error&&<p role="alert">{error}</p>}</>;
  return <form className="withdraw" onSubmit={e=>{e.preventDefault();if(name.trim()&&message.trim()&&order.trim())review(true);}}>
    <p>Du kan ångra hela beställningen eller enstaka varor. Du behöver inte ange något skäl. Du kan också mejla <a href="mailto:info@auroramedia.se">info@auroramedia.se</a>.</p>
    <label>Namn<input autoComplete="name" required maxLength={150} value={name} onChange={e=>who(e.target.value)}/></label>
    <label>Ordernummer<input inputMode="numeric" pattern="[0-9]{1,15}" required value={order} onChange={e=>identify(e.target.value)}/></label>
    <label>E-post från beställningen<input autoComplete="email" type="email" required maxLength={180} value={email} onChange={e=>address(e.target.value)}/></label>
    <label>Varor som du ångrar<textarea required maxLength={1200} value={message} onChange={e=>change(e.target.value)}/></label>
    <small>Orderuppgifterna används för att registrera ångern och skicka ditt bevis via e-post. <a href={preview?"/butik/integritet?forhandsvisa=1":"/butik/integritet"} target="_blank" rel="noreferrer">Om personuppgifter</a></small>
    <button className="primary">Granska uppgifterna</button>
  </form>;
}

function Contact({email,order}:{email:string;order?:number}){
  const [topic,setTopic]=useState("Produktfråga"),[message,setMessage]=useState(""),[number,setNumber]=useState(String(order||""));
  const [notice,setNotice]=useState("");
  const heading="Hönsgården · "+topic+(number?" · Order "+number:"");
  const content=message.trim();
  const openEmail=()=>{
    if(!content)return;
    const url="mailto:"+email+"?subject="+encodeURIComponent(heading)+"&body="+encodeURIComponent(content);
    setNotice("Skicka mejlet i ditt e-postprogram. Om det inte öppnades kan du kopiera texten nedan.");
    window.location.href=url;
  };
  return <form className="withdraw" onSubmit={e=>{e.preventDefault();openEmail();}}>
    <p>Mejla <a href={"mailto:"+email}>{email}</a> eller skriv här. Du skickar själv meddelandet i ditt e-postprogram.</p>
    <label>Vad gäller det?<select value={topic} onChange={e=>{setTopic(e.target.value);setNotice("");}}>
      {["Produktfråga","Min leverans","Reklamation","Retur","Mina personuppgifter","Övrigt"].map(t=><option key={t}>{t}</option>)}
    </select></label>
    <label>Ordernummer (frivilligt)<input inputMode="numeric" pattern="[0-9]{1,15}" maxLength={15} value={number} onChange={e=>{setNumber(e.target.value);setNotice("");}}/></label>
    <label>Ditt meddelande<textarea value={message} onChange={e=>{setMessage(e.target.value);setNotice("");}} rows={5} maxLength={600} required/></label>
    <small>Skriv aldrig kortnummer, personnummer eller lösenord. Texten sparas inte i butiken.</small>
    <button className="primary" type="submit" disabled={!content}>Öppna i mitt e-postprogram</button>
    <button className="under" type="button" disabled={!content} onClick={async()=>{
      try{await navigator.clipboard.writeText(heading+"\n\n"+content);setNotice("Texten är kopierad. Skicka den till "+email+".");}
      catch{setNotice("Markera texten i meddelandet och kopiera den manuellt.");}
    }}>Kopiera meddelandet</button>
    <small role="status">{notice}</small>
  </form>;
}

function Shop(){
  const [items,setItems]=useState<PreviewItems>();
  useEffect(()=>{
    // Local design fixtures are excluded entirely from the production build.
    if(import.meta.env.DEV && sample)void import("./theme.json").then(m=>setItems(m.default.products));
  },[]);
  if(sample&&!items)return null;
  return <Storefront key={items?"preview":"shop"} previewItems={items} setItems={setItems}/>;
}

function Storefront({previewItems,setItems}:{previewItems?:PreviewItems;setItems:(items?:PreviewItems)=>void}){
  const preview=!!previewItems;
  const privateView=preview&&!sample;
  function lock(){
    history.replaceState(null,"","/butik");
    setItems(undefined);
    window.scrollTo(0,0);
  }
  const entry=location.pathname.replace(/\/$/,"").split("/").pop();
  const [missing,unavailable]=useState(false);
  const initialProduct=useRef<string|undefined>(location.pathname.match(/^\/butik\/vara\/([a-z0-9_-]+)\/?$/i)?.[1]);
  const productUrl=(item:Product)=>"/butik/vara/"+encodeURIComponent(item.sku)+(sample?"?forhandsvisa=1":"");
  const [accepted,accept]=useState(false);
  const [withdrawn,register]=useState(false);
  const [data,setData]=useState<Catalog | undefined>(()=>previewItems?{opened:true,test:true,products:previewProducts(previewItems),settings:{shipping:5900,free:49900,delivery:"PostNord inom Sverige · 1–5 arbetsdagar"}}:undefined),[error,fail]=useState("");
  const [query,search]=useState(""),[category,filter]=useState("all"),[sort,sortBy]=useState<ShopSort>("featured");
  const [onlySaved,favorites]=useState(false);
  const [saved,save]=useState<string[]>([]);
  const orderId=preview?undefined:location.hash.match(/^#order=([a-f0-9-]{36})$/)?.[1];
  const cartKey=key+(preview?".preview.hg.v2":".cart");
  const [cart,setCart]=useState<Item[]>(()=>privateView?[]:read<Item[]>(cartKey,[]));
  const [panel,setPanel]=useState(entry==="angra"?"withdraw":entry==="integritet"?"privacy":entry==="villkor"?"terms":orderId?"order":location.hash==="#korg"?"cart":"");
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
      if(alive)setData({...c,products:(c.products||[]).map(localProduct)});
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
  useEffect(()=>{
    if(!data?.opened||!initialProduct.current)return;
    const target=data.products.find(p=>p.sku===initialProduct.current);
    initialProduct.current=undefined;
    if(!target){unavailable(true);return;}
    pick(target);setPanel("product");
  },[data]);
  useEffect(()=>{
    if(!data?.opened||location.protocol==="file:"||initialProduct.current||orderId)return;
    const current=panel==="product"?product:undefined;
    if(current)history.replaceState(history.state,"",productUrl(current));
    else if(location.pathname.startsWith("/butik/vara/")&&!missing&&!location.hash)
      history.replaceState(history.state,"","/butik"+(sample?"?forhandsvisa=1":""));
    const old=document.title;
    document.title=current?current.name+" · Hönsgården":"Butik · Hönsgården";
    const live=!preview&&!data.test&&!missing&&["honsgarden.se","www.honsgarden.se"].includes(location.hostname)
      &&(location.pathname==="/butik"||!!current);
    const robots=document.querySelector<HTMLMetaElement>('meta[data-shop="true"]');
    if(robots)robots.content=live?"index,follow":"noindex,follow";
    const canonical=document.createElement("link");
    const structured=document.createElement("script");structured.type="application/ld+json";
    if(live){
      canonical.rel="canonical";canonical.href="https://honsgarden.se"+(current?productUrl(current):"/butik");
      document.head.append(canonical);
      if(current){
        structured.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Product",
          name:current.name,sku:current.sku,image:current.images.map(src=>new URL(src,"https://honsgarden.se").href),description:current.description,
          offers:{"@type":"Offer",url:canonical.href,price:(current.price_ore/100).toFixed(2),priceCurrency:"SEK",
            availability:"https://schema.org/"+(!current.stock?"OutOfStock":current.mode==="stock"?"InStock":"BackOrder")}});
        document.head.append(structured);
      }
    }
    return ()=>{document.title=old;structured.remove();canonical.remove();};
  },[data,panel,product,missing,preview,orderId]);
  const products=data?.products||[];
  const s:Settings={seller:"aurora media AB",reg:"559272-0220",address:"Stjärnorp Skolan 1, 585 78 Vreta Kloster",email:"info@auroramedia.se",shipping:5900,free:49900,...data?.settings};
  const policy=s.notice||"När du handlar i Hönsgården är aurora media AB, 559272-0220, Stjärnorp Skolan 1, 585 78 Vreta Kloster, personuppgiftsansvarig för butikens behandling. Frågor och rättigheter hanteras via info@auroramedia.se.\n\nNär du beställer\nVi behöver namn, e-post, leveransadress, vad du beställt och betalningens referens för att kunna ingå och fullgöra köpet, leverera, skicka orderbesked och hantera returer. Utan de uppgifter som behövs kan vi inte genomföra köpet. Skriv inte in privata uppgifter i eventuell märktext. Du behöver inget medlemskonto. Vi använder inte orderuppgifterna för reklam eller automatiska beslut om dig.\n\nBetalning och leverans\nStripe hanterar kortuppgifterna på sin betalsida. Vi sparar inte ditt kortnummer. Stripe kan också behandla data för egna ändamål enligt sin integritetspolicy på stripe.com/privacy. PostNord får nödvändiga leveransuppgifter. Vi använder Lovable och Supabase för drift och orderlagring, Vercel för webbplatsen och Resend för ordermejl. Vi lämnar vid behov bokföringsuppgifter till redovisningsleverantör och myndigheter för att uppfylla lagkrav.\n\nLagring och skydd\nVarukorgen sparas i din flik för att du ska kunna slutföra köpet. Favoriter finns bara i sidans minne. Vi använder en kortlivad kod baserad på nätverksadressen för att begränsa missbruk av kassan. Vårt berättigade intresse är att hålla butiken tillgänglig och skydda kunders order. Koderna rensas inom ett dygn. Vi tar bort egna texter ur utgångna reservationer. Vi behöver orderuppgifter för avtal, reklamation och för att tillvarata vårt berättigade intresse att hantera rättsliga anspråk. Vi går igenom avslutade order för gallring efter tre år och två månader. Pågående ärenden kan behöva sparas tills de avslutas. Bokföringsunderlag bevaras enligt lag i sju år efter det kalenderår då räkenskapsåret avslutades.\n\nOm en leverantör behandlar uppgifter utanför EU/EES måste det finnas stöd för överföringen. Du kan kontakta oss för uppgifter om mottagare, skyddsåtgärder och kopior av tillämpliga garantier.\n\nDina rättigheter\nDu kan begära tillgång, rättelse, radering, begränsning och i tillämpliga fall få ut dina uppgifter för flytt. Du kan invända mot behandling som bygger på berättigat intresse. Vi kan behöva kontrollera din identitet och ibland måste vi behålla uppgifter enligt lag. Du kan klaga hos Integritetsskyddsmyndigheten på www.imy.se.";
  const conditions=s.terms||"Beställning och betalning\nVi säljer till privatpersoner i Sverige. Alla priser är i svenska kronor inklusive moms. Du ser frakten och hela beloppet i varukorgen. Kontrollera antal och eventuella egna texter innan du går vidare. Du kan ändra eller ta bort varor där. Kortbetalningen görs hos Stripe och beställningen blir bindande när du bekräftar betalningen. Vi skickar orderbekräftelse och köpvillkor till den e-postadress du anger i kassan. Spara mejlet.\n\nLeverans\nVi skickar lagervaror med PostNord inom Sverige. Beräknad leveranstid är 1–5 arbetsdagar. Frakten kostar 59 kr och ingår från 499 kr i varuvärde. Kontakta oss vid försening, uteblivet paket eller transportskada. Vi ansvarar för varan tills du har tagit emot den.\n\nOm du ångrar dig\nDu kan ångra hela köpet eller en del av det utan att ange skäl. Meddela oss inom 14 dagar från dagen efter att du tagit emot varan. Om en beställning levereras i flera paket räknas fristen från den sista varan. Du kan även meddela oss innan leverans. Använd Ångra köp i butiken, mejla eller skriv till oss. Du kan också använda formuläret nedan. Du behöver inte vänta på ett godkännande för att meddela att du ångrar dig. Vid ånger i butiken får du ett mottagningsbevis.\n\nSkicka tillbaka varorna till returadressen ovan senast 14 dagar efter ditt meddelande. Du betalar direktkostnaden för returfrakten vid ånger. Packa varan väl och spara inlämningskvittot. Du får undersöka varan för att avgöra vad det är, vilka egenskaper den har och hur den fungerar. Vid mer hantering än så kan avdrag för faktisk värdeminskning bli aktuellt.\n\nVi återbetalar utan onödigt dröjsmål och senast 14 dagar efter ditt meddelande, med samma betalningssätt utan avgift. Vid ånger av hela köpet ingår kostnaden för standardleverans. Vi får vänta med återbetalningen tills vi fått tillbaka varan eller du visat att du skickat den, beroende på vad som inträffar först.\n\nFel på varan\nDu har tre års reklamationsrätt enligt konsumentköplagen. Kontakta oss inom skälig tid efter att du märkt felet. Två månader räknas alltid som skälig tid. Berätta vad som blev fel och vilken vara det gäller. Vi hjälper dig med kostnadsfri retur vid berättigad reklamation och med avhjälpande eller omleverans. Prisavdrag eller hävning kan bli aktuellt enligt lag.\n\nTvist\nKontakta oss först. Om vi inte kommer överens kan du vända dig till Allmänna reklamationsnämnden, www.arn.se, Box 174, 101 23 Stockholm, eller till allmän domstol. Tvingande konsumentskydd gäller alltid.\n\nÅngerblankett\nTill säljaren på adressen eller e-postadressen ovan\nJag/vi meddelar härmed att jag/vi frånträder avtalet om köp av följande varor ____________________\nBeställdes den __________ och togs emot den __________\nNamn ____________________  Adress ____________________\nDatum __________  Underskrift vid pappersbrev ____________________";
  const info=<div className="legal"><b>{s.seller} · {s.reg}</b><p>{s.address}<br/>Returadress · {s.returns||s.address}</p>
    <a href={"mailto:"+s.email}>{s.email}</a>{s.phone&&<p><a href={"tel:"+s.phone}>{s.phone}</a></p>}</div>;
  const contact=()=>{backTo(panel);setPanel("contact");};
  const withdraw=()=>{backTo(panel);setPanel("withdraw");};
  const privacy=()=>{backTo(panel);setPanel("privacy");};
  const [cap,setCap]=useState("");
  const [inStock,setInStock]=useState(false);
  const [listView,setListView]=useState(false);
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [limit,setLimit]=useState(24);
  const categories=Array.from(new Set(products.map(p=>p.category).filter(Boolean)));
  const maxPrice=products.reduce((max,p)=>Math.max(max,Math.ceil(p.price_ore/100)),1);
  const go=(focus=false)=>{
    if(focus) input.current?.focus({preventScroll:true});
    requestAnimationFrame(()=>shelf.current?.scrollIntoView({block:"start"}));
  };
  function reset(){
    favorites(false);filter("all");search("");sortBy("featured");
    setInStock(false);setCap("");setLimit(24);setFiltersOpen(false);
  }
  function browse(c:string){reset();filter(c);go();}
  function chooseCategory(c:string){filter(c);setLimit(24);go();}
  function changeSearch(value:string){
    search(value);setLimit(24);
    if(value&&shelf.current&&Math.abs(shelf.current.getBoundingClientRect().top-105)>65)go();
  }
  const facets=products.filter(p=>(!onlySaved||saved.includes(p.sku))
    &&(!inStock||p.stock>0)&&(!cap||p.price_ore<=Math.round(Number(cap)*100)));
  const allMatches=searchShopProducts(facets,query,"all",sort);
  const filtered=category==="all"?allMatches:allMatches.filter(p=>p.category===category);
  const hasFilters=onlySaved||query.trim()||category!=="all"||cap||inStock;
  const filterCount=Number(category!=="all")+Number(!!cap)+Number(inStock);
  const categoryChoices=<>
    <div className="shop-cats" role="group" aria-label="Kategorier">
      {["all",...categories].map(c=><button key={c} aria-pressed={category===c} onClick={()=>{chooseCategory(c);setFiltersOpen(false);}}>
        {c==="all"?"Alla kategorier":c}
        <span>{c==="all"?allMatches.length:allMatches.filter(p=>p.category===c).length}</span>
      </button>)}
    </div>
    <div className="shop-price">
      <label htmlFor="shop-max">Maxpris i kr</label>
      <input id="shop-max" type="number" step="any" min={0} placeholder={String(maxPrice)} value={cap}
        onChange={e=>{setCap(e.target.value===""?"":String(Math.max(0,Math.min(maxPrice,e.target.valueAsNumber))));setLimit(24);}}/>
      <input aria-label="Maxpris" type="range" min={0} max={maxPrice} value={cap===""?maxPrice:Math.min(Number(cap),maxPrice)}
        onChange={e=>{setCap(e.target.valueAsNumber===maxPrice?"":e.target.value);setLimit(24);}}/>
      <label className="shop-check"><input type="checkbox" checked={inStock} onChange={e=>{setInStock(e.target.checked);setLimit(24);}}/>Kan beställas</label>
    </div>
  </>;
  const stock=(p:Product)=>p.stock-cart.reduce((n,l)=>n+(l.sku===p.sku?l.quantity:0),0);
  const subtotal=cart.reduce((a,l)=>a+(products.find(p=>p.sku===l.sku)?.price_ore||0)*l.quantity,0);
  const shipping=s.free>0&&subtotal>=s.free?0:s.shipping;
  const total=subtotal+shipping;
  const stale=cart.some(l=>{const p=products.find(y=>y.sku===l.sku);return !p||stock(p)<0||!!p.prompt!==!!l.text;});
  const count=cart.reduce((n,l)=>n+l.quantity,0);
  const personal=products.find(p=>p.prompt&&p.stock>0&&p.category==="Skyltar")||products.find(p=>p.prompt&&p.stock>0);
  function open(p:Product,addon=false){
    unavailable(false);pick(p);up(addon);quantity(1);showImage(0);personalize("");backTo(panel==="cart"?"cart":panel==="product"?resume:"");fail("");setPanel("product");
  }
  function change(items:Item[]){accept(false);setCart(items);if(!privateView){write(cartKey,items);write(cartKey+".id","");}fail("");}
  function add(p:Product,q=1,text="",addon=false,companion?:Product){
    if(q>stock(p)||q<1||q>50||busy)return;
    if(p.prompt&&!text.trim()){open(p,addon);return;}
    const same=cart.find(l=>l.sku===p.sku&&l.text===text.trim());
    if(same&&same.quantity+q>50){fail("Högst 50 per rad.");return;}
    const next=same?cart.map(l=>l===same?{...l,quantity:l.quantity+q}:l):[...cart,{sku:p.sku,text:text.trim(),quantity:q,extra:addon}];
    if(companion){
      if(companion.sku===p.sku||companion.prompt||companion.group||stock(companion)<1||cart.some(l=>l.sku===companion.sku))return;
      next.push({sku:companion.sku,quantity:1,text:"",extra:true});
    }
    if(next.length>30){fail("Varukorgen rymmer 30 olika rader. Ta bort något för att lägga till fler.");return;}
    change(next);
    setPanel("cart");
  }
  function step(index:number,by:number){change(cart.map((l,i)=>i===index?{...l,quantity:l.quantity+by}:l).filter(l=>l.quantity>0));}
  function like(p:Product){
    const value=saved.includes(p.sku)?saved.filter(k=>k!==p.sku):[...saved,p.sku];
    save(value);
  }
  const close=()=>{if(!busy){
    if(["angra","integritet","villkor"].includes(entry||"")&&!resume){history.replaceState(null,"","/butik"+location.search);}
    setPanel(["product","terms","privacy","withdraw","contact"].includes(panel)?resume:"");backTo("");fail("");
  }};
  function terms(){backTo(panel);setPanel("terms");}
  function recommendations(list:Product[]){
    const excluded=new Set([...cart.map(l=>l.sku),...list.map(p=>p.sku)]);
    const related=[...new Set(list.flatMap(p=>p.related))];
    const matches=related.map(sku=>products.find(p=>p.sku===sku&&stock(p)>0&&!excluded.has(p.sku))).filter((p):p is Product=>!!p);
    if(!matches.length)return null;
    const main=panel==="product"?list[0]:undefined;
    return <aside className="pair"><h3>Passar ihop med ditt val</h3>{matches.slice(0,2).map(p=>{
      const together=main&&!cart.some(l=>l.sku===main.sku)&&!p.prompt&&!p.group;
      const sum=(main?.price_ore||0)*qty+p.price_ore;
      const unlocks=shipping>0&&s.free>0&&subtotal+(together?sum:p.price_ore)>=s.free;
      return <div key={p.sku} className="pair-item">
        <div className="line">
          <button className="thumb" onClick={()=>open(p,true)}>{photo(p)}</button>
          <button className="read" onClick={()=>open(p,true)}>{p.name}<small>{money(p.price_ore)}</small></button>
          {!together&&<button className="outline" aria-label={(p.prompt||p.group?"Välj ":"Lägg till ")+p.name} onClick={()=>p.prompt||p.group?open(p,true):add(p,1,"",true)}>{p.prompt?"Anpassa":p.group?"Välj variant":"+ Lägg till"}</button>}
        </div>
        {together&&main&&<>
          <small>{qty} × {main.name} och 1 × {p.name}</small>
          <button className="outline together" disabled={busy||stock(main)<qty||!!main.prompt&&!custom.trim()||cart.length>28}
            onClick={()=>add(main,qty,custom,extra,p)}>Lägg till båda · {money(sum)}</button>
        </>}
        {unlocks&&<small>Med ditt val ingår frakten.</small>}
      </div>;
    })}</aside>;
  }
  async function checkout(){
    if(!cart.length||stale||busy||(!preview&&(!accepted||!s.version)))return;
    if(preview){setPanel("demo");return;}
    setBusy(true);fail("");
    const id=read(cartKey+".id","")||crypto.randomUUID();write(cartKey+".id",id);
    try{
      const result=await request<{url:string}>("checkout",{id,total,lines:cart,termsVersion:s.version,accepted:true});
      if(new URL(result.url).origin!=="https://checkout.stripe.com")throw new Error("Ogiltig betallänk.");
      location.assign(result.url);
    }catch(e){
      fail(e instanceof Error?e.message:"Kunde inte öppna kassan.");accept(false);
      // Keep the reservation on a transport failure. Only a confirmed terms change needs a new one.
      if(e instanceof RequestError&&e.status===409){
        try{
          const current=await request<Catalog>("catalog");
          if(current.settings?.version!==s.version)write(cartKey+".id","");
          setData({...current,products:(current.products||[]).map(localProduct)});
        }catch{/* Keep the checkout error visible. */}
      }
      setBusy(false);
    }
  }
  const banner=preview?`Förhandsvisning · ${products.length} artiklar · Inga köp kan göras`:data?.test?"Testläge · Använd endast testkort":s.free?"Fri frakt från "+money(s.free):s.delivery;
  const status:Record<string,string>={reserved:"Inväntar betalningsbekräftelse",paid:"Betald",making:"Under tillverkning",packing:"Packas",sent:"Skickad",done:"Slutförd",return:"Retur registrerad",refunded:"Återbetald",expired:"Reservationen har löpt ut",review:"Kontrolleras"};
  if(!["order","terms","privacy","withdraw","contact"].includes(panel)&&!data?.opened)return <div className="store hons"><div className="preview-door"><div className="preview-photo"><img src={theme.hero} alt="" referrerPolicy="no-referrer"/></div><div className="waiting"><a href="/">← {theme.name}</a><h1>{data||error?"Butiken är stängd":"Hämtar butiken …"}</h1>{(data||error)&&<PreviewAccess onUnlock={setItems}/>}{error&&<button className="primary" onClick={()=>location.reload()}>Försök igen</button>}<div className="foot"><button onClick={withdraw}>Ångra köp</button><button onClick={privacy}>Integritet</button><button onClick={contact}>Kontakta oss</button></div></div></div></div>;
  const title=s.hero||theme.title;
  const cover=s.cover||(preview?theme.hero:"/blog-images/hens-garden.jpg");
  return <div className={"store "+brand}>
    {banner&&<div className="notice">{banner}{privateView&&<button className="lock-preview" onClick={lock}>Lås butiken</button>}{!preview&&!data?.test&&s.free>0&&s.delivery&&<span> · {s.delivery}</span>}</div>}
    <header className="shop-bar">
      <a className="shop-brand" href="/">{theme.name}</a>
      {data?.opened&&<form className="shop-find" role="search" onSubmit={e=>{e.preventDefault();go();input.current?.blur();}}>
        <Search size={19} aria-hidden="true"/>
        <input ref={input} type="search" aria-label="Sök i butiken" placeholder={hen?"Sök bland hönstillbehör…":garden?"Sök i odlingsbutiken…":"Sök bland hundtillbehör…"} list="suggest" value={query} onChange={e=>changeSearch(e.target.value)}/>
        <datalist id="suggest">{shopSearchSuggestions(allMatches,category).map(n=><option key={n} value={n}/>)}</datalist>
        <button aria-label="Visa sökresultat"><ArrowRight size={18}/></button>
      </form>}
      <nav aria-label="Butiksmeny">
        <button className="shop-help" onClick={terms}>Leverans & retur</button>
        <button aria-pressed={onlySaved} aria-label="Favoriter" onClick={()=>{reset();favorites(!onlySaved);go();}}><Heart fill={onlySaved?"currentColor":"none"} size={21}/>{saved.length>0&&<b>{saved.length}</b>}</button>
        <button aria-label={"Varukorg, "+count+" varor"} onClick={()=>setPanel("cart")}><ShoppingBag size={21}/><b>{count}</b>{count>0&&<span>{money(subtotal)}</span>}</button>
      </nav>
    </header>
    {data?.opened&&<>
    <section className={"shop-cover"+(!cover?" no-photo":"")}>
      {cover&&<img src={cover} alt="" referrerPolicy="no-referrer"/>}
      <div>
        <h1>{title}</h1>
        <p>{s.intro||theme.intro}</p>
        <button onClick={()=>browse("all")}>Se sortimentet <ArrowRight size={17}/></button>
        {personal&&<button onClick={()=>open(personal)}>Anpassa en vara</button>}
      </div>
    </section>
    <nav className="shop-paths" aria-label="Genvägar i sortimentet">
      {categories.slice(0,6).map(c=><button key={c} aria-pressed={category===c} onClick={()=>browse(c)}>
        {c}<ArrowDownRight size={15}/>
      </button>)}
      {categories.length>6&&<button onClick={()=>{setFiltersOpen(true);go();}}>Alla kategorier <SlidersHorizontal size={15}/></button>}
    </nav>
    <section className="shop-catalog" ref={shelf} aria-label="Sortiment">
      <div className="shop-toolbox">
        <h2>{onlySaved?"Favoriter":query.trim()?"Sökresultat":category==="all"?"Sortiment":category}
          <small role="status">{filtered.length} {filtered.length===1?"vara":"varor"}</small>
        </h2>
        <button className="shop-toggle" aria-expanded={filtersOpen} aria-controls="shop-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>
          <SlidersHorizontal size={16}/> Filter{filterCount>0?" ("+filterCount+")":""}
        </button>
        <select aria-label="Sortera" value={sort} onChange={e=>{sortBy(e.target.value as ShopSort);setLimit(24);}}>
          <option value="featured">{query.trim()?"Relevans":"Utvalt"}</option><option value="price_asc">Lägst pris</option><option value="price_desc">Högst pris</option>
        </select>
        <div className="shop-view" role="group" aria-label="Visningsläge">
          <button aria-label="Rutnät" aria-pressed={!listView} onClick={()=>setListView(false)}><LayoutGrid size={18}/></button>
          <button aria-label="Lista" aria-pressed={listView} onClick={()=>setListView(true)}><List size={20}/></button>
        </div>
      </div>
      {hasFilters&&<div className="shop-active">
        {category!=="all"&&<button onClick={()=>chooseCategory("all")}>{category}<X size={14}/></button>}
        {query.trim()&&<button onClick={()=>changeSearch("")}>“{query}”<X size={14}/></button>}
        {cap&&<button onClick={()=>setCap("")}>Upp till {money(Math.round(Number(cap)*100))}<X size={14}/></button>}
        {inStock&&<button onClick={()=>setInStock(false)}>Kan beställas<X size={14}/></button>}
        {onlySaved&&<button onClick={()=>favorites(false)}>Favoriter<X size={14}/></button>}
        <button className="under" onClick={reset}>Rensa allt</button>
      </div>}
      <div className="shop-split">
        <aside id="shop-filters" aria-label="Filtrera sortiment" className={filtersOpen?"expanded":""}>
          {categoryChoices}
          <button className="shop-apply" onClick={()=>{setFiltersOpen(false);go();}}>Visa {filtered.length} {filtered.length===1?"vara":"varor"}</button>
        </aside>
        <div>
          {preview&&<p className="preview-context">Priser inklusive moms · Lagersaldo är ännu inte bekräftat</p>}
          {missing&&<p role="status">Den länkade varan finns inte i sortimentet just nu. Du hittar andra varor här nedanför.</p>}
          {error&&!panel&&<p role="alert">{error}</p>}
          {!filtered.length&&<div className="shop-empty" role="status">
            <h3>{onlySaved&&!saved.length?"Inga favoriter ännu":products.length?"Inga träffar":"Inga varor just nu"}</h3>
            {onlySaved&&!saved.length&&<p>Tryck på hjärtat vid en vara för att spara den här.</p>}
            {products.length>0&&<button className="under" onClick={reset}>Visa hela sortimentet</button>}
          </div>}
          <div className={"shop-results"+(listView?" as-list":"")}>
            {filtered.slice(0,limit).map(p=><article key={p.sku} className="shop-item">
              <button className="shop-photo" onClick={()=>open(p)}>{photo(p)}</button>
              <button className="shop-heart" aria-label={"Spara "+p.name} aria-pressed={saved.includes(p.sku)} onClick={()=>like(p)}><Heart size={18} fill={saved.includes(p.sku)?"currentColor":"none"}/></button>
              <div className="shop-info">
                <small>{p.category}{p.variant?" · "+p.variant:""}</small>
                <h3><a href={productUrl(p)} onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){e.preventDefault();open(p);}}}>{p.name}</a></h3>
                {listView&&<p>{p.description.split("\n")[0]}</p>}
              </div>
              <div className="shop-quick">
                <strong>{money(p.price_ore)}</strong>
                <button disabled={stock(p)<=0} onClick={()=>p.prompt||p.group?open(p):add(p)}
                  aria-label={(!p.stock?"Slutsåld":stock(p)<=0?"Alla i korgen":p.prompt?"Anpassa":p.group?"Välj variant":"Lägg i varukorg")+" · "+p.name}>
                  {!!p.stock&&stock(p)>0&&!p.group&&!p.prompt&&<Plus size={16}/>}
                  {!p.stock?"Slutsåld":stock(p)<=0?"Alla i korgen":p.prompt?"Anpassa":p.group?"Välj variant":"Lägg till"}
                </button>
              </div>
            </article>)}
          </div>
          {filtered.length>limit&&<button className="shop-more" onClick={()=>setLimit(n=>n+24)}>Visa fler · {filtered.length-limit} kvar</button>}
        </div>
      </div>
    </section>
    {personal&&<section className="feature"><img referrerPolicy="no-referrer" loading="lazy" src={preview&&theme.band?theme.band:personal.images[0]} alt=""/><div><h2 className={hen?"display-heading":""}>{preview?theme.focus:personal.name}</h2><p>{preview?theme.caption:personal.prompt}</p><button className="primary" onClick={()=>open(personal)}>Gör den personlig <ArrowRight size={17}/></button></div></section>}
    </>}
    <footer className="foot"><a href="/">← {theme.name}</a><button onClick={terms}>Köpvillkor och retur</button><button onClick={contact}>Kontakta oss</button>{s.email&&<a href={"mailto:"+s.email}>{s.email}</a>}<button onClick={privacy}>Integritet</button><button onClick={withdraw}>Ångra köp</button></footer>
    {panel==="product"&&product&&<Dialog key={product.sku} label={product.category} close={close} wide>
      <div className="detail"><div><img referrerPolicy="no-referrer" className="large" src={product.images[image]} alt={product.name}/>
        {product.images.length>1&&product.images.map((src,i)=><button className="thumb" key={src} aria-pressed={image===i} onClick={()=>showImage(i)} aria-label={"Bild "+(i+1)}><img referrerPolicy="no-referrer" alt="" src={src}/></button>)}</div>
        <div><small>Art.nr {product.sku}{product.variant?" · "+product.variant:""}</small><h2>{product.name}</h2><p>{money(product.price_ore)} inkl. moms</p><p className="pre">{product.description}</p>
        {product.group&&<label>Variant<select value={product.sku} onChange={e=>open(products.find(x=>x.sku===e.target.value)!,extra)}>{products.filter(p=>p.group===product.group).map(p=><option value={p.sku} key={p.sku}>{p.variant} · {money(p.price_ore)}</option>)}</select></label>}
        {product.prompt&&<label>{product.prompt}<textarea maxLength={160} value={custom} onChange={e=>personalize(e.target.value)}/>{custom.trim()&&<output className="proof">{custom}</output>}</label>}
        {image===0&&photoNotes[product.sku]&&product.images[0]===photos[product.sku]&&<p className="photo-note">{photoNotes[product.sku]}</p>}
        <p>{product.lead}</p>
        <small>{s.free>0&&subtotal+product.price_ore*qty>=s.free||s.shipping===0?"Fri frakt":("Frakt "+money(s.shipping)+(s.free>0?" · Fri från "+money(s.free):""))}</small>
        {product.maker&&<div className="legal"><b>Produkt och tillverkare</b><p>{product.identifier||product.sku}</p><p className="pre">{product.maker}</p>
        {product.responsible&&<p className="pre">Ansvarig i EU · {product.responsible}</p>}
        {product.safety&&<p className="pre"><b>Säkerhetsinformation</b><br/>{product.safety}</p>}</div>}<div className="buy"><button aria-label="Minska" disabled={qty<=1} onClick={()=>quantity(qty-1)}><Minus size={16}/></button>{qty}<button aria-label="Öka" disabled={qty>=Math.min(50,stock(product))} onClick={()=>quantity(qty+1)}><Plus size={16}/></button>
        <button className="primary" disabled={stock(product)<qty||!!product.prompt&&!custom.trim()} onClick={()=>add(product,qty,custom,extra)}>{stock(product)<qty?"Ej tillgänglig":"Lägg i varukorg · "+money(qty*product.price_ore)}</button></div>
        {error&&<p role="alert">{error}</p>}
        {recommendations([product])}</div>
      </div></Dialog>}
    {panel==="cart"&&<Dialog label={"Varukorg ("+count+")"} close={close}>
      {!cart.length?<><h2>Varukorgen är tom</h2><button className="primary" onClick={()=>{close();go();}}>Utforska sortimentet</button></>:
      <fieldset disabled={busy}>
      {s.free>0&&<div className="meter" aria-live="polite">{shipping?money(s.free-subtotal)+" kvar till fri frakt":"Du har fri frakt"}<progress aria-label="Varuvärde mot fri frakt" aria-valuetext={money(subtotal)+" av "+money(s.free)} value={Math.min(subtotal,s.free)} max={s.free}/></div>}
      {cart.map((l,i)=>{const p=products.find(x=>x.sku===l.sku);return <div className="line" key={i}>
        {p?<button className="thumb" onClick={()=>open(p)}>{photo(p)}</button>:<span/>}
        <div><strong>{p?.name||"Varan är inte längre tillgänglig"}</strong><small>{p?.variant}</small>
          {p?.lead&&<small>{p.lead}</small>}{l.text&&<small className="pre">{l.text}</small>}
          <div className="buy"><button aria-label="Minska" onClick={()=>step(i,-1)}><Minus size={16}/></button>{l.quantity}
          <button aria-label="Öka" disabled={!p||stock(p)<=0||l.quantity>=50} onClick={()=>step(i,1)}><Plus size={16}/></button>
          <button className="under" onClick={()=>step(i,-l.quantity)}>Ta bort</button></div></div>
        <span>{p&&money(p.price_ore*l.quantity)}</span></div>;})}
      <div className="summary"><p>Varor <span>{money(subtotal)}</span></p><p>Frakt <span>{money(shipping)}</span></p><p><strong>Totalt inkl. moms</strong><strong>{money(total)}</strong></p>
      <small>{s.delivery} · Kortbetalning via Stripe</small>
      <button className="under" onClick={terms}>Leverans, köpvillkor och retur</button>
      <button className="under" onClick={privacy}>Så hanterar vi dina uppgifter</button>
      {!preview&&<><small>{s.seller} · {s.reg} · {s.email}{s.phone?" · "+s.phone:""}</small><label className="approval"><input required type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/> Jag har läst och godkänner köpvillkoren</label></>}
      {stale&&<p role="alert">En vara har ändrats. Minska antalet eller ta bort varan och välj igen.</p>}
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy||stale||(!preview&&(!accepted||!s.version))} onClick={checkout}>{busy?"Öppnar …":preview?"Prova kassan":"Till kassan"} · {money(total)} <ArrowRight size={18}/></button>
      <button className="continue" onClick={close}>Fortsätt handla</button></div>
      {recommendations(products.filter(p=>cart.some(l=>l.sku===p.sku)))}
      </fieldset>}
    </Dialog>}
    {panel==="demo"&&<Dialog label="Provkassa" close={()=>setPanel("cart")}><h2>Din beställning</h2><p>Förhandsvisning. Inget skickas och inga pengar dras.</p>
      {cart.map((l,i)=><p key={i}>{l.quantity} × {products.find(p=>p.sku===l.sku)?.name} {l.text}</p>)}<p>Totalt med frakt {money(total)}</p>
      <button className="primary" onClick={()=>{change([]);setPanel("finish");}}>Simulera köp</button></Dialog>}
    {panel==="finish"&&<Dialog label="Förhandsvisning" close={close}><Check/><h2>Testet är klart</h2><p>Ingen order har skapats.</p><button className="primary" onClick={close}>Tillbaka till butiken</button></Dialog>}
    {panel==="terms"&&<Dialog label="Köpvillkor och retur" close={close}>{info}<p className="pre">{conditions}</p>
      <button className="under" onClick={()=>setPanel("withdraw")}>Ångra köp</button></Dialog>}
    {panel==="privacy"&&<Dialog label="Integritet i butiken" close={close}><p className="pre">{policy}</p><a href="https://www.imy.se/" rel="noreferrer" target="_blank">Integritetsskyddsmyndigheten</a></Dialog>}
    {panel==="contact"&&<Dialog label="Kontakta Hönsgården" close={close}><Contact email={s.email||"info@auroramedia.se"} order={receipt?.number}/></Dialog>}
    {panel==="withdraw"&&<Dialog label="Ångra köp" close={close}><Withdrawal preview={preview} number={receipt?.number} done={()=>register(true)}/></Dialog>}
    {panel==="order"&&<Dialog label="Din order" close={()=>{history.replaceState(null,"",location.pathname);close();}}>
      {receipt?<><h2>{status[receipt.status]} · #{receipt.number}</h2>
      {receipt.items.map((p,i)=><p key={i}>{p.quantity} × {p.name}</p>)}<p>{money(receipt.total)}</p>
      {receipt.tracking&&<a className="under" href={receipt.tracking} rel="noreferrer">Spåra leverans</a>}
      <p>Spara länken för att följa leveransen eller begära retur.</p>
      <button className="under" onClick={contact}>Fråga om min beställning</button>
      {receipt.paid&&receipt.status!=="refunded"&&<button className="primary" onClick={withdraw}>Ångra köp</button>}
       {(receipt.requested||withdrawn)&&<p>Din returbegäran har registrerats.</p>}</>:!error&&<p>Hämtar order …</p>}{error&&<p role="alert">{error}</p>}
    </Dialog>}
  </div>;
}
