import { getStore } from "@netlify/blobs";
export default async (req)=>{
  if(req.method!=="POST")return new Response("Method not allowed",{status:405});
  let b;try{b=await req.json();}catch{return new Response("Bad",{status:400});}
  if(b.website)return Response.json({ok:true});
  const email=String(b.email||"").trim().toLowerCase().slice(0,120);
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return new Response("Invalid email",{status:400});
  const store=getStore("eag3d-subscribers");
  const data=(await store.get("list",{type:"json"}))||{emails:[]};
  if(!data.emails.find(e=>e.email===email))data.emails.push({email,at:new Date().toISOString()});
  await store.setJSON("list",data);
  return Response.json({ok:true});
};
