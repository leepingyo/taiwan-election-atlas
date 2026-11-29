import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const source=await readFile(new URL('../src/visitor-counter-client.js',import.meta.url),'utf8');
const ID='atlas-visitor-v1',REG='atlas-visitor-registered-v1',CACHE='atlas-visitor-cache-v2';
const UUID='00112233-4455-4677-8899-aabbccddeeff';
class Element{
 constructor(){this.children=[];this.dataset={};this.style={};this.textContent='';this.attrs={};}
 append(x){this.children.push(x);}
 set innerHTML(v){this.html=v;this.halves=[new Element(),new Element()];}
 querySelectorAll(selector){return selector==='.vc-half>span'?this.halves??[]:this.children.filter(x=>x.className?.includes('vc-flap'));}
 addEventListener(){}
 remove(){}
 setAttribute(k,v){this.attrs[k]=v;}
}
const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
function storage(map){return{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};}
async function run({map=new Map(),now=Date.parse('2026-11-29T12:00:00Z'),replies=[],denied=false,locks}={}){
 const root=new Element(),digits=new Element(),label=new Element(),calls=[];root.querySelector=s=>s==='.visitor-digits'?digits:label;
 class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
 const context={document:{getElementById:()=>root,createElement:()=>new Element()},localStorage:denied?{setItem(){throw Error('denied');}}:storage(map),Date:Clock,crypto:{randomUUID:()=>UUID},AbortSignal:{timeout:()=>undefined},navigator:{locks},fetch:async(url,options)=>{calls.push({url,...options});const r=replies.shift();if(r instanceof Error)throw r;if(!r)throw Error('unexpected network');return r;}};
 vm.runInNewContext(source,context);for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));
 return{root,digits,label,calls,map};
}
const map=new Map();let r=await run({map,replies:[response({count:123,registered:true,limited:false})]});
assert.equal(r.calls[0].method,'POST');assert.equal(JSON.parse(r.calls[0].body).id,UUID);assert.equal(map.get(REG),UUID);assert.equal(r.digits.children.length,6);assert.match(r.root.attrs['aria-label'],/123/);
r=await run({map});assert.equal(r.calls.length,0,'refresh within 15 minutes is entirely local');
r=await run({map,now:Date.parse('2026-11-29T12:16Z'),replies:[response({count:124})]});assert.equal(r.calls.length,1);assert.equal(r.calls[0].method,'GET');
const limited=new Map();r=await run({map:limited,replies:[response({count:5000,registered:false,limited:true})]});assert.equal(limited.has(REG),false);assert.equal(JSON.parse(limited.get(CACHE)).nextAttemptAt,Date.parse('2026-11-30T00:00Z'));assert.equal(r.label.textContent,'訪客數暫停更新');
r=await run({map:limited,now:Date.parse('2026-11-29T23:59Z')});assert.equal(r.calls.length,0);
r=await run({map:limited,now:Date.parse('2026-11-30T00:01Z'),replies:[response({count:5001,registered:true,limited:false})]});assert.equal(r.calls[0].method,'POST');assert.equal(limited.get(REG),UUID);
for(const status of [429,503]){r=await run({replies:[response({},status),response({count:4321,updatedAt:'2026-11-28T13:00Z'})]});assert.equal(r.calls[1].url.endsWith('/data/visitors.json'),true);assert.equal(r.label.textContent,'最近統計訪客');assert.equal(r.root.dataset.updatedAt,'2026-11-28T13:00:00.000Z');assert.match(r.root.attrs['aria-label'],/4,321/);}
r=await run({denied:true,replies:[response({count:90})]});assert.equal(r.calls[0].method,'GET','denied localStorage must never POST');
const old=new Map([[CACHE,JSON.stringify({count:88,updatedAt:'2026-11-28T12:00Z',nextAttemptAt:0})]]);r=await run({map:old,replies:[new Error('offline'),new Error('offline')]});assert.match(r.root.attrs['aria-label'],/88/);assert.equal(r.label.textContent,'最近統計訪客');
r=await run({replies:[new Error('offline'),new Error('offline')]});assert.equal(r.label.textContent,'訪客統計暫時無法取得');assert.equal(r.digits.children[0].halves[0].textContent,'','never invent zero when no observation exists');
// A shared lock serializes requests and lets the second tab observe the first cache write.
let queue=Promise.resolve();const locks={request:(name,fn)=>queue=queue.then(fn)};const shared=new Map();
const tabs=await Promise.all([run({map:shared,locks,replies:[response({count:77,registered:true})]}),run({map:shared,locks,replies:[]})]);assert.equal(tabs.reduce((n,x)=>n+x.calls.length,0),1);
console.log('PASS first POST, 15-minute zero-network refresh, registered GET, UTC limited retry, 429/503 static fallback, local fallback, denied storage, no invented zero, cross-tab lock, six digits');
