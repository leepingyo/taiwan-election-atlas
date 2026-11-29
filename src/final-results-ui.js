let finalElectionSnapshot=null,partySeatData=null,partySeatBaseline=null,partySeatKind='mayor';
const hasFinalOfficialMayor = c => Boolean(finalElectionSnapshot?.results?.[c]?.mayor);
function installFinalElectionSnapshot(p){
  if(!p||p.schemaVersion!==1||p.electionYear!==2026||p.status!=='final_results'||p.officialStage!=='final'||!validResults(p.results)||!Number.isFinite(Date.parse(p.updatedAt)))return false;
  if(finalElectionSnapshot&&Date.parse(p.updatedAt)<=Date.parse(finalElectionSnapshot.updatedAt))return true;
  for(const [c,e] of Object.entries(p.results)){
    const current=liveResults[c]||={};
    for(const [k,v] of Object.entries(e))current[k]=Array.isArray(v)?v:{...current[k],...v};
  }
  finalElectionSnapshot=p;
  const progressEntries=Object.entries(p.resultMetadata||{}).map(([c,m])=>[c,m.mayor?.['0']?.progress||m.mayor?.county?.progress]).filter(([,v])=>v);
  if(progressEntries.length===22){officialProgressByCounty=Object.fromEntries(progressEntries);const completed=progressEntries.reduce((n,[,v])=>n+v.completed,0),total=progressEntries.reduce((n,[,v])=>n+v.total,0);officialNationalProgress={completed,total,percent:100*completed/total};}
  if(p.councilMetadata)for(const [c,m] of Object.entries(p.councilMetadata))if(data[c])liveCouncilMetadata[c]={...liveCouncilMetadata[c],...m};
  officialCountingStage=p.status==='final_results'?'final':officialCountingStage;
  officialFeedMessage='已載入中選會計票結果；取得時間 '+new Date(p.updatedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'});
  return true;
}
function finalResultsNotice(){
  if(!finalElectionSnapshot)return '';
  const a=finalElectionSnapshot.announcement;
  const confirmed=a?.status==='published';
  const url=safeSourceUrl(a?.sourceUrl);
  return '<p class="note final-results-notice">'+(confirmed?'正式當選公告已發布。':'目前顯示中選會計票完成資料與官方當選註記；正式當選公告尚未核實發布。')+(url?' <a href="'+escape(url)+'" target="_blank" rel="noopener">公告來源 ↗</a>':'')+'</p>';
}
function specialCaseNotes(c,kind,id=''){
  const notes=(electionSpecialCases||[]).filter(n=>n.county===c&&n.kind===kind&&(n.district?n.district===id:!id));
  const byKind=finalElectionSnapshot?.resultMetadata?.[c]?.[kind];
  const metadata=kind==='council'?liveCouncilMetadata[c]?.[id]:byKind?.[id||'0']||byKind?.county;
  const officialNotes=(metadata?.specialNotes||[]).filter(n=>typeof n==='string'||(n&&typeof n.note==='string')).map(n=>typeof n==='string'?n:(n.name?n.name+'：':'')+n.note);
  return notes.map(n=>'<p class="note election-special-case"><b>特別註記：</b>'+escape(n.note)+' <a href="'+escape(n.sourceUrl)+'" target="_blank" rel="noopener">來源 ↗</a></p>').join('')+(officialNotes.length?'<p class="note election-special-case"><b>官方註記：</b>'+escape(officialNotes.join('；'))+'</p>':'');
}
function renderPartySeats(){
  const el=$('partySeats');if(!el)return;
  const names={mayor:'縣市首長',council:'縣市議員',townMayor:'鄉鎮市長'};
  const scope=county?partySeatData?.counties?.[county]:partySeatData?.national;
  const current=scope?.[partySeatKind];
  let html='<h3>各政黨席次與增減</h3><p class="fine">'+escape(county||'全國')+' · 2026 與 2022 該屆選舉結果比較</p><div class="tabs">'+Object.entries(names).map(([k,n])=>button(n,'data-seat-kind="'+k+'" aria-pressed="'+(partySeatKind===k)+'"')).join('')+'</div>';
  if(!partySeatData)html+='<p class="note">官方席次資料載入中。</p>';
  else if(!current||current.applicable===false||(current.complete===true&&current.totalSeats===0&&!current.parties?.length))html+='<p class="note">此範圍無本項民選職務。鄉鎮市長統計限六都之外的鄉、鎮、縣轄市。</p>';
  else{
    const parties=Array.isArray(current.parties)?current.parties:[];
    const comparable=current.complete===true&&current.baselineComplete===true;
    html+='<div class="party-seat-table-wrap"><table class="party-seat-table"><thead><tr><th>政黨</th><th>本屆</th><th>2022</th><th>增減</th></tr></thead><tbody>';
    for(const row of parties){
      if(typeof row.party!=='string'||!Number.isSafeInteger(row.seats)||row.seats<0)continue;
      const previous=Number.isSafeInteger(row.previous)&&row.previous>=0?row.previous:null;
      const delta=comparable&&previous!==null?row.seats-previous:null;
      html+='<tr><th>'+partyBadgeHtml(row.party)+escape(row.party)+'</th><td>'+fmt(row.seats)+'</td><td>'+(previous===null?'—':fmt(previous))+'</td><td class="'+(delta>0?'seat-gain':delta<0?'seat-loss':'')+'">'+(delta===null?'—':delta>0?'＋'+fmt(delta):delta<0?'－'+fmt(-delta):'0')+'</td></tr>';
    }
    const total=parties.reduce((n,p)=>n+p.seats,0),previousTotal=parties.every(p=>Number.isSafeInteger(p.previous))?parties.reduce((n,p)=>n+p.previous,0):null,deltaTotal=comparable&&previousTotal!==null?total-previousTotal:null;
    html+='<tr class="seat-total"><th>合計</th><td>'+fmt(total)+'</td><td>'+(previousTotal===null?'—':fmt(previousTotal))+'</td><td>'+(deltaTotal===null?'—':deltaTotal>0?'＋'+fmt(deltaTotal):deltaTotal<0?'－'+fmt(-deltaTotal):'0')+'</td></tr></tbody></table></div><p class="fine">僅統計中選會已標記當選者，不計暫時領先或自行宣布。'+(comparable?'增減採相同職務及範圍，對照 2022 選舉當選時黨籍。':'資料尚未齊全時，增減暫不判定；缺值不當作零席。')+'</p>';
    if(current.note)html+='<p class="fine">'+escape(current.note)+'</p>';
    html+='<p class="fine">席次資料時間：'+escape(new Date(partySeatData.updatedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}))+'</p>';
    if(safeSourceUrl(partySeatData.sourceUrl))html+='<a class="fine" href="'+escape(partySeatData.sourceUrl)+'" target="_blank" rel="noopener">資料來源：中選會 ↗</a>';
  }
  el.innerHTML=html;
  for(const b of el.querySelectorAll('[data-seat-kind]'))b.onclick=()=>{partySeatKind=b.dataset.seatKind;renderPartySeats();};
}
async function syncFinalResultsSummary(){
  const base='https://taiwan-election-atlas.pages.dev/data/';
  await Promise.allSettled([
    (async()=>{const r=await fetch(base+'cec-final-2026.json',{cache:'no-cache',signal:AbortSignal.timeout(12000)});if(r.ok)installFinalElectionSnapshot(await r.json());})(),
    (async()=>{const r=await fetch(base+'party-seats-2026.json',{cache:'no-cache',signal:AbortSignal.timeout(12000)});if(!r.ok)return;const p=await r.json();if(p.schemaVersion===1&&p.electionYear===2026&&p.baselineYear===2022&&p.national&&p.counties&&Number.isFinite(Date.parse(p.updatedAt))&&(!partySeatData||Date.parse(p.updatedAt)>=Date.parse(partySeatData.updatedAt)))partySeatData=p;})(),
    (async()=>{if(partySeatBaseline)return;const r=await fetch(base+'party-seats-2022.json',{signal:AbortSignal.timeout(12000)});if(r.ok){const p=await r.json();if(p.electionYear===2022)partySeatBaseline=p;}})()
  ]);
  render();renderPartySeats();
}
function bootstrapFinalResults(){
  try{const el=$('official-final-data');if(el)installFinalElectionSnapshot(JSON.parse(el.textContent));}catch{}
  try{const el=$('party-seat-data');if(el){const p=JSON.parse(el.textContent);if(p.electionYear===2026&&p.baselineYear===2022)partySeatData=p;}}catch{}
  try{const el=$('party-seat-baseline');if(el){const p=JSON.parse(el.textContent);if(p.electionYear===2022)partySeatBaseline=p;}}catch{}
}
function updateLivePartySeatSummary(payload){
  if(!finalElectionSnapshot||!partySeatBaseline||payload.status!=='final_results'||payload.stale||!Object.keys(payload.results||{}).length)return;
  const next=partySeatCalculator.summarizeFinalSnapshot({...finalElectionSnapshot,results:liveResults,updatedAt:payload.updatedAt},partySeatBaseline);
  next.partyAliasSources=partySeatData?.partyAliasSources;
  if(payload.partial)for(const group of Object.values(next.national))group.note+=' 部分來源暫未更新，保留上次驗證的當選名單。';
  partySeatData=next;
}
