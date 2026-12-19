import { getStore } from "@netlify/blobs";
export default async (req)=>{
  const store=getStore("eag3d-stats");
  const data=(await store.get("counts",{type:"json"}))||{days:{}};
  if(req.method==="POST"){
    let b;try{b=await req.json();}catch{return new Response("Bad",{status:400});}
    const day=new Date().toISOString().slice(0,10);
    data.days[day]=data.days[day]||{views:0,products:{}};
    if(b.type==="view")data.days[day].views++;
    if(b.type==="product"&&b.slug){const s=String(b.slug).slice(0,80);data.days[day].products[s]=(data.days[day].products[s]||0)+1;}
    const keys=Object.keys(data.days).sort();while(keys.length>90)delete data.days[keys.shift()];
    await store.setJSON("counts",data);
    return Response.json({ok:true});
  }
  return Response.json(data);
};
