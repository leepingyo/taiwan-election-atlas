/** Strict official-election seat counting. Does not infer election from votes/rank. */
export function normalizeParty(value){
 const p=String(value??'').normalize('NFKC').replace(/\s+/g,'').trim();
 const aliases={'台灣民眾黨':'台灣民眾黨','臺灣民眾黨':'台灣民眾黨','台灣基進':'台灣基進','臺灣基進':'台灣基進','無':'無黨籍','無黨籍及未經政黨推薦':'無黨籍','無黨籍及未經政黨推薦者':'無黨籍'};
 Object.assign(aliases,{'台聯黨':'台灣團結聯盟','臺灣團結聯盟':'台灣團結聯盟','台灣綠黨':'綠黨','臺灣綠黨':'綠黨'});
 return aliases[p]??(p||'未提供政黨');
}
export function countSeats(areas={}){
 if(Array.isArray(areas))areas={all:areas};
 const counts=new Map();let totalSeats=0;
 for(const value of Object.values(areas)){const tuples=Array.isArray(value)?value:value?.results??[];for(const r of tuples){if(!Array.isArray(r)||r[3]!==true)continue;const party=normalizeParty(r[1]);counts.set(party,(counts.get(party)??0)+1);totalSeats++;}}
 return {parties:[...counts].map(([party,seats])=>({party,seats})).sort((a,b)=>b.seats-a.seats||a.party.localeCompare(b.party,'zh-Hant')),totalSeats};
}
function state(coverage){if(typeof coverage==='boolean')return {complete:coverage};return {complete:coverage?.complete===true,...coverage};}
function comparison(current,previous,coverage,baselineCoverage){
 const c=state(coverage),b=state(baselineCoverage),counts=countSeats(current),prior=previous?.parties??[],keys=new Set([...counts.parties,...prior].map(x=>normalizeParty(x.party)));
 const parties=[...keys].map(party=>{const seats=counts.parties.find(x=>x.party===party)?.seats??0;const previousSeats=prior.find(x=>normalizeParty(x.party)===party)?.seats??0;return {party,seats,previous:b.complete?previousSeats:null,change:c.complete&&b.complete?seats-previousSeats:null};}).sort((a,b)=>b.seats-a.seats||a.party.localeCompare(b.party,'zh-Hant'));
 return {...counts,parties,...c,baselineComplete:b.complete};
}
/** results[county][kind][area] = tuple[] or {results: tuple[]}.
 * coverage[county][kind] = {complete,expected,verified,missing} or boolean.
 * An omitted flag is incomplete. All party changes remain null until both sides complete.
 */
export function summarizeElection({results,coverage={},baseline=null,electionYear=2026,updatedAt=new Date().toISOString()}){
 const kinds=['mayor','council','townMayor'],countyNames=[...new Set([...Object.keys(results??{}),...Object.keys(baseline?.counties??{})])],counties={},national={};
 for(const county of countyNames){counties[county]={};for(const k of kinds)counties[county][k]=comparison(results?.[county]?.[k]??{},baseline?.counties?.[county]?.[k],coverage?.[county]?.[k],baseline?.counties?.[county]?.[k]?.complete);}
 for(const k of kinds){const areas={};for(const c of countyNames){const r=results?.[c]?.[k]??{};for(const [a,v]of Object.entries(Array.isArray(r)?{all:r}:r))areas[`${c}/${a}`]=v;}
 const merged={complete:countyNames.length>0&&countyNames.every(c=>counties[c][k].complete),expected:[],verified:[],missing:[]};
 for(const c of countyNames){const s=state(coverage?.[c]?.[k]);for(const field of ['expected','verified','missing'])merged[field].push(...(s[field]??[]).map(x=>`${c}/${x}`));}
 national[k]=comparison(areas,baseline?.national?.[k],merged,baseline?.national?.[k]?.complete);
 }
 return {schemaVersion:1,electionYear,baselineYear:baseline?.electionYear??null,updatedAt,national,counties};
}
/** Adapter for cec-final-2026.json. A globally incomplete category is conservatively
 * incomplete in every applicable county until the caller supplies finer coverage. */
export function summarizeFinalSnapshot(snapshot,baseline){
 const coverage={};
 for(const c of Object.keys(baseline.counties)){
  coverage[c]={};for(const k of ['mayor','council','townMayor']){
   const applicable=k!=='townMayor'||c.endsWith('縣'),r=snapshot.results?.[c]?.[k],g=snapshot.coverage?.[k],areas=Array.isArray(r)?['all']:Object.keys(r??{});
   coverage[c][k]={complete:!applicable||(g?.expected===g?.verified&&(g?.missing?.length??0)===0&&areas.length>0),verified:areas,missing:applicable&&areas.length===0?[c]:[]};
  }
 }
 const out=summarizeElection({results:snapshot.results,coverage,baseline,electionYear:snapshot.electionYear,updatedAt:snapshot.updatedAt});
 out.sources=snapshot.sources;out.baselineSources=baseline.sources;out.sourceUrl=snapshot.sourceUrl;out.officialStage=snapshot.officialStage;
 for(const k of ['mayor','council','townMayor']){out.national[k].coverage=snapshot.coverage[k];out.national[k].note=out.national[k].complete?'依中選會本次選舉當選註記統計；比較2022該次選舉推薦政黨。':'資料尚有缺漏；席次僅為已確認當選數，增減暫不計算。';}
 return out;
}
