(function(){
 'use strict';
 const root=document.getElementById('visitorCounter');if(!root)return;
 const digits=root.querySelector('.visitor-digits'),label=root.querySelector('.visitor-label');
 const origin=root.dataset.apiOrigin||'https://taiwan-election-atlas.pages.dev';
 const ID='atlas-visitor-v1',REGISTERED='atlas-visitor-registered-v1',CACHE='atlas-visitor-cache-v2',TTL=15*60*1000;
 let shown='      ',storage;
 try{storage=localStorage;const probe='atlas-visitor-storage-probe';storage.setItem(probe,'1');storage.removeItem(probe);}catch{storage=null;}
 const get=k=>{try{return storage?.getItem(k)??null;}catch{return null;}};
 const put=(k,v)=>{try{if(!storage)return false;storage.setItem(k,v);return true;}catch{return false;}};
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 const date=s=>{const n=Date.parse(s);return Number.isFinite(n)?new Date(n).toISOString():null;};
 const read=()=>{try{const c=JSON.parse(get(CACHE));return c&&Number.isFinite(c.nextAttemptAt)?c:null;}catch{return null;}};
 const midnight=now=>{const d=new Date(now);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1);};
 for(let i=0;i<6;i++){
  const cell=document.createElement('span');cell.className='visitor-digit';
  cell.innerHTML='<span class="vc-half vc-top"><span> </span></span><span class="vc-half vc-bottom"><span> </span></span>';digits.append(cell);
 }
 function paint(count,{updatedAt,limited=false,recent=false}={}){
  if(!valid(count))return;
  const next=String(Math.min(count,999999)).padStart(6,'0');
  const title=limited?'訪客數暫停更新':recent?'最近統計訪客':'累計訪客';
  const time=date(updatedAt);const timeLabel=time?'（'+new Date(time).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})+'）':'';
  label.textContent=title+(count>999999?' 999999+':'');
  root.setAttribute('aria-label',title+' '+count.toLocaleString('zh-TW')+' 人'+timeLabel);
  root.title=title+' '+count.toLocaleString('zh-TW')+' 人'+timeLabel+'。同一瀏覽器以匿名識別碼去重；清除儲存資料或不同瀏覽器可能再次計數。'+(limited?'下次嘗試為台灣時間08:00後。':'');
  if(time)root.dataset.updatedAt=time;
  [...digits.children].forEach((cell,i)=>{
   if(shown[i]===next[i])return;
   cell.querySelectorAll('.vc-flap').forEach(f=>f.remove());
   cell.querySelectorAll('.vc-half>span').forEach(s=>s.textContent=next[i]);
   for(const [kind,value]of [['vc-top',shown[i]],['vc-bottom',next[i]]]){
    const flap=document.createElement('span');flap.className='vc-half vc-flap '+kind;
    const text=document.createElement('span');text.textContent=value;flap.append(text);
    flap.style.animationDelay=(i*45+(kind==='vc-bottom'?140:0))+'ms';cell.append(flap);
    flap.addEventListener('animationend',()=>flap.remove(),{once:true});
   }
  });shown=next;
 }
 async function json(url,options={}){
  const response=await fetch(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000),...options});
  if(!response.ok)throw Error('Visitor counter '+response.status);
  const data=await response.json();if(!valid(data.count))throw Error('Invalid visitor count');return data;
 }
 async function start(){
  const now=Date.now(),cached=read();
  if(valid(cached?.count))paint(cached.count,{...cached,recent:cached.recent||cached.nextAttemptAt<=now});
  if(cached?.nextAttemptAt>now){
   if(!valid(cached.count)){label.textContent='訪客統計暫時無法取得';root.setAttribute('aria-label','訪客統計暫時無法取得');}
   return;
  }
  let id=get(ID);
  if(!id&&storage){try{const fresh=crypto.randomUUID();if(put(ID,fresh))id=fresh;}catch{}}
  const register=Boolean(id&&get(REGISTERED)!==id);
  try{
   const options=register?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}:{method:'GET'};
   const data=await json(origin+'/api/visitors',options);
   if(register&&data.registered===true)put(REGISTERED,id);
   const result={count:data.count,updatedAt:date(data.updatedAt??data.countedAt)||new Date(now).toISOString(),nextAttemptAt:data.limited===true?midnight(now):now+TTL,limited:data.limited===true,recent:false};
   put(CACHE,JSON.stringify(result));paint(result.count,result);
  }catch{
   let fallback=valid(cached?.count)?{...cached}:null;
   try{
    const data=await json(origin+'/data/visitors.json');const updatedAt=date(data.updatedAt??data.countedAt);
    // A static snapshot must have a real observation timestamp; never date it as "now".
    if(updatedAt&&(!fallback||Date.parse(updatedAt)>=Date.parse(fallback.updatedAt||0)))fallback={count:data.count,updatedAt};
   }catch{}
   const result={...(fallback??{}),nextAttemptAt:now+TTL,limited:false,recent:true};put(CACHE,JSON.stringify(result));
   if(fallback)paint(result.count,result);
   else{label.textContent='訪客統計暫時無法取得';root.title='尚無可用的已統計訪客數';root.setAttribute('aria-label','訪客統計暫時無法取得');}
  }
 }
 // Re-read cache while holding the shared origin lock; waiting tabs make no request.
 if(navigator.locks?.request)navigator.locks.request('atlas-visitor',start).catch(()=>{});else start();
})();
