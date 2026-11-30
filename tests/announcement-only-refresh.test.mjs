import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
for(const file of ['index.html','embed.html']){
 const html=await readFile(new URL('../public/'+file,import.meta.url),'utf8');
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 for(const script of scripts)new vm.Script(script);
 const app=scripts[0];
 assert.ok(!/setInterval\s*\(/.test(app),'no recurring result timer');
 assert.ok(!/visibilitychange/.test(app),'no focus-triggered network refresh');
 assert.ok(!/set(?:Interval|Timeout)\s*\(/.test(scripts.at(-1)),'counter has no recurring retry timer');
 const navigation=app.slice(app.indexOf('function navigate('),app.indexOf('function choose('));
 assert.ok(!navigation.includes('syncOfficialCounts()'),'county navigation does not fetch');
 assert.equal((app.match(/^syncOfficialCounts\(\);/gm)||[]).length,1,'one initial result load retained');
 assert.ok(!html.includes('每 30 秒'));
 assert.ok(html.includes('僅於中選會新公告或更正核實後更新'));
 assert.ok(html.includes('id="official-final-data"')&&html.includes('id="partySeats"'));
 console.log('PASS '+file+': no periodic/focus/navigation refresh; initial data and visitor display preserved');
}
