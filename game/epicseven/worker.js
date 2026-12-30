importScripts("core.js");
const {SLOTS,SETS,vector,rawGear,roundStats,score,setBonuses}=E7;
const LIMIT=3000000,BEAM=900;
self.onmessage=({data:d})=>{
try{
const {base,bonuses,groups,targets,required}=d;const lists=groups.map(g=>g.map(item=>({item,v:vector(base,rawGear(item))})));const product=lists.reduce((a,b)=>a*b.length,1);
let req={};for(const k of required.filter(Boolean)){req[k]=(req[k]||0)+1}
let visited=0,valid=0,matched=0,top=[],last=0;
let setKeys=Object.keys(SETS),setIndex=Object.fromEntries(setKeys.map((k,i)=>[k,i]));
let bonusVectors=setKeys.map(k=>{let s=SETS[k];return s[2]?vector(base,[{type:s[2],value:s[3]}]):Array(9).fill(0)});
let requiredI=Object.entries(req).map(([k,n])=>[setIndex[k],n*SETS[k][0]]);
let initial=base.map((x,i)=>x+bonuses[i]);let haveRequirements=c=>requiredI.every(([i,n])=>c[i]>=n);
const cmp=(a,b)=>a.loss-b.loss||b.matched-a.matched||b.dev-a.dev;
function report(total,phase){const now=Date.now();if(now-last>250){last=now;postMessage({type:"progress",visited,total,phase,matched});}}
function accept(sum,c,items){visited++;if(!haveRequirements(c))return;valid++;let result=roundStats(sum),s=score(result,targets);if(s.loss<1e-9)matched++;if(top.length>=10&&cmp(s,top.at(-1))>=0)return;let active=[];for(let i=0;i<c.length;i++){let n=Math.floor(c[i]/SETS[setKeys[i]][0]);if(n&&setKeys[i]!=="none")active.push({key:setKeys[i],count:n})}top.push({...s,stats:result,items:[...items],active});top.sort(cmp);if(top.length>10)top.pop()}
function update(sum,c,g,sign){let si=setIndex[g.item.set]??setIndex.none;let before=c[si];let after=before+sign;c[si]=after;let delta=Math.floor(after/SETS[setKeys[si]][0])-Math.floor(before/SETS[setKeys[si]][0]);let vo=bonusVectors[si];for(let k=0;k<9;k++)sum[k]+=sign*g.v[k]+delta*vo[k];}
if(product<=LIMIT){let nums=Array(setKeys.length).fill(0),sum=[...initial],items=[];function dfs(depth){if(depth===6){accept(sum,nums,items);if(visited%5000===0)report(product,"전수 탐색");return}for(const g of lists[depth]){update(sum,nums,g,1);items.push(g.item);dfs(depth+1);items.pop();update(sum,nums,g,-1)}}dfs(0);postMessage({type:"done",exact:true,product,visited,valid,matched,top});return}
let states=[{sum:[...initial],c:Array(setKeys.length).fill(0),items:[],key:0}];let approxVisited=0;let upper=Array(7),lower=Array(7);upper[6]=Array(9).fill(0);lower[6]=Array(9).fill(0);for(let i=5;i>=0;i--){upper[i]=upper[i+1].map((v,k)=>v+Math.max(...lists[i].map(g=>g.v[k])));lower[i]=lower[i+1].map((v,k)=>v+Math.min(...lists[i].map(g=>g.v[k])))}
function heuristic(sum,c,depth){let remaining=6-depth;if(requiredI.some(([i,n])=>c[i]+remaining<n))return Infinity;let h=0;for(let i=0;i<9;i++){let t=targets[i];if(!t||t.min==null&&t.max==null)continue;let w=t.weight||1;let future=remaining?(upper[depth][i]+lower[depth][i])/2:0;let estimate=sum[i]+future;if(t.min!=null)h+=w*Math.max(0,t.min-estimate)/Math.max(t.min,1);if(t.max!=null)h+=w*Math.max(0,estimate-t.max)/Math.max(t.max,1);}for(let [i,n] of requiredI)h+=Math.max(0,n-c[i])*.035;return h}
for(let depth=0;depth<6;depth++){let next=[];for(let state of states){for(let g of lists[depth]){let sum=[...state.sum],c=[...state.c];update(sum,c,g,1);let items=[...state.items,g.item];approxVisited++;if(depth===5){accept(sum,c,items);continue}let key=heuristic(sum,c,depth+1);if(Number.isFinite(key)){next.push({sum,c,items,key});if(next.length>=BEAM*4){next.sort((a,b)=>a.key-b.key);next.length=BEAM*2}}}if(approxVisited%1000<lists[depth].length)report(product,"근사 탐색 "+(depth+1)+"/6")}
if(depth<5){next.sort((a,b)=>a.key-b.key);states=next.slice(0,BEAM);}
postMessage({type:"progress",visited:approxVisited,total:product,phase:"근사 탐색 "+(depth+1)+"/6",fraction:(depth+1)/6,matched});
}
postMessage({type:"done",exact:false,product,visited:approxVisited,valid,matched,top});
}catch(err){postMessage({type:"error",message:err.message})}
};
