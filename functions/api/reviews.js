import { getStore } from "../_kv.js";
const clean=(s,max)=>String(s||"").replace(/<[^>]*>/g,"").trim().slice(0,max);
export async function onRequest({request:req,env}){
  const store=getStore(env,"eag3d-reviews");
  const data=(await store.get("reviews",{type:"json"}))||{reviews:[]};
  if(req.method==="GET")return Response.json({reviews:data.reviews.slice(-100).reverse()});
  if(req.method==="POST"){
    let b;try{b=await req.json();}catch{return new Response("Bad request",{status:400});}
    if(b.website)return Response.json({ok:true}); // honeypot
    const name=clean(b.name,40),text=clean(b.text,500),product=clean(b.product,80);
    const rating=Math.max(1,Math.min(5,parseInt(b.rating)||5));
    if(!name||!text)return new Response("Name and review required",{status:400});
    const photo=(typeof b.photo==='string'&&b.photo.startsWith('data:image/')&&b.photo.length<300000)?b.photo:'';
    data.reviews.push({photo,alert:rating<=2,id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),name,text,product,rating,at:new Date().toISOString()});
    if(data.reviews.length>1000)data.reviews=data.reviews.slice(-1000);
    await store.setJSON("reviews",data);
    return Response.json({ok:true});
  }
  return new Response("Method not allowed",{status:405});
};
