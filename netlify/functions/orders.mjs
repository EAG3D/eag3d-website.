import { getStore } from "@netlify/blobs";
const ADMIN_HASH="d15e5574c0664f072b5f30e31f5ce412b350716021a062d1f587d32e878388bf";
async function isAdmin(req){const t=req.headers.get("x-admin-token")||"";if(!t)return false;const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")===ADMIN_HASH;}
const clean=(v,n)=>String(v||"").trim().slice(0,n);
export default async(req)=>{
 const store=getStore("eag3d-orders");
 if(req.method==="GET"){if(!(await isAdmin(req)))return new Response("Unauthorized",{status:401});return Response.json((await store.get("list",{type:"json"}))||{orders:[]});}
 if(req.method!=="POST")return new Response("Method not allowed",{status:405});
 let b;try{b=await req.json();}catch{return new Response("Bad",{status:400});}
 if(b.website)return Response.json({ok:true,orderId:"EAG-0000"});
 const c={name:clean(b.name,80),address:clean(b.address,200),city:clean(b.city,80),state:clean(b.state,30),zip:clean(b.zip,15),phone:clean(b.phone,30),email:clean(b.email,120).toLowerCase()};
 const items=Array.isArray(b.items)?b.items.slice(0,50).map(i=>({title:clean(i.title,120),options:(i.options||[]).slice(0,10).map(o=>clean(o,160)),unit:+i.unit||0,qty:Math.max(1,Math.min(99,+i.qty||1))})):[];
 const total=Math.round((+b.total||0)*100)/100;
 if(!c.name||!c.address||!c.city||!c.state||!c.zip||!c.phone||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)||!items.length||total<=0)return new Response("Missing order fields",{status:400});
 const orderId="EAG-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+Math.random().toString(36).slice(2,6).toUpperCase();
 const order={orderId,at:new Date().toISOString(),customer:c,items,subtotal:+b.subtotal||0,discount:+b.discount||0,total,status:"awaiting PayPal payment"};
 const data=(await store.get("list",{type:"json"}))||{orders:[]};data.orders.push(order);await store.setJSON("list",data);
 const text=`New EAG3D order ${orderId}\n${c.name}, ${c.address}, ${c.city} ${c.state} ${c.zip}, ${c.phone}, ${c.email}\n`+items.map(i=>`${i.qty}x ${i.title} ${i.options.join("; ")} — $${(i.unit*i.qty).toFixed(2)}`).join("\n")+`\nTotal $${total.toFixed(2)} — PayPal pending`;
 let notified=false;
 try{
  if(process.env.ORDER_NOTIFY_WEBHOOK_URL){const r=await fetch(process.env.ORDER_NOTIFY_WEBHOOK_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,order})});notified=r.ok;}
  else if(process.env.RESEND_API_KEY){const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({from:process.env.ORDER_FROM_EMAIL||"orders@eag3d.com",to:["eliteairgunneryt@protonmail.com"],subject:`New EAG3D order ${orderId} — $${total.toFixed(2)}`,text})});notified=r.ok;}
 }catch{}
 return Response.json({ok:true,orderId,total,notified});
};
