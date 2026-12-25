import { getStore } from "../_kv.js";
const ADMIN_HASH="d15e5574c0664f072b5f30e31f5ce412b350716021a062d1f587d32e878388bf";
async function isAdmin(req){const t=req.headers.get("x-admin-token")||"";if(!t)return false;const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")===ADMIN_HASH;}
const clean=(v,n)=>String(v||"").trim().slice(0,n);
async function sendEmail(env,to,subject,text,replyTo){
 if(!env.RESEND_API_KEY)return false;
 try{const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({from:env.ORDER_FROM_EMAIL||"orders@eag3d.com",to:[to],subject,reply_to:replyTo,text})});return r.ok;}catch{return false;}
}
const itemsText=items=>items.map(i=>`${i.qty}x ${i.title}${i.options&&i.options.length?" ("+i.options.join("; ")+")":""}${i.note?" — "+i.note:""} — $${(i.unit*i.qty).toFixed(2)}`).join("\n");
export async function onRequest({request:req,env}){
 const store=getStore(env,"eag3d-orders");
 if(req.method==="GET"){if(!(await isAdmin(req)))return new Response("Unauthorized",{status:401});return Response.json((await store.get("list",{type:"json"}))||{orders:[]});}
 if(req.method!=="POST")return new Response("Method not allowed",{status:405});
 let b;try{b=await req.json();}catch{return new Response("Bad",{status:400});}if(!b||typeof b!=="object")return new Response("Bad",{status:400});
 if(b.website)return Response.json({ok:true,orderId:"EAG-0000"});
 // Customer tapped "I paid" after paying on PayPal. This only records the
 // claim and notifies Ben — payment itself is verified in PayPal by Ben.
 if(b.action==="claimed"){
  const orderId=clean(b.orderId,40),email=clean(b.email,120).toLowerCase();
  if(!orderId||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return Response.json({ok:false,error:"missing order or email"},{status:400});
  let data;try{data=(await store.get("list",{type:"json"}))||{orders:[]};}catch{return Response.json({ok:false,error:"storage unavailable"},{status:503});}
  const order=data.orders.find(o=>o.orderId===orderId);
  if(!order)return Response.json({ok:false,error:"order not found"},{status:404});
  if(!order.customer||String(order.customer.email||"").toLowerCase()!==email)return Response.json({ok:false,error:"email does not match order"},{status:403});
  if(order.status==="claimed_paid")return Response.json({ok:true,orderId,already:true});
  order.status="claimed_paid";order.claimedAt=new Date().toISOString();
  try{await store.setJSON("list",data);}catch{return Response.json({ok:false,error:"storage unavailable"},{status:503});}
  const c=order.customer,total=+order.total||0;
  await sendEmail(env,"eliteairgunneryt@protonmail.com",
   `CLAIMED PAID — verify $${total.toFixed(2)} in PayPal — ${orderId} ${c.name}`,
   `Customer tapped "I paid" for order ${orderId}.\n\nVERIFY $${total.toFixed(2)} actually arrived in PayPal (Friends and Family, note should say ${orderId}) before printing.\n\n${c.name}\n${c.address}, ${c.city} ${c.state} ${c.zip}\n${c.phone}, ${c.email}\n\nItems:\n${itemsText(order.items)}\n\nTotal $${total.toFixed(2)}`,
   c.email);
  await sendEmail(env,c.email,
   `Payment claimed — EAG3D order ${orderId}`,
   `Thanks! You told us you paid $${total.toFixed(2)} for EAG3D order ${orderId}.\n\nBen will verify the payment in PayPal and start printing. Printed to order — allow up to 1 week. Free shipping and lifetime warranty.\n\nIf you have not actually paid yet, finish here:\nhttps://www.paypal.me/BennyLo420/${total}\nChoose Friends and Family and put ${orderId} in the PayPal note.\n\nQuestions? Text (574) 334-7562 or reply to this email.\n\n— EAG3D`,
   "eliteairgunneryt@protonmail.com");
  return Response.json({ok:true,orderId});
 }
 const c={name:clean(b.name,80),address:clean(b.address,200),city:clean(b.city,80),state:clean(b.state,30),zip:clean(b.zip,15),phone:clean(b.phone,30),email:clean(b.email,120).toLowerCase()};
 const items=Array.isArray(b.items)?b.items.slice(0,50).filter(i=>i&&typeof i==='object').map(i=>({title:clean(i.title,120),slug:clean(i.slug,80),note:clean(i.note,200),options:(Array.isArray(i.options)?i.options:[]).slice(0,10).map(o=>clean(o,160)),unit:Math.max(0,Math.min(10000,+i.unit||0)),qty:Math.max(1,Math.min(99,+i.qty||1))})):[];
 const total=Math.round((+b.total||0)*100)/100;
 const itemsSum=items.reduce((a,i)=>a+i.unit*i.qty,0);if(total>itemsSum+0.01||total<itemsSum*0.4)return new Response("Total mismatch",{status:400});if(!c.name||!c.address||!c.city||!c.state||!c.zip||!c.phone||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)||!items.length||total<=0)return new Response("Missing order fields",{status:400});
 const orderId="EAG-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+Math.random().toString(36).slice(2,6).toUpperCase();
 const order={orderId,at:new Date().toISOString(),customer:c,items,subtotal:+b.subtotal||0,discount:+b.discount||0,total,status:"awaiting PayPal payment"};
 // Storage must never block the order email: if the KV daily write budget is
 // exhausted, still notify Ben and let the email be the order record.
 let stored=true;
 try{const data=(await store.get("list",{type:"json"}))||{orders:[]};
  // Duplicate guard: same customer, total and items within 3 minutes is a
  // double-tap/retry, not a second order. Return the first order instead.
  const itemsKey=JSON.stringify(items);
  const dupe=data.orders.find(o=>o.customer&&o.customer.email===c.email&&o.total===total&&JSON.stringify(o.items)===itemsKey&&(Date.now()-Date.parse(o.at))<180000);
  if(dupe)return Response.json({ok:true,orderId:dupe.orderId,total:dupe.total,notified:true,stored:true,duplicate:true});
  data.orders.push(order);await store.setJSON("list",data);}catch{stored=false;}
 const text=`UNPAID — DO NOT PRINT YET\nNew EAG3D order ${orderId} (awaiting PayPal payment; you will get a separate CLAIMED PAID email when the customer taps "I paid")\n${c.name}, ${c.address}, ${c.city} ${c.state} ${c.zip}, ${c.phone}, ${c.email}\n`+itemsText(items)+`\nSubtotal $${(+b.subtotal||itemsSum).toFixed(2)} Discount $${(+b.discount||0).toFixed(2)} Total $${total.toFixed(2)} — PayPal pending`+(stored?"":"\nNOTE: order storage was unavailable, keep this email as the order record.");
 let notified=false;
 try{
  if(env.ORDER_NOTIFY_WEBHOOK_URL){const r=await fetch(env.ORDER_NOTIFY_WEBHOOK_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,order})});notified=r.ok;}
  else notified=await sendEmail(env,"eliteairgunneryt@protonmail.com",`UNPAID — DO NOT PRINT YET — New EAG3D order ${orderId} — $${total.toFixed(2)}`,text,c.email);
 }catch{}
 // Email the customer their payment link too, so closing the tab after
 // placing the order does not lose the sale.
 await sendEmail(env,c.email,
  `EAG3D order ${orderId} — pay $${total.toFixed(2)} to finish`,
  `Thanks for your EAG3D order ${orderId}.\n\nYour order is saved but not paid yet — one step left:\n\n1) Open this payment link (keep your order page open in its tab):\nhttps://www.paypal.me/BennyLo420/${total}\n2) Log in to PayPal and choose Friends and Family.\n3) Paste your order number in the PayPal note: ${orderId}\n4) After paying, return to the order page and tap "I paid", or reply to this email to let Ben know.\n\nItems:\n`+items.map(i=>`${i.qty}x ${i.title} ${i.options.join("; ")}`).join("\n")+`\n\nFree shipping, lifetime warranty. Printed to order — allow up to 1 week. Questions? Text (574) 334-7562 or reply to this email.\n\n— EAG3D`,
  "eliteairgunneryt@protonmail.com");
 // Only fail the checkout when there is no record anywhere: not stored and
 // not emailed. The client checks r.ok && d.ok before unlocking PayPal.
 if(!stored&&!notified)return Response.json({ok:false,error:"order could not be recorded"},{status:503});
 return Response.json({ok:true,orderId,total,notified,stored});
};
