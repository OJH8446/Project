"use strict";
(() => {
  const modal=$("live"), video=$("liveVideo"), list=$("liveList");
  const cols=$("liveCols"),rows=$("liveRows"),msg=$("liveMsg");
  const start=$("liveStart"),stop=$("liveStop"),retry=$("liveRetry");
  const candidates=[],seen=new Set();
  let current=null;
  const say=text=>msg.textContent=text;
  for(let i=1;i<=8;i++){
    cols.add(new Option(i+"열",i));
    rows.add(new Option(i+"행",i));
  }
  function validate(){
    const known=new Set(inventory.map(GearScan.key));
    let count=0;
    for(const c of candidates){
      let {gear:g,issues}=GearScan.parse(c.text.value);
      if(g.slot&&g.main&&!mainTypes[g.slot]?.includes(g.main.type))issues.push("주 옵션");
      c.gear=g;
      c.box.disabled=!!issues.length;
      if(issues.length){
        c.box.checked=false;
        c.title.textContent="수정 필요";
        c.detail.textContent=issues.join(" · ")+" 확인";
        continue;
      }
      const id=GearScan.key(g);
      c.duplicate=known.has(id);
      known.add(id);
      c.title.textContent=gearLabel(g)+(c.duplicate?" · 중복 후보":"");
      c.detail.textContent="주 "+pairLabel(g.main)+" / 부 "+(g.subs.map(pairLabel).join(" · ")||"미인식")+
        " / Lv."+(g.level||"?")+" · +"+(g.enhance||"?");
      if(c.box.checked)count++;
    }
    $("liveCount").textContent=candidates.length;
    $("liveSave").textContent=count+"개 등록";
    $("liveSave").disabled=!count;
  }
  function add(text){
    const article=document.createElement("article");
    article.innerHTML='<label><input type="checkbox"><span></span></label><p></p><textarea rows="5" aria-label="장비 인식 원문"></textarea><button class="subtle">후보 삭제</button>';
    const q=s=>article.querySelector(s);
    const c={article,box:q("input"),title:q("span"),detail:q("p"),text:q("textarea")};
    c.text.value=text;
    c.text.oninput=()=>{c.box.checked=false;validate()};
    c.box.onchange=validate;
    q("button").onclick=()=>{candidates.splice(candidates.indexOf(c),1);article.remove();validate()};
    list.append(article);
    candidates.push(c);
  }
  $("liveAll").onclick=()=>{
    for(const c of candidates)c.box.checked=!c.box.disabled&&!c.duplicate;
    validate();
  };
  $("liveSave").onclick=()=>{
    validate();
    const selected=candidates.filter(c=>c.box.checked&&!c.box.disabled);
    if(!selected.length)return;
    if(selected.some(c=>c.duplicate)&&!confirm("같은 수치의 장비가 있습니다. 별도 장비로 추가할까요?"))return;
    for(const c of selected){
      inventory.push(parseGear({...c.gear,id:crypto.randomUUID()}));
      candidates.splice(candidates.indexOf(c),1);
      c.article.remove();
    }
    refresh();validate();say(selected.length+"개를 내 장비에 추가했습니다.");
  };
  function end(message){
    const s=current;
    current=null;
    if(s){
      clearTimeout(s.timer);
      s.stream?.getTracks().forEach(t=>t.stop());
      s.worker?.terminate();
    }
    video.srcObject=null;
    video.hidden=true;
    start.disabled=false;
    stop.disabled=retry.disabled=true;
    say(message);
  }
  function reset(){
    if(!current)return;
    current.version++;
    current.last=current.previous=null;
    seen.clear();
    say("새 설정으로 다시 읽습니다.");
  }
  cols.onchange=()=>{rows.disabled=cols.value==="0";reset()};
  rows.onchange=retry.onclick=reset;
  stop.onclick=()=>end("공유를 중지했습니다. 남은 후보를 확인하세요.");
  $("openLive").onclick=()=>{
    validate();
    say(navigator.mediaDevices?.getDisplayMedia?"게임 창을 선택하면 변경된 화면을 자동으로 읽습니다.":"화면 공유를 사용할 수 없습니다. PC의 HTTPS 페이지에서 열거나 이미지 업로드를 이용하세요.");
    start.disabled=!navigator.mediaDevices?.getDisplayMedia;
    modal.showModal();
  };
  $("liveClose").onclick=()=>modal.close();
  modal.onclose=()=>{
    end("공유 종료");
    list.replaceChildren();candidates.length=0;seen.clear();
  };
  window.addEventListener("pagehide",()=>end("공유 종료"));
  function changed(a,b){
    if(!b)return true;
    let n=0;
    for(let i=0;i<a.length;i+=4){
      if(Math.abs(a[i+1]-b[i+1])>22&&++n>=8)return true;
    }
    return false;
  }
  async function tick(s){
    if(current!==s)return;
    const version=s.version;
    try{
      if(video.readyState<2)return;
      const ctx=s.small.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(video,0,0,240,135);
      const sample=ctx.getImageData(0,0,240,135).data;
      const stable=!changed(sample,s.previous);
      s.previous=sample;
      if(!stable||!changed(sample,s.last))return;
      s.last=sample;
      const frame=document.createElement("canvas");
      const scale=Math.min(1,2560/video.videoWidth);
      frame.width=Math.round(video.videoWidth*scale);
      frame.height=Math.round(video.videoHeight*scale);
      frame.getContext("2d").drawImage(video,0,0,frame.width,frame.height);
      say("화면 분석 중… 완료될 때까지 잠시 기다려 주세요.");
      const {data}=await s.worker.recognize(frame);
      if(current!==s||version!==s.version)return;
      const cards=GearScan.cards(data,+cols.value,+rows.value,frame.width,frame.height);
      let count=0;
      const occurrence=new Map();
      for(const text of cards){
        const {gear,issues}=GearScan.parse(text);
        const signature=issues.length?text:GearScan.key(gear);
        const n=(occurrence.get(signature)||0)+1;
        occurrence.set(signature,n);
        const id=signature+"#"+n;
        if(seen.has(id))continue;
        seen.add(id);add(text);count++;
      }
      validate();
      say(cards.length?"이번 화면 "+cards.length+"개 감지 · 새 후보 "+count+"개. 다음 장비를 보여 주세요.":"옵션을 찾지 못했습니다. 상세 화면을 확대하거나 화면 분할을 조정하세요.");
    }catch(e){
      if(current===s)end("인식 중지 · "+e.message);
    }finally{
      if(current===s)s.timer=setTimeout(()=>tick(s),650);
    }
  }
  start.onclick=async()=>{
    if(current)return;
    const s=current={small:document.createElement("canvas"),version:0};
    s.small.width=240;s.small.height=135;
    start.disabled=true;stop.disabled=false;
    say("공유할 게임 창을 선택하세요.");
    try{
      const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
      if(current!==s){stream.getTracks().forEach(t=>t.stop());return}
      s.stream=stream;
      stream.getVideoTracks()[0].onended=()=>{if(current===s)end("화면 공유가 종료되었습니다.")};
      video.srcObject=stream;video.hidden=false;
      await video.play();
      if(current!==s)return;
      say("한국어 인식 엔진 준비 중… 최초 실행 시 다운로드가 필요합니다.");
      const T=await loadOCR();
      if(current!==s)return;
      const worker=await T.createWorker("kor+eng",1,{errorHandler:e=>{
        if(current===s)end("인식 엔진을 실행할 수 없습니다. 네트워크를 확인하세요.");
      }});
      if(current!==s){worker.terminate();return}
      s.worker=worker;
      await worker.setParameters({tessedit_pageseg_mode:"11"});
      if(current!==s)return;
      retry.disabled=false;
      tick(s);
    }catch(e){
      if(current===s)end(e.name==="NotAllowedError"?"공유가 취소되었거나 허용되지 않았습니다.":"공유 시작 실패 · "+e.message);
    }
  };
})();
