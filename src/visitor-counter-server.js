export async function handleVisitors(request,env){
 const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':'*'};
 const reply=(payload,status=200)=>Response.json(payload,{status,headers});
 if(!['GET','POST'].includes(request.method))return reply({error:'Method not allowed'},405);
 if(!env.VISITORS)return reply({error:'Counter storage unavailable'},503);
 const cache=globalThis.caches?.default,cacheKey=new Request('https://taiwan-election-atlas.pages.dev/api/visitors');
 try{
  if(request.method==='GET'){
   const hit=await cache?.match(cacheKey);if(hit)return hit;
   const row=await env.VISITORS.prepare("SELECT total, COALESCE((SELECT additions FROM visitor_daily_budget WHERE day=date('now')),0)>=5000 AS limited FROM visitor_counter WHERE id=1").first();
   const response=reply({count:row.total,limited:!!row.limited,updatedAt:new Date().toISOString()});
   response.headers.set('Cache-Control','public, max-age=300');
   if(cache)try{await cache.put(cacheKey,response.clone());}catch{}
   return response;
  }
  const origin=request.headers.get('Origin');
  if(origin&&origin!=='https://taiwan-election-atlas.pages.dev')return reply({error:'Invalid origin'},403);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Expected JSON'},415);
  if(Number(request.headers.get('Content-Length'))>256)return reply({error:'Payload too large'},413);
  const body=await request.text();if(body.length>256)return reply({error:'Payload too large'},413);
  let payload;try{payload=JSON.parse(body);}catch{return reply({error:'Invalid JSON'},400);}
  if(typeof payload?.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.id))return reply({error:'Invalid visitor ID'},400);
  const id=payload.id.toLowerCase();
  const result=await env.VISITORS.batch([
   env.VISITORS.prepare('INSERT OR IGNORE INTO visitor_ids(id) VALUES (?)').bind(id),
   env.VISITORS.prepare("SELECT total, EXISTS(SELECT 1 FROM visitor_ids WHERE id=?) AS registered, COALESCE((SELECT additions FROM visitor_daily_budget WHERE day=date('now')),0)>=5000 AS limited FROM visitor_counter WHERE id=1").bind(id)
  ]);
  const row=result[1].results[0];
  return reply({count:row.total,registered:!!row.registered,limited:!!row.limited,updatedAt:new Date().toISOString()});
 }catch{return reply({error:'Counter temporarily unavailable'},503);}
}
