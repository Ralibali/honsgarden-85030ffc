import {useCallback,useEffect,useRef,useState, type KeyboardEvent, type MouseEvent, type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Heart,ShoppingBag,Search,X,ArrowRight,ArrowLeft,Plus,Minus,Check,LayoutGrid,List,SlidersHorizontal,Truck,RotateCcw,ShieldCheck,Clock,ChevronDown,LockKeyhole,type LucideIcon} from "lucide-react";
import {searchShopProducts,shopSearchSuggestions,type ShopSort} from "../lib/shop/search";
import {PreviewAccess, type PreviewItems} from "./PreviewAccess";
import envelope from "./preview.json";
import originals from "./photoSources.json";
import localFiles from "./photoFiles.json";
import style from "./shop.css?raw";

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
// A photo from the website itself. Admin can choose another cover.
const cover="/blog-images/hens-garden.jpg";
const listUrl="/butik"+(sample?"?forhandsvisa=1":"");
const productUrl=(item:{sku:string})=>"/butik/vara/"+encodeURIComponent(item.sku)+(sample?"?forhandsvisa=1":"");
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
function Dialog({children,label,close}:{children:ReactNode;label:string;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const d=ref.current!;const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";d.showModal();
    return ()=>{d.close();document.body.style.overflow=previous;};
  },[]);
  return <dialog aria-label={label} ref={ref} className="panel" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current)close();}}>
    <div className="inside"><div className="paneltop"><strong>{label}</strong><button className="tool" aria-label="Stäng" onClick={close}><X/></button></div>{children}</div>
  </dialog>;
}
export default function Store(){
  const [shadow,setShadow]=useState<ShadowRoot | undefined>(undefined);
  const mount=useCallback((el:HTMLDivElement|null)=>{if(el)setShadow(el.shadowRoot||el.attachShadow({mode:"open"}));},[]);
  useEffect(()=>{
    const old=document.title;document.title="Butik · "+theme.name;
    const robots=document.createElement("meta");robots.name="robots";robots.dataset.shop="true";robots.content="noindex,follow";document.head.append(robots);
    return ()=>{robots.remove();document.title=old;};
  },[]);
  return <div ref={mount}>{shadow&&createPortal(<><style>{style}</style><Shop/></>,shadow)}</div>;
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
const plain=(e:MouseEvent)=>e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey;
const jump=(top:number)=>window.scrollTo({top,behavior:"instant"});
type Perk={icon:LucideIcon;title:string;text:string};

function Shop(){
  const [items,setItems]=useState<PreviewItems>();
  useEffect(()=>{
    // Local design fixtures are excluded entirely from the production build.
    if(import.meta.env.DEV&&sample)void import("./theme.json").then(m=>setItems(m.default.products));
  },[]);
  if(sample&&!items)return null;
  return <Storefront key={items?"preview":"shop"} previewItems={items} setItems={setItems}/>;
}

// A code from the closed page opens a private preview. It never sends or stores the code or the cart.
function Storefront({previewItems,setItems}:{previewItems?:PreviewItems;setItems:(items?:PreviewItems)=>void}){
  const preview=!!previewItems;
  const privateView=preview&&!sample;
  function lock(){
    history.replaceState(null,"","/butik");
    setItems(undefined);
    window.scrollTo(0,0);
  }
  // A file copy for review cannot change its path; it keeps the page in memory instead.
  const routed=location.protocol!=="file:";
  const entry=location.pathname.replace(/\/$/,"").split("/").pop();
  const [missing,unavailable]=useState(false);
  const initialProduct=useRef<string|undefined>(location.pathname.match(/^\/butik\/vara\/([a-z0-9_-]+)\/?$/i)?.[1]);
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
  const [page,setPage]=useState<"list"|"product">("list");
  const [receipt,setReceipt]=useState<Receipt | undefined>(undefined),[busy,setBusy]=useState(false);
  const [product,pick]=useState<Product | undefined>(undefined),[image,showImage]=useState(0),[custom,personalize]=useState("");
  const [qty,quantity]=useState(1),[extra,up]=useState(false);
  const [resume,backTo]=useState("");
  const [cap,setCap]=useState(""),[inStock,setInStock]=useState(false),[listView,setListView]=useState(false);
  const [filtersOpen,setFiltersOpen]=useState(false),[limit,setLimit]=useState(24),[docked,dock]=useState(false);
  const shelf=useRef<HTMLElement>(null),input=useRef<HTMLInputElement>(null),bar=useRef<HTMLElement>(null),buyRow=useRef<HTMLDivElement>(null);
  const filterPanel=useRef<HTMLElement>(null),filterToggle=useRef<HTMLButtonElement>(null);
  const listScroll=useRef(0),known=useRef<Product[]>([]);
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
  useEffect(()=>{known.current=data?.products||[];},[data]);
  useEffect(()=>{
    if(!data?.opened||!initialProduct.current)return;
    const target=data.products.find(p=>p.sku===initialProduct.current);
    initialProduct.current=undefined;
    if(!target){unavailable(true);return;}
    pick(target);setPage("product");
  },[data]);
  // Product pages have their own address. Back and forward move between them and the list.
  useEffect(()=>{
    if(!routed)return;
    const follow=()=>{
      const sku=location.pathname.match(/^\/butik\/vara\/([a-z0-9_-]+)\/?$/i)?.[1];
      const target=sku?known.current.find(p=>p.sku===sku):undefined;
      fail("");
      if(target){pick(target);quantity(1);showImage(0);personalize("");up(false);setPage("product");jump(0);return;}
      setPage("list");requestAnimationFrame(()=>jump(listScroll.current));
    };
    window.addEventListener("popstate",follow);
    return ()=>window.removeEventListener("popstate",follow);
  },[routed]);
  useEffect(()=>{
    if(!data?.opened||initialProduct.current||orderId)return;
    const current=page==="product"?product:undefined;
    const old=document.title;
    document.title=current?current.name+" · "+theme.name:"Butik · "+theme.name;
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
  },[data,page,product,missing,preview,orderId]);
  // On a phone a buy bar stays at the bottom while the main buy button is off screen.
  useEffect(()=>{
    const row=buyRow.current;
    if(page!=="product"||!row||typeof IntersectionObserver==="undefined"){dock(false);return;}
    const watch=new IntersectionObserver(([e])=>dock(!e.isIntersecting));
    watch.observe(row);return ()=>watch.disconnect();
  },[page,product,data]);
  // The filter panel covers a phone screen. Keep the page behind it still and keyboard focus inside it.
  useEffect(()=>{
    const narrow=matchMedia("(max-width: 899px)");
    if(!filtersOpen||!narrow.matches)return;
    const previous=document.body.style.overflow;document.body.style.overflow="hidden";
    const toggle=filterToggle.current;
    filterPanel.current?.querySelector("button")?.focus();
    const wide=()=>{if(!narrow.matches)setFiltersOpen(false);};
    narrow.addEventListener("change",wide);
    return ()=>{
      narrow.removeEventListener("change",wide);document.body.style.overflow=previous;
      if(toggle?.isConnected)toggle.focus({preventScroll:true});
    };
  },[filtersOpen]);
  function filterKeys(e:KeyboardEvent<HTMLElement>){
    if(!filtersOpen)return;
    if(e.key==="Escape"){e.stopPropagation();setFiltersOpen(false);return;}
    if(e.key!=="Tab")return;
    const items=[...e.currentTarget.querySelectorAll<HTMLElement>("button,input,select")].filter(el=>!el.matches(":disabled")&&el.getClientRects().length>0);
    const active=(e.currentTarget.getRootNode() as Document|ShadowRoot).activeElement;
    if(!items.length)return;
    if(e.shiftKey&&active===items[0]){e.preventDefault();items[items.length-1].focus();}
    else if(!e.shiftKey&&active===items[items.length-1]){e.preventDefault();items[0].focus();}
  }
  const products=data?.products||[];
  const s:Settings={seller:"aurora media AB",reg:"559272-0220",address:"Stjärnorp Skolan 1, 585 78 Vreta Kloster",email:"info@auroramedia.se",shipping:5900,free:49900,...data?.settings};
  const policy=s.notice||"När du handlar i Hönsgården är aurora media AB, 559272-0220, Stjärnorp Skolan 1, 585 78 Vreta Kloster, personuppgiftsansvarig för butikens behandling. Frågor och rättigheter hanteras via info@auroramedia.se.\n\nNär du beställer\nVi behöver namn, e-post, leveransadress, vad du beställt och betalningens referens för att kunna ingå och fullgöra köpet, leverera, skicka orderbesked och hantera returer. Utan de uppgifter som behövs kan vi inte genomföra köpet. Skriv inte in privata uppgifter i eventuell märktext. Du behöver inget medlemskonto. Vi använder inte orderuppgifterna för reklam eller automatiska beslut om dig.\n\nBetalning och leverans\nStripe hanterar kortuppgifterna på sin betalsida. Vi sparar inte ditt kortnummer. Stripe kan också behandla data för egna ändamål enligt sin integritetspolicy på stripe.com/privacy. PostNord får nödvändiga leveransuppgifter. Vi använder Lovable och Supabase för drift och orderlagring, Vercel för webbplatsen och Resend för ordermejl. Vi lämnar vid behov bokföringsuppgifter till redovisningsleverantör och myndigheter för att uppfylla lagkrav.\n\nLagring och skydd\nVarukorgen sparas i din flik för att du ska kunna slutföra köpet. Favoriter finns bara i sidans minne. Vi använder en kortlivad kod baserad på nätverksadressen för att begränsa missbruk av kassan. Vårt berättigade intresse är att hålla butiken tillgänglig och skydda kunders order. Koderna rensas inom ett dygn. Vi tar bort egna texter ur utgångna reservationer. Vi behöver orderuppgifter för avtal, reklamation och för att tillvarata vårt berättigade intresse att hantera rättsliga anspråk. Vi går igenom avslutade order för gallring efter tre år och två månader. Pågående ärenden kan behöva sparas tills de avslutas. Bokföringsunderlag bevaras enligt lag i sju år efter det kalenderår då räkenskapsåret avslutades.\n\nOm en leverantör behandlar uppgifter utanför EU/EES måste det finnas stöd för överföringen. Du kan kontakta oss för uppgifter om mottagare, skyddsåtgärder och kopior av tillämpliga garantier.\n\nDina rättigheter\nDu kan begära tillgång, rättelse, radering, begränsning och i tillämpliga fall få ut dina uppgifter för flytt. Du kan invända mot behandling som bygger på berättigat intresse. Vi kan behöva kontrollera din identitet och ibland måste vi behålla uppgifter enligt lag. Du kan klaga hos Integritetsskyddsmyndigheten på www.imy.se.";
  const conditions=s.terms||"Beställning och betalning\nVi säljer till privatpersoner i Sverige. Alla priser är i svenska kronor inklusive moms. Du ser frakten och hela beloppet i varukorgen. Kontrollera antal och eventuella egna texter innan du går vidare. Du kan ändra eller ta bort varor där. Kortbetalningen görs hos Stripe och beställningen blir bindande när du bekräftar betalningen. Vi skickar orderbekräftelse och köpvillkor till den e-postadress du anger i kassan. Spara mejlet.\n\nLeverans\nVi skickar lagervaror med PostNord inom Sverige. Beräknad leveranstid är 1–5 arbetsdagar. Frakten kostar 59 kr och ingår från 499 kr i varuvärde. Kontakta oss vid försening, uteblivet paket eller transportskada. Vi ansvarar för varan tills du har tagit emot den.\n\nOm du ångrar dig\nDu kan ångra hela köpet eller en del av det utan att ange skäl. Meddela oss inom 14 dagar från dagen efter att du tagit emot varan. Om en beställning levereras i flera paket räknas fristen från den sista varan. Du kan även meddela oss innan leverans. Använd Ångra köp i butiken, mejla eller skriv till oss. Du kan också använda formuläret nedan. Du behöver inte vänta på ett godkännande för att meddela att du ångrar dig. Vid ånger i butiken får du ett mottagningsbevis.\n\nSkicka tillbaka varorna till returadressen ovan senast 14 dagar efter ditt meddelande. Du betalar direktkostnaden för returfrakten vid ånger. Packa varan väl och spara inlämningskvittot. Du får undersöka varan för att avgöra vad det är, vilka egenskaper den har och hur den fungerar. Vid mer hantering än så kan avdrag för faktisk värdeminskning bli aktuellt.\n\nVi återbetalar utan onödigt dröjsmål och senast 14 dagar efter ditt meddelande, med samma betalningssätt utan avgift. Vid ånger av hela köpet ingår kostnaden för standardleverans. Vi får vänta med återbetalningen tills vi fått tillbaka varan eller du visat att du skickat den, beroende på vad som inträffar först.\n\nFel på varan\nDu har tre års reklamationsrätt enligt konsumentköplagen. Kontakta oss inom skälig tid efter att du märkt felet. Två månader räknas alltid som skälig tid. Berätta vad som blev fel och vilken vara det gäller. Vi hjälper dig med kostnadsfri retur vid berättigad reklamation och med avhjälpande eller omleverans. Prisavdrag eller hävning kan bli aktuellt enligt lag.\n\nTvist\nKontakta oss först. Om vi inte kommer överens kan du vända dig till Allmänna reklamationsnämnden, www.arn.se, Box 174, 101 23 Stockholm, eller till allmän domstol. Tvingande konsumentskydd gäller alltid.\n\nÅngerblankett\nTill säljaren på adressen eller e-postadressen ovan\nJag/vi meddelar härmed att jag/vi frånträder avtalet om köp av följande varor ____________________\nBeställdes den __________ och togs emot den __________\nNamn ____________________  Adress ____________________\nDatum __________  Underskrift vid pappersbrev ____________________";
  const info=<div className="legal"><b>{s.seller} · {s.reg}</b><p>{s.address}<br/>Returadress · {s.returns||s.address}</p>
    <a href={"mailto:"+s.email}>{s.email}</a>{s.phone&&<p><a href={"tel:"+s.phone}>{s.phone}</a></p>}</div>;
  const contact=()=>{backTo(panel);setPanel("contact");};
  const withdraw=()=>{backTo(panel);setPanel("withdraw");};
  const privacy=()=>{backTo(panel);setPanel("privacy");};
  const categories=Array.from(new Set(products.map(p=>p.category).filter(Boolean)));
  const maxPrice=products.reduce((max,p)=>Math.max(max,Math.ceil(p.price_ore/100)),1);
  const go=(focus=false)=>{
    if(focus) input.current?.focus({preventScroll:true});
    requestAnimationFrame(()=>shelf.current?.scrollIntoView({block:"start"}));
  };
  // Leaving a product page for the list adds a step, so Back returns to the product.
  function toList(){
    if(page!=="product")return;
    setPage("list");
    if(routed)history.pushState(null,"",listUrl);
  }
  function back(){
    if(routed&&history.state?.shop==="product"){history.back();return;}
    if(routed)history.replaceState(null,"",listUrl);
    setPage("list");fail("");
    requestAnimationFrame(()=>jump(listScroll.current));
  }
  function home(){toList();reset();jump(0);}
  function reset(){
    favorites(false);filter("all");search("");sortBy("featured");
    setInStock(false);setCap("");setLimit(24);setFiltersOpen(false);
  }
  function browse(c:string){toList();reset();filter(c);go();}
  function chooseCategory(c:string){filter(c);setLimit(24);go();}
  function changeSearch(value:string){
    search(value);setLimit(24);
    if(!value)return;
    if(page==="product"){toList();go();return;}
    const top=bar.current?.getBoundingClientRect().bottom??0;
    if(shelf.current&&Math.abs(shelf.current.getBoundingClientRect().top-top)>48)go();
  }
  const facets=products.filter(p=>(!onlySaved||saved.includes(p.sku))
    &&(!inStock||p.stock>0)&&(!cap||p.price_ore<=Math.round(Number(cap)*100)));
  const allMatches=searchShopProducts(facets,query,"all",sort);
  const filtered=category==="all"?allMatches:allMatches.filter(p=>p.category===category);
  const hasFilters=onlySaved||query.trim()||category!=="all"||cap||inStock;
  const filterCount=Number(category!=="all")+Number(!!cap)+Number(inStock);
  const items=(n:number)=>n+" "+(n===1?"vara":"varor");
  const stock=(p:Product)=>p.stock-cart.reduce((n,l)=>n+(l.sku===p.sku?l.quantity:0),0);
  const subtotal=cart.reduce((a,l)=>a+(products.find(p=>p.sku===l.sku)?.price_ore||0)*l.quantity,0);
  const shipping=s.free>0&&subtotal>=s.free?0:s.shipping;
  const total=subtotal+shipping;
  const stale=cart.some(l=>{const p=products.find(y=>y.sku===l.sku);return !p||stock(p)<0||!!p.prompt!==!!l.text;});
  const count=cart.reduce((n,l)=>n+l.quantity,0);
  const personal=products.find(p=>p.prompt&&p.stock>0&&p.category==="Skyltar")||products.find(p=>p.prompt&&p.stock>0);
  const perks:Perk[]=[
    s.shipping===0?{icon:Truck,title:"Fri frakt",text:"Inom Sverige"}:
      s.free>0?{icon:Truck,title:"Fri frakt från "+money(s.free),text:"Annars "+money(s.shipping)+" inom Sverige"}:
      {icon:Truck,title:"Frakt "+money(s.shipping),text:"Inom Sverige"},
    ...(s.delivery?[{icon:Clock,title:"Leverans",text:s.delivery}]:[]),
    {icon:RotateCcw,title:"14 dagars ångerrätt",text:"Ångra direkt i butiken"},
    {icon:ShieldCheck,title:"Kortbetalning via Stripe",text:"Vi sparar inte ditt kortnummer"},
  ];
  function open(p:Product,addon=false,step:"push"|"replace"="push"){
    if(page==="list")listScroll.current=window.scrollY;
    unavailable(false);pick(p);up(addon);quantity(1);showImage(0);personalize("");fail("");
    setPanel("");backTo("");setFiltersOpen(false);setPage("product");
    if(routed){
      const state={shop:"product",sku:p.sku};
      if(step==="push")history.pushState(state,"",productUrl(p));else history.replaceState(state,"",productUrl(p));
    }
    jump(0);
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
    setPanel(["terms","privacy","withdraw","contact"].includes(panel)?resume:"");backTo("");fail("");
  }};
  function terms(){backTo(panel);setPanel("terms");}
  function recommendations(list:Product[],main?:Product){
    const excluded=new Set([...cart.map(l=>l.sku),...list.map(p=>p.sku)]);
    const related=[...new Set(list.flatMap(p=>p.related))];
    const matches=related.map(sku=>products.find(p=>p.sku===sku&&stock(p)>0&&!excluded.has(p.sku))).filter((p):p is Product=>!!p);
    if(!matches.length)return null;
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
  const status:Record<string,string>={reserved:"Inväntar betalningsbekräftelse",paid:"Betald",making:"Under tillverkning",packing:"Packas",sent:"Skickad",done:"Slutförd",return:"Retur registrerad",refunded:"Återbetald",expired:"Reservationen har löpt ut",review:"Kontrolleras"};
  const opened=!!data?.opened;
  const banner=preview?`Förhandsvisning · ${products.length} artiklar · Inga köp kan göras`:data?.test?"Testläge · Använd endast testkort":"";
  const title=s.hero||theme.title, intro=s.intro||theme.intro;
  const brandMark=<><span>{theme.name}</span><small>Butik</small></>;
  function card(p:Product,kind:"shop-item"|"shop-pick"){
    const left=stock(p);
    const action=!p.stock?"Slutsåld":left<=0?"Alla i korgen":p.prompt?"Anpassa":p.group?"Välj variant":"Lägg till";
    const flag=!p.stock?"Slutsåld":p.mode==="stock"&&p.stock<=3?"Få kvar":p.prompt?"Egen text":"";
    return <article key={kind+p.sku} className={kind}>
      <div className="shop-frame">
        <a className="shop-photo" href={productUrl(p)} tabIndex={-1} aria-hidden="true" onClick={e=>{if(plain(e)){e.preventDefault();open(p);}}}>{photo(p)}</a>
        {flag&&<span className={"shop-flag"+(!p.stock?" out":"")}>{flag}</span>}
        <button className="shop-heart" aria-label={"Spara "+p.name} aria-pressed={saved.includes(p.sku)} onClick={()=>like(p)}><Heart size={18} fill={saved.includes(p.sku)?"currentColor":"none"}/></button>
      </div>
      <div className="shop-info">
        <small>{p.category}{p.variant?" · "+p.variant:""}</small>
        <h3><a href={productUrl(p)} onClick={e=>{if(plain(e)){e.preventDefault();open(p);}}}>{p.name}</a></h3>
        {listView&&kind==="shop-item"&&<p>{p.description.split("\n")[0]}</p>}
      </div>
      <div className="shop-quick">
        <strong>{money(p.price_ore)}</strong>
        <button disabled={left<=0} onClick={()=>p.prompt||p.group?open(p):add(p)} aria-label={action+" · "+p.name}>
          {!!p.stock&&left>0&&!p.group&&!p.prompt&&<Plus size={16} aria-hidden="true"/>}{action}
        </button>
      </div>
    </article>;
  }
  const categoryChoices=<>
    <div className="shop-cats" role="group" aria-label="Kategorier">
      {["all",...categories].map(c=><button key={c} aria-pressed={category===c} onClick={()=>chooseCategory(c)}>
        {c==="all"?"Alla kategorier":c}
        <span>{c==="all"?allMatches.length:allMatches.filter(p=>p.category===c).length}</span>
      </button>)}
    </div>
    <div className="shop-range">
      <label htmlFor="shop-max">Maxpris i kr</label>
      <input id="shop-max" type="number" step="any" min={0} placeholder={String(maxPrice)} value={cap}
        onChange={e=>{setCap(e.target.value===""?"":String(Math.max(0,Math.min(maxPrice,e.target.valueAsNumber))));setLimit(24);}}/>
      <input aria-label="Maxpris" type="range" min={0} max={maxPrice} value={cap===""?maxPrice:Math.min(Number(cap),maxPrice)}
        onChange={e=>{setCap(e.target.valueAsNumber===maxPrice?"":e.target.value);setLimit(24);}}/>
      <label className="shop-check"><input type="checkbox" checked={inStock} onChange={e=>{setInStock(e.target.checked);setLimit(24);}}/>Kan beställas</label>
    </div>
  </>;
  function listPage(){
    return <main className="shop-home">
      <section className="shop-cover">
        <div className="shop-cover-copy">
          <h1>{title}</h1>
          {intro&&intro!==title&&<p>{intro}</p>}
          <div className="shop-cover-actions">
            <button className="primary" onClick={()=>browse("all")}>Se sortimentet <ArrowRight size={18}/></button>
            {personal&&<button className="secondary" onClick={()=>open(personal)}>Anpassa en vara</button>}
          </div>
        </div>
        <div className="shop-cover-media"><img src={s.cover||cover} alt="" referrerPolicy="no-referrer" decoding="async"/></div>
      </section>
      <section className="shop-perks" aria-label="Frakt, ånger och betalning">
        {perks.map(({icon:Icon,title:heading,text})=><div key={heading}><Icon size={22} aria-hidden="true"/><p><strong>{heading}</strong><span>{text}</span></p></div>)}
      </section>
      {categories.length>1&&<section className="shop-tiles" aria-labelledby="shop-tiles-title">
        <h2 id="shop-tiles-title">Kategorier</h2>
        <div className="shop-tiles-row">{categories.map(c=>{
          const group=products.filter(p=>p.category===c),face=group.find(p=>p.featured)||group[0];
          return <button key={c} className="shop-tile" onClick={()=>browse(c)}>
            <span className="shop-tile-photo">{face&&<img src={face.images[0]} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"/>}</span>
            <span className="shop-tile-name">{c}</span>
            <span className="shop-tile-count">{items(group.length)}<ArrowRight size={15} aria-hidden="true"/></span>
          </button>;
        })}</div>
      </section>}
      <section className="shop-catalog" ref={shelf} aria-labelledby="shop-catalog-title">
        <div className="shop-toolbox">
          <h2 id="shop-catalog-title">{onlySaved?"Favoriter":query.trim()?"Sökresultat":category==="all"?"Hela sortimentet":category}
            <small role="status">{items(filtered.length)}</small>
          </h2>
          <button className="shop-toggle" ref={filterToggle} aria-expanded={filtersOpen} aria-controls="shop-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>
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
          {filtersOpen&&<div className="shop-scrim" onClick={()=>setFiltersOpen(false)}/>}
          <aside id="shop-filters" ref={filterPanel} aria-label="Filtrera sortiment" className={filtersOpen?"expanded":""}
            role={filtersOpen?"dialog":undefined} aria-modal={filtersOpen||undefined} onKeyDown={filterKeys}>
            <div className="shop-filters-top"><strong>Filter</strong><button aria-label="Stäng filter" onClick={()=>setFiltersOpen(false)}><X size={20}/></button></div>
            {categoryChoices}
            <button className="shop-apply" onClick={()=>{setFiltersOpen(false);go();}}>Visa {items(filtered.length)}</button>
          </aside>
          <div className="shop-list">
            {preview&&<p className="preview-context">Priser inklusive moms · Lagersaldo är ännu inte bekräftat</p>}
            {missing&&<p role="status" className="shop-missing">Den länkade varan finns inte i sortimentet just nu. Du hittar andra varor här nedanför.</p>}
            {error&&!panel&&<p role="alert">{error}</p>}
            {!filtered.length&&<div className="shop-empty" role="status">
              <h3>{onlySaved&&!saved.length?"Inga favoriter ännu":products.length?"Inga träffar":"Inga varor just nu"}</h3>
              {onlySaved&&!saved.length&&<p>Tryck på hjärtat vid en vara för att spara den här.</p>}
              {products.length>0&&<button className="under" onClick={reset}>Visa hela sortimentet</button>}
            </div>}
            <div className={"shop-results"+(listView?" as-list":"")}>{filtered.slice(0,limit).map(p=>card(p,"shop-item"))}</div>
            {filtered.length>limit&&<button className="shop-more" onClick={()=>setLimit(n=>n+24)}>Visa fler · {filtered.length-limit} kvar</button>}
          </div>
        </div>
      </section>
      {personal&&<section className="feature">
        <div className="feature-photo"><img referrerPolicy="no-referrer" loading="lazy" src={preview&&theme.band?theme.band:personal.images[0]} alt=""/></div>
        <div className="feature-copy"><h2>{preview&&theme.focus?theme.focus:personal.name}</h2><p>{preview&&theme.caption?theme.caption:personal.prompt}</p><button className="primary" onClick={()=>open(personal)}>Gör den personlig <ArrowRight size={17}/></button></div>
      </section>}
    </main>;
  }
  function productPage(p:Product){
    const left=stock(p),after=subtotal+p.price_ore*qty;
    const variants=p.group?products.filter(x=>x.group===p.group):[];
    const more=products.filter(x=>x.category===p.category&&x.sku!==p.sku).slice(0,4);
    const state=preview?"":!p.stock?"Slutsåld":p.mode==="stock"?(p.stock<=3?"Få kvar":"I lager"):p.mode==="print"?"Görs för dig":"Beställningsvara";
    const canBuy=left>=qty&&!(p.prompt&&!custom.trim());
    const shipText=s.shipping===0?"Fri frakt":s.free>0&&after>=s.free?"Fri frakt med den här varan":"Frakt "+money(s.shipping)+(s.free>0?" · fri från "+money(s.free):"");
    const buy=()=>add(p,qty,custom,extra);
    return <main className="shop-product">
      <nav className="shop-crumbs" aria-label="Du är här">
        <button className="shop-back" onClick={back}><ArrowLeft size={17}/> Tillbaka</button>
        <ol>
          <li><a href={listUrl} onClick={e=>{if(plain(e)){e.preventDefault();back();}}}>Butik</a></li>
          <li><button onClick={()=>browse(p.category)}>{p.category}</button></li>
          <li aria-current="page">{p.name}</li>
        </ol>
      </nav>
      <div className="shop-pdp">
        <div className="shop-gallery">
          <div className="shop-stage"><img referrerPolicy="no-referrer" className="large" src={p.images[image]} alt={p.name}/></div>
          {p.images.length>1&&<div className="shop-thumbs">{p.images.map((src,i)=><button className="thumb" key={src} aria-pressed={image===i} onClick={()=>showImage(i)} aria-label={"Bild "+(i+1)}><img referrerPolicy="no-referrer" alt="" src={src}/></button>)}</div>}
          {image===0&&photoNotes[p.sku]&&p.images[0]===photos[p.sku]&&<p className="photo-note">{photoNotes[p.sku]}</p>}
        </div>
        <div className="shop-buy">
          <small className="shop-kicker">{p.category}</small>
          <h1>{p.name}</h1>
          <p className="shop-price">{money(p.price_ore)} <span>inkl. moms</span></p>
          {(state||p.lead)&&<p className={"shop-stock"+(!p.stock?" out":"")}>{state&&<strong>{state}</strong>}{state&&p.lead&&" · "}{p.lead}</p>}
          {variants.length>1&&<div className="shop-variants" role="radiogroup" aria-label="Variant">{variants.map(x=><button key={x.sku} role="radio" aria-checked={x.sku===p.sku} disabled={!x.stock} onClick={()=>{if(x.sku!==p.sku)open(x,extra,"replace");}}>{x.variant||x.name}<small>{money(x.price_ore)}</small></button>)}</div>}
          {p.prompt&&<label className="shop-text-field">{p.prompt}<textarea maxLength={160} value={custom} onChange={e=>personalize(e.target.value)}/>{custom.trim()&&<output className="proof">{custom}</output>}</label>}
          <div className="buy" ref={buyRow}>
            <div className="shop-stepper"><button aria-label="Minska" disabled={qty<=1} onClick={()=>quantity(qty-1)}><Minus size={16}/></button><span aria-live="polite">{qty}</span><button aria-label="Öka" disabled={qty>=Math.min(50,left)} onClick={()=>quantity(qty+1)}><Plus size={16}/></button></div>
            <button className="primary" disabled={!canBuy} onClick={buy}><ShoppingBag size={18}/>{left<qty?"Ej tillgänglig":"Lägg i varukorg · "+money(qty*p.price_ore)}</button>
          </div>
          {error&&<p role="alert">{error}</p>}
          <div className="shop-ship">
            <p><Truck size={18} aria-hidden="true"/>{shipText}</p>
            {s.free>0&&s.shipping>0&&after<s.free&&<><progress aria-label="Varuvärde mot fri frakt" aria-valuetext={money(after)+" av "+money(s.free)} value={after} max={s.free}/><small>{money(s.free-after)} kvar till fri frakt med varukorgen</small></>}
          </div>
          <ul className="shop-promises">
            {s.delivery&&<li><Clock size={17} aria-hidden="true"/>{s.delivery}</li>}
            <li><RotateCcw size={17} aria-hidden="true"/>14 dagars ångerrätt</li>
            <li><ShieldCheck size={17} aria-hidden="true"/>Kortbetalning via Stripe</li>
          </ul>
          {recommendations([p],p)}
          <section className="shop-about"><h2>Om varan</h2><p className="pre">{p.description}</p></section>
          {p.maker&&<section className="legal"><h2>Tillverkare och säkerhet</h2><p>{p.identifier||p.sku}</p><p className="pre">{p.maker}</p>
            {p.responsible&&<p className="pre">Ansvarig i EU · {p.responsible}</p>}
            {p.safety&&<p className="pre"><b>Säkerhetsinformation</b><br/>{p.safety}</p>}</section>}
          <details className="shop-fold"><summary>Produktinformation<ChevronDown size={18} aria-hidden="true"/></summary>
            <dl><dt>Artikelnummer</dt><dd>{p.sku}</dd>{p.variant&&<><dt>Variant</dt><dd>{p.variant}</dd></>}<dt>Kategori</dt><dd>{p.category}</dd>{p.identifier&&<><dt>Produktkod</dt><dd>{p.identifier}</dd></>}</dl>
          </details>
          <details className="shop-fold"><summary>Leverans och retur<ChevronDown size={18} aria-hidden="true"/></summary>
            <p>{s.delivery?s.delivery+". ":""}Frakt {money(s.shipping)}{s.free>0?", fri frakt från "+money(s.free):""}. Du har 14 dagars ångerrätt från dagen efter att du tog emot varan.</p>
            <button className="under" onClick={terms}>Läs köpvillkoren</button>
          </details>
        </div>
      </div>
      {more.length>0&&<section className="shop-more-in" aria-labelledby="shop-more-title">
        <h2 id="shop-more-title">Mer i {p.category}</h2>
        <div className="shop-row">{more.map(x=>card(x,"shop-pick"))}</div>
      </section>}
      <div className={"shop-dock"+(docked?" shown":"")} aria-hidden={!docked}>
        <span><strong>{money(p.price_ore)}</strong><small>{p.name}</small></span>
        <button className="primary" tabIndex={docked?0:-1} disabled={!canBuy} onClick={buy}>Lägg i varukorg</button>
      </div>
    </main>;
  }
  return <div className={"store "+brand}>
    {opened&&<div className="notice">{banner?<><span>{banner}</span>{privateView&&<button className="lock-preview" onClick={lock}>Lås butiken</button>}</>:<>
      <span>{s.shipping===0?"Fri frakt":s.free>0?"Fri frakt från "+money(s.free):"Frakt "+money(s.shipping)}</span>
      {s.delivery&&<span>{s.delivery}</span>}<span>14 dagars ångerrätt</span></>}</div>}
    <header className="shop-bar" ref={bar}>
      <div className="shop-bar-in">
        <a className="shop-brand" href={opened?listUrl:"/"} onClick={e=>{if(opened&&plain(e)){e.preventDefault();home();}}}>{brandMark}</a>
        {opened&&<form className="shop-find" role="search" onSubmit={e=>{e.preventDefault();toList();go();input.current?.blur();}}>
          <Search size={19} aria-hidden="true"/>
          <input ref={input} type="search" aria-label="Sök i butiken" placeholder={hen?"Sök bland hönstillbehör…":garden?"Sök i odlingsbutiken…":"Sök bland hundtillbehör…"} list="suggest" value={query} onChange={e=>changeSearch(e.target.value)}/>
          <datalist id="suggest">{shopSearchSuggestions(allMatches,category).map(n=><option key={n} value={n}/>)}</datalist>
          <button aria-label="Visa sökresultat"><ArrowRight size={18}/></button>
        </form>}
        <nav aria-label="Butiksmeny">
          <a className="shop-site" href="/">Till {theme.name}</a>
          {opened&&<button className="shop-icon" aria-pressed={onlySaved} aria-label="Favoriter" onClick={()=>{toList();reset();favorites(!onlySaved);go();}}><Heart fill={onlySaved?"currentColor":"none"} size={21}/>{saved.length>0&&<b>{saved.length}</b>}</button>}
          {opened&&<button className="shop-icon shop-bag" aria-label={"Varukorg, "+items(count)} onClick={()=>setPanel("cart")}><ShoppingBag size={21}/>{count>0&&<><b>{count}</b><span>{money(subtotal)}</span></>}</button>}
        </nav>
      </div>
    </header>
    {!opened?<main className="shop-closed">
      <img src={s.cover||cover} alt="" referrerPolicy="no-referrer" decoding="async"/>
      <div>
        <h1>{data||error?"Butiken är stängd":"Hämtar butiken …"}</h1>
        {(data||error)&&<PreviewAccess onUnlock={setItems}/>}
        {error&&<button className="primary" onClick={()=>location.reload()}>Försök igen</button>}
        <div className="shop-closed-links"><button onClick={withdraw}>Ångra köp</button><button onClick={privacy}>Integritet</button><button onClick={contact}>Kontakta oss</button></div>
        <a href="/">Till {theme.name}</a>
      </div>
    </main>:page==="product"&&product?productPage(product):listPage()}
    {opened&&<footer className="shop-foot">
      <div className="shop-foot-in">
        <div className="shop-foot-about">
          <a className="shop-brand" href="/">{brandMark}</a>
          <p>{s.seller} · Org.nr {s.reg}<br/>{s.address}</p>
          <p><a href={"mailto:"+s.email}>{s.email}</a>{s.phone&&<><br/><a href={"tel:"+s.phone}>{s.phone}</a></>}</p>
        </div>
        <nav aria-labelledby="shop-foot-help"><h2 id="shop-foot-help">Kundservice</h2>
          <button onClick={terms}>Köpvillkor och retur</button><button onClick={withdraw}>Ångra köp</button><button onClick={contact}>Kontakta oss</button><button onClick={privacy}>Integritet</button>
        </nav>
        <nav aria-labelledby="shop-foot-range"><h2 id="shop-foot-range">Sortiment</h2>
          {categories.map(c=><button key={c} onClick={()=>browse(c)}>{c}</button>)}
        </nav>
        <div><h2>Betalning och leverans</h2><p>Kortbetalning via Stripe</p>{s.delivery&&<p>{s.delivery}</p>}<p>Priser i kronor inklusive moms</p></div>
      </div>
      <a className="shop-foot-home" href="/">← {theme.name}</a>
    </footer>}
    {panel==="cart"&&<Dialog label={"Varukorg ("+count+")"} close={close}>
      {!cart.length?<div className="shop-void"><ShoppingBag size={44} aria-hidden="true"/><h2>Varukorgen är tom</h2><button className="primary" onClick={()=>{close();if(opened){toList();go();}}}>Utforska sortimentet</button></div>:
      <fieldset disabled={busy}>
      {s.free>0&&<div className="meter" aria-live="polite"><p><Truck size={18} aria-hidden="true"/>{shipping?money(s.free-subtotal)+" kvar till fri frakt":"Du har fri frakt"}</p><progress aria-label="Varuvärde mot fri frakt" aria-valuetext={money(subtotal)+" av "+money(s.free)} value={Math.min(subtotal,s.free)} max={s.free}/></div>}
      <div className="lines">{cart.map((l,i)=>{const p=products.find(x=>x.sku===l.sku);return <div className="line" key={i}>
        {p?<button className="thumb" onClick={()=>open(p)}>{photo(p)}</button>:<span/>}
        <div><strong>{p?.name||"Varan är inte längre tillgänglig"}</strong>{p?.variant&&<small>{p.variant}</small>}
          {p?.lead&&<small>{p.lead}</small>}{l.text&&<small className="pre">{l.text}</small>}
          <div className="buy"><div className="shop-stepper"><button aria-label="Minska" onClick={()=>step(i,-1)}><Minus size={15}/></button><span>{l.quantity}</span>
          <button aria-label="Öka" disabled={!p||stock(p)<=0||l.quantity>=50} onClick={()=>step(i,1)}><Plus size={15}/></button></div>
          <button className="under" onClick={()=>step(i,-l.quantity)}>Ta bort</button></div></div>
        <span className="line-sum">{p&&money(p.price_ore*l.quantity)}</span></div>;})}</div>
      <div className="summary"><p>Varor <span>{money(subtotal)}</span></p><p>Frakt <span>{shipping?money(shipping):"Fri"}</span></p><p className="summary-total"><strong>Totalt inkl. moms</strong><strong>{money(total)}</strong></p>
      <small>{s.delivery} · Kortbetalning via Stripe</small>
      <button className="under" onClick={terms}>Leverans, köpvillkor och retur</button>
      <button className="under" onClick={privacy}>Så hanterar vi dina uppgifter</button>
      {!preview&&<><small>{s.seller} · {s.reg} · {s.email}{s.phone?" · "+s.phone:""}</small><label className="approval"><input required type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/> Jag har läst och godkänner köpvillkoren</label></>}
      {stale&&<p role="alert">En vara har ändrats. Minska antalet eller ta bort varan och välj igen.</p>}
      {error&&<p role="alert">{error}</p>}
      <button className="primary checkout" disabled={busy||stale||(!preview&&(!accepted||!s.version))} onClick={checkout}><LockKeyhole size={17} aria-hidden="true"/>{busy?"Öppnar …":preview?"Prova kassan":"Till kassan"} · {money(total)} <ArrowRight size={18}/></button>
      <button className="continue" onClick={close}>Fortsätt handla</button></div>
      {recommendations(products.filter(p=>cart.some(l=>l.sku===p.sku)))}
      </fieldset>}
    </Dialog>}
    {panel==="demo"&&<Dialog label="Provkassa" close={()=>setPanel("cart")}><h2>Din beställning</h2><p>Förhandsvisning. Inget skickas och inga pengar dras.</p>
      {cart.map((l,i)=><p key={i}>{l.quantity} × {products.find(p=>p.sku===l.sku)?.name} {l.text}</p>)}<p>Totalt med frakt {money(total)}</p>
      <button className="primary" onClick={()=>{change([]);setPanel("finish");}}>Simulera köp</button></Dialog>}
    {panel==="finish"&&<Dialog label="Förhandsvisning" close={close}><div className="shop-void"><Check size={44} aria-hidden="true"/><h2>Testet är klart</h2><p>Ingen order har skapats.</p><button className="primary" onClick={close}>Tillbaka till butiken</button></div></Dialog>}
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
