import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {countSeats,normalizeParty,summarizeFinalSnapshot} from '../src/party-seat-summary.mjs';
const snapshot=JSON.parse(await readFile(new URL('../public/data/cec-final-2026.json',import.meta.url),'utf8'));
const baseline=JSON.parse(await readFile(new URL('../public/data/party-seats-2022.json',import.meta.url),'utf8'));
const p=summarizeFinalSnapshot(snapshot,baseline);
assert.equal(normalizeParty('臺灣民眾黨'),normalizeParty('台灣民眾黨'));assert.equal(normalizeParty('台聯黨'),normalizeParty('台灣團結聯盟'));
assert.equal(countSeats({one:[['甲','中國國民黨',10000,false],['乙','民主進步黨',10,true],['丙','無黨籍',0,'true']]}).totalSeats,1);
for(const [kind,now,before] of [['mayor',22,22],['council',919,910],['townMayor',198,198]]){
 const g=p.national[kind];assert.equal(g.totalSeats,now);assert.equal(g.parties.reduce((n,r)=>n+r.previous,0),before);assert.equal(g.parties.reduce((n,r)=>n+r.change,0),now-before);
 assert.equal(Object.values(p.counties).reduce((n,c)=>n+c[kind].totalSeats,0),now);
}
const partial=structuredClone(snapshot);partial.coverage.council.verified--;partial.coverage.council.missing=['未取得選區'];
assert.ok(summarizeFinalSnapshot(partial,baseline).national.council.parties.every(r=>r.change===null));
console.log('PASS party seats: official flags only, 22/919/198 totals, 2022 baseline 22/910/198, alias matching, county sums and incomplete-data protection');
