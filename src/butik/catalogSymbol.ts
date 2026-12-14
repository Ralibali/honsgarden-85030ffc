// Catalog symbols for the preview. Never sent to storage or used as product photos.
const colors=[
  ["#eee3ce","#ce5937","#374e42"],["#e5e9d8","#517663","#263f39"],
  ["#f5dccc","#ab4939","#533933"],["#e8e2ed","#7e6793","#372f49"],
  ["#f7eccb","#c59330","#674730"],["#dae6e9","#48819a","#233f54"]
];
function egg(x:number,y:number,r:number,color:string,tilt=0){
  return `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${r/25})">
    <path d="M0 -34 C-13 -34 -25 -8 -25 6 C-25 37 25 37 25 6 C25 -9 13 -34 0 -34Z" fill="${color}"/>
    <path d="M-14 -6 Q-12 -14 -7 -19" stroke="#fff9e9" opacity=".8" fill="none" stroke-width="4"/></g>`;
}
function hen(x:number,y:number,s:number,accent:string){
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-15 22v18h10M6 22v18h10" stroke-width="4" fill="none"/>
    <path d="M17 -26q-8 -14 2 -13q6 -15 12 0q14 -5 5 12" fill="#c94d36"/>
    <path d="M37 -19l15 7-16 4" fill="#e3a32f"/>
    <path d="M-31 -6L-53 -24L-48 -5L-56 -7Q-44 36 2 28Q43 19 37 -17Q36 -34 20 -29Q10 -26 9 -10Z" fill="#fffae9"/>
    <circle cx="27" cy="-19" r="2"/><path d="M-32 0 Q7 -18 13 3Q-4 32 -32 0Z" fill="${accent}"/>
    <path d="M-18 2l6 7m3-8l5 8" stroke="#fffae9" fill="none"/></g>`;
}
export function catalogSymbol(sku:string){
  const n=Number(sku.slice(2));
  const [bg,ink,line]=colors[(n*5+Math.floor(n/6))%colors.length];
  const white="#fff8e6",yellow="#efb541",wood="#d69c5c";
  let shape="";
  if([1,3,5,6,7,12,17,23,29,35].includes(n)){
    const motif=n===17?egg(150,160,29,ink,-15):hen(150,162,.95,n===1||n===7?yellow:ink);
    shape=`<g transform="rotate(${n%2?-7:6} 150 161)">
      <path d="M88 72l18 -15h126v171l-21 25z" fill="${ink}"/>
      <path d="M82 68h134v187H82z" fill="${white}"/>
      <path d="M94 69v186m111-186v186M82 86h134M82 236h134" fill="none" stroke="${ink}" stroke-width="5"/>
      <path d="M100 78v169M199 78v169M83 94h132M83 227h132" fill="none" stroke="${ink}" stroke-dasharray="2 5"/>
      ${motif}</g>`;
  }else if([14,16,19,24,25,27,38,39].includes(n)){
    const title=n===16?"ÄGG TILL SALU":n===25?"CHICKEN FARM":[14,38].includes(n)?"FARM FRESH EGGS":"FÄRSKA ÄGG";
    shape=`<g transform="rotate(${n%2?4:-5} 150 165)"><rect x="36" y="92" width="228" height="148" rx="10" fill="${ink}"/>
      <rect x="44" y="100" width="212" height="132" rx="6" fill="${white}"/>
      ${hen(150,147,.88,ink)}<text x="150" y="212" font-size="${title.length>13?18:22}" fill="${line}" stroke="none" text-anchor="middle" font-family="Georgia,serif" font-weight="bold">${title}</text></g>`;
  }else if([13,30,34].includes(n)){
    shape=`<path d="M116 94q34 -72 68 0M87 220v30m126 -30v30" fill="none" stroke-width="7"/>
      <path d="M95 101h110l12 104H83z" fill="${white}"/>
      <rect x="82" y="89" width="136" height="22" rx="10" fill="${ink}"/>
      <path d="M55 199h190l-12 33H67z" fill="${ink}"/>${hen(150,156,.72,ink)}`;
  }else if([15,18,33].includes(n)){
    shape=`<path d="M61 132h178v100H61z" fill="${white}"/><path d="M45 138L150 62l105 76h-34l-71-49-71 49Z" fill="${ink}"/>
      <path d="M62 226v24m176-24v24" stroke-width="8"/>
      <path d="M82 222v-40a27 27 0 0 1 54 0v40m28 0v-40a27 27 0 0 1 54 0v40" fill="${wood}"/>
      ${egg(108,203,16,white,-9)}${egg(191,203,16,white,10)}<rect x="50" y="217" width="200" height="18" rx="5" fill="${ink}"/>`;
  }else if([9,21,26,28].includes(n)){
    shape=egg(150,134,48,white,8)+`<path d="M86 147h128q-4 52-55 59v18l33 10v9h-84v-9l33-10v-18q-51-7-55-59Z" fill="${ink}"/>
    <path d="M107 163q43 16 86 0" fill="none" stroke="${white}" stroke-dasharray="3 8" stroke-width="5"/>`;
  }else if([10,11,32,36,37].includes(n)){
    shape=`<path d="M43 149l55-35h143l16 36v59l-31 16H62z" fill="${ink}"/>`+
      [0,1,2,3].map((i)=>egg(76+50*i,134+(i%2)*6,24,[white,wood,white,yellow][i],i%2?8:-9)).join("")+
      `<path d="M42 148h216l-17 72H59Z" fill="${[36,37].includes(n)?wood:ink}"/>
      <path d="M66 163h168M75 199h150" fill="none" stroke="${white}" stroke-width="4" stroke-dasharray="11 7"/>`;
  }else if([4,8,20,22,31].includes(n)){
    shape=egg(109,158,43,n===8?wood:white,-16)+egg(189,156,42,n===8?wood:white,17)+
      `<path d="M42 175Q150 226 258 175Q224 292 69 227Z" fill="${ink}"/><path d="M64 196q87 43 171 0M81 216q69 35 136 0" stroke="${white}" fill="none" stroke-dasharray="12 6"/>`;
  }else{
    shape=egg(150,158,69,white,-5)+`<circle cx="150" cy="159" r="43" fill="${yellow}"/><path d="M150 129v30l22 10" stroke-width="5" fill="none"/>`;
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="660" viewBox="0 0 300 330">
    <rect width="300" height="330" fill="${bg}"/><circle cx="150" cy="160" r="116" fill="${white}" opacity=".36"/>
    <ellipse cx="149" cy="254" rx="86" ry="8" fill="${line}" opacity=".09"/>
    <g stroke="${line}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shape}</g>
    <text x="150" y="301" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" letter-spacing="2" fill="${line}">ILLUSTRATION · ${sku}</text></svg>`;
  return "data:image/svg+xml;charset=UTF-8,"+encodeURIComponent(svg);
}
