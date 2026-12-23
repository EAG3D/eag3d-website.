import { getStore } from "../_kv.js";
const cleanSource=(s)=>{s=String(s||"direct").toLowerCase().replace(/[^a-z0-9._-]/g,"").slice(0,60);return s||"direct";};
// Cloudflare KV free tier allows 1,000 writes/day for the whole account, and
// orders/reviews/wall/subscribers share that budget. Counting every page view
// and product open with its own KV write burns it on a traffic spike (50% gone
// by late morning on 2026-12-23), after which order storage starts failing.
// Sample 1 in SAMPLE events and count it as SAMPLE: expected totals stay the
// same, KV writes drop by SAMPLE x. Daily counts become close estimates
// instead of exact tallies (concurrent read-modify-write already lost some).
const SAMPLE=4;
export async function onRequest({request:req,env}){
  const store=getStore(env,"eag3d-stats");
  if(req.method==="POST"){
    let b;try{b=await req.json();}catch{return new Response("Bad",{status:400});}
    if(Math.random()>=1/SAMPLE)return Response.json({ok:true,sampled:true});
    try{
      const data=(await store.get("counts",{type:"json"}))||{days:{}};
      const day=new Date().toISOString().slice(0,10);
      const d=data.days[day]=data.days[day]||{views:0,products:{},sources:{}};
      d.products=d.products||{};d.sources=d.sources||{};
      const src=cleanSource(b.source);
      const s=d.sources[src]=d.sources[src]||{views:0,productOpens:0,products:{}};
      s.products=s.products||{};
      if(b.type==="view"){d.views+=SAMPLE;s.views+=SAMPLE;}
      if(b.type==="product"&&b.slug){const slug=String(b.slug).slice(0,80);d.products[slug]=(d.products[slug]||0)+SAMPLE;s.productOpens+=SAMPLE;s.products[slug]=(s.products[slug]||0)+SAMPLE;}
      const keys=Object.keys(data.days).sort();while(keys.length>90)delete data.days[keys.shift()];
      await store.setJSON("counts",data);
    }catch{/* stats must never break a page or eat the order budget retrying */}
    return Response.json({ok:true});
  }
  const data=(await store.get("counts",{type:"json"}))||{days:{}};
  // CTR per source = productOpens / views, computed by reader from sources{}
  return Response.json(data);
};
