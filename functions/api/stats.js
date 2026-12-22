import { getStore } from "../_kv.js";
const cleanSource=(s)=>{s=String(s||"direct").toLowerCase().replace(/[^a-z0-9._-]/g,"").slice(0,60);return s||"direct";};
export async function onRequest({request:req,env}){
  const store=getStore(env,"eag3d-stats");
  const data=(await store.get("counts",{type:"json"}))||{days:{}};
  if(req.method==="POST"){
    let b;try{b=await req.json();}catch{return new Response("Bad",{status:400});}
    const day=new Date().toISOString().slice(0,10);
    const d=data.days[day]=data.days[day]||{views:0,products:{},sources:{}};
    d.products=d.products||{};d.sources=d.sources||{};
    const src=cleanSource(b.source);
    const s=d.sources[src]=d.sources[src]||{views:0,productOpens:0,products:{}};
    s.products=s.products||{};
    if(b.type==="view"){d.views++;s.views++;}
    if(b.type==="product"&&b.slug){const slug=String(b.slug).slice(0,80);d.products[slug]=(d.products[slug]||0)+1;s.productOpens++;s.products[slug]=(s.products[slug]||0)+1;}
    const keys=Object.keys(data.days).sort();while(keys.length>90)delete data.days[keys.shift()];
    await store.setJSON("counts",data);
    return Response.json({ok:true});
  }
  // CTR per source = productOpens / views, computed by reader from sources{}
  return Response.json(data);
};
