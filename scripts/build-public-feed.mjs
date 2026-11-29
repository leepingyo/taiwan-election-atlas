import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseCandidateTable,parseOfficialResultMetadata,parseReferendumTable,parseReferendumElectorate,parseProgress,parseStage} from '../src/cec-live-adapter.js';
const dir='public/data',raw='.cache/cec-public-feed-raw-2026',portal='https://vote.cec.gov.tw/home/zh-TW/',base='https://vote.cec.gov.tw/2026-local/zh-TW/indexP.html';
await mkdir(raw,{recursive:true});
const snapshot=JSON.parse(await readFile(dir+'/cec-final-2026.json','utf8')),config=JSON.parse(await readFile(dir+'/cec-live-config.json','utf8'));
if(!snapshot.complete||!snapshot.countingComplete||snapshot.officialStage!=='final')throw Error('A complete verified final snapshot is required');
const targets=config.targets.filter(t=>t.kind==='mayorByTown');if(targets.length!==368)throw Error('Expected 368 mayor-by-town tables');
const offline=process.argv.includes('--from-archive');
async function get(url,file){if(offline)return readFile(raw+'/'+file,'utf8');const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error(url+' HTTP '+response.status);const text=await response.text();await writeFile(raw+'/'+file,text);return text;}
const local=await get(base,'local.html');if(parseStage(local)!=='final')throw Error('Official local entry is not final');
const feed=structuredClone(snapshot),results={},sources=[],missing=[];
const checkedAt=offline?JSON.parse(await readFile(raw+'/capture.json','utf8')).checkedAt:new Date().toISOString();
if(!offline)await writeFile(raw+'/capture.json',JSON.stringify({checkedAt}));
for(let start=0;start<targets.length;start+=6){await Promise.all(targets.slice(start,start+6).map(async t=>{try{
const url=new URL(t.path,base).href,html=await get(url,t.path.replaceAll('/','_')),rows=parseCandidateTable(html,{...t,names:snapshot.results[t.county].mayor.map(r=>r[0])}),metadata={...parseOfficialResultMetadata(html),sourceUrl:url,checkedAt,sha256:createHash('sha256').update(html).digest('hex')};
if(!metadata.countingComplete)throw Error('Counting incomplete '+t.county+t.id);
(results[t.county]||={})[t.id]=rows;sources.push({county:t.county,kind:'mayorByTown',id:t.id,...metadata});
}catch(error){missing.push({county:t.county,id:t.id,error:error.message});}}));console.log('Town tables '+Math.min(start+6,targets.length)+'/368');}
if(missing.length){await writeFile(raw+'/errors.json',JSON.stringify(missing,null,2));throw Error('Incomplete official tables: '+JSON.stringify(missing));}
const reconciliation=[];
for(const [county,c] of Object.entries(snapshot.results))for(const [name,party,votes] of c.mayor){const total=Object.values(results[county]||{}).reduce((n,rows)=>n+(rows.find(r=>r[0]===name)?.[2]||0),0);if(total!==votes)reconciliation.push({county,name,countyVotes:votes,townVotes:total});}
if(reconciliation.length){await writeFile(raw+'/reconciliation-errors.json',JSON.stringify(reconciliation,null,2));throw Error('Official town totals disagree with county table: '+JSON.stringify(reconciliation));}
const refIndex='https://vote.cec.gov.tw/2026-ref/zh-TW/indexP.html';if(parseStage(await get(refIndex,'referendum-index.html'))!=='final')throw Error('Official referendum entry is not final');
const refUrl=new URL('F1/00000000000000000.html',refIndex).href,refHtml=await get(refUrl,'referendum-final.html');
const referendum={...parseReferendumTable(refHtml),electorate:parseReferendumElectorate(refHtml),progress:parseProgress(refHtml),sourceUrl:refUrl,checkedAt,sourceDataTime:parseOfficialResultMetadata(refHtml).sourceDataTime};
if(!Number.isSafeInteger(referendum.electorate)||referendum.electorate<=0||referendum.support+referendum.oppose>referendum.electorate||referendum.progress?.completed!==referendum.progress?.total||!(referendum.progress?.total>0))throw Error('Unverified referendum final totals');
for(const [county,towns] of Object.entries(results)){feed.results[county].mayorByTown=towns;feed.resultMetadata[county].mayorByTown={};}
for(const source of sources)feed.resultMetadata[source.county].mayorByTown[source.id]=source;
feed.sources.push(...sources,{kind:'referendum',id:22,sourceUrl:refUrl,checkedAt,sha256:createHash('sha256').update(refHtml).digest('hex')});
feed.referendum=referendum;feed.scope='national:all';feed.status='final_results';feed.snapshot=true;feed.staticFeed=true;feed.updatedAt=checkedAt;feed.currentDataTime={local:[...new Set(sources.map(x=>x.sourceDataTime))],referendum:referendum.sourceDataTime};
feed.coverage.mayorByTown={expected:368,verified:sources.length,missing:[],countingComplete:sources.length,reconciledCandidates:Object.values(snapshot.results).reduce((n,c)=>n+c.mayor.length,0),reconciliation:'all_candidate_town_sums_equal_county_totals'};
feed.coverage.referendum={expected:1,verified:1,countingComplete:1,missing:[]};
const towns={schemaVersion:1,electionYear:2026,source:snapshot.source,sourceUrl:portal,updatedAt:checkedAt,status:'final_results',officialStage:'final',announcement:snapshot.announcement,coverage:feed.coverage.mayorByTown,results:Object.fromEntries(Object.entries(results).map(([county,towns])=>[county,{mayorByTown:towns}])),sources};
for(const [file,data] of [['cec-mayor-by-town-2026.json',towns],['cec-public-feed-2026.json',feed]]){await writeFile(dir+'/'+file+'.tmp',JSON.stringify(data));await rename(dir+'/'+file+'.tmp',dir+'/'+file);}
console.log(JSON.stringify({files:['cec-mayor-by-town-2026.json','cec-public-feed-2026.json'],coverage:feed.coverage,referendum,announcement:feed.announcement}));
