"use strict";
const GearScan = (() => {
  const {SLOTS,SETS,statType}=E7;
  const slots=Object.fromEntries(SLOTS.map(([id,name])=>[name,id]));
  const names=Object.keys(slots).join('|');
  const header=new RegExp(names,'g');
  const stats=/(치명(?:타)?(?:확률|피해|대미지)|효과(?:적중|저항)|공격력|생명력|체력|방어력|속도|협공확률)[:+]?(\d[\d,]*(?:\.\d+)?)(%?)/g;
  const compact=s=>s.normalize('NFKC').replace(/[ \t\r]/g,'');
  function parse(text) {
    const t=compact(text), hits=t.match(header)||[];
    const sets=Object.entries(SETS).filter(([,v])=>new RegExp(v[1]+'(?:의)?세트').test(t));
    const pairs=Array.from(t.replace(/\n/g,' ').replace(/(\D) +(?=[+:]?\d)/g,'$1').matchAll(stats),
      m=>({type:statType(m[1],!!m[3]),value:Number(m[2].replaceAll(',',''))}));
    const [main,...subs]=pairs,slot=slots[hits[0]];
    const issues=[];
    if(new Set(hits).size!==1)issues.push('부위');
    if(sets.length!==1)issues.push('세트');
    if(!main||pairs.some(p=>!p.type||!Number.isFinite(p.value)||p.value<=0))issues.push('옵션 수치');
    if(pairs.length>5||new Set(pairs.map(p=>p.type)).size!==pairs.length)issues.push('옵션 중복·초과');
    const level=Number(t.match(/(?:Lv\.?|레벨)(\d{1,3})/i)?.[1]||0);
    const enhance=Number(t.match(/(?:^|\n)\+(\d{1,2})(?!\d)/)?.[1]||0);
    return {issues,gear:{slot,set:sets[0]?.[0],main,subs,level,enhance}};
  }
  // Split horizontal OCR lines at card headers, then read each column top to bottom.
  function cards(data,cols=0,rows=1,width=1,height=1) {
    const words=(data.words||[]).filter(w=>w.text.trim()&&w.bbox);
    if(!words.length)return data.text?.trim().split(/\n(?=[^\n]*(?:무기|투구|갑옷|반지|목걸이|신발))/).filter(Boolean)||[];
    const anchors=words.filter(w=>new RegExp(names).test(w.text));
    const xs=[];
    for(const a of anchors.sort((a,b)=>a.bbox.x0-b.bbox.x0)){
      const x=a.bbox.x0;
      if(!xs.length||x-xs.at(-1)>Math.max(width*.065,4*(a.bbox.y1-a.bbox.y0)))xs.push(x);
    }
    const groups=new Map();
    for(const {text,bbox:b} of words){
      const x=(b.x0+b.x1)/2,y=(b.y0+b.y1)/2;
      const col=cols?Math.floor(x*cols/width):Math.max(0,xs.filter(v=>x>=v-width*.035).length-1);
      const key=col+':'+(cols?Math.floor(y*rows/height):0);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push({text,x,y,h:b.y1-b.y0});
    }
    const out=[];
    for(const group of groups.values()){
      let lines=[];
      for(const w of group.sort((a,b)=>a.y-b.y)){
        let line=lines.at(-1);
        if(!line||w.y-line.y>Math.max(4,w.h*.65))lines.push(line={y:w.y,words:[]});
        line.words.push(w);
      }
      let card=[];
      function flush(){
        const text=card.join('\n');
        if(parse(text).gear.main)out.push(text);
        card=[];
      }
      for(const line of lines){
        const s=line.words.sort((a,b)=>a.x-b.x).map(w=>w.text).join(' ');
        if(!cols&&new RegExp(names).test(compact(s))&&parse(card.join('\n')).gear.main)flush();
        card.push(s);
      }
      flush();
    }
    return out;
  }
  const pair=p=>p.type+'='+p.value;
  const key=g=>[g.slot,g.set,pair(g.main),...g.subs.map(pair).sort()].join('|');
  return {cards,parse,key};
})();
