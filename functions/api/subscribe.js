import { getStore } from "../_kv.js";
const ADMIN_HASH = "d15e5574c0664f072b5f30e31f5ce412b350716021a062d1f587d32e878388bf";
async function isAdmin(req) {
  const token = req.headers.get("x-admin-token") || "";
  if (!token) return false;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hex = [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join("");
  return hex === ADMIN_HASH;
}
export async function onRequest({request:req,env}){
  const store=getStore(env,"eag3d-subscribers");
  const data=(await store.get("list",{type:"json"}))||{emails:[]};
  if(req.method==="GET"){
    if(!(await isAdmin(req)))return new Response("Unauthorized",{status:401});
    return Response.json({count:data.emails.length,emails:data.emails});
  }
  if(req.method!=="POST")return new Response("Method not allowed",{status:405});
  let b;try{b=await req.json();}catch{return new Response("Bad",{status:400});}
  if(b.website)return Response.json({ok:true});
  const email=String(b.email||"").trim().toLowerCase().slice(0,120);
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return new Response("Invalid email",{status:400});
  if(b.action==="unsubscribe"){
    data.emails=data.emails.filter(e=>e.email!==email);
    await store.setJSON("list",data);
    return Response.json({ok:true,unsubscribed:true});
  }
  if(!data.emails.find(e=>e.email===email))data.emails.push({email,at:new Date().toISOString()});
  await store.setJSON("list",data);
  return Response.json({ok:true});
};
