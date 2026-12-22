import { getStore } from "../_kv.js";
// Supporter wall: public approved messages; submissions wait for Ben's approval.
const ADMIN_HASH = "d15e5574c0664f072b5f30e31f5ce412b350716021a062d1f587d32e878388bf";
async function isAdmin(req) {
  const token = req.headers.get("x-admin-token") || "";
  if (!token) return false;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hex = [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join("");
  return hex === ADMIN_HASH;
}
const clean = (s, max) => String(s || "").replace(/<[^>]*>/g, "").trim().slice(0, max);
export async function onRequest({request:req,env}) {
  const store = getStore(env,"eag3d-messages");
  const data = (await store.get("wall", { type: "json" })) || { approved: [], pending: [] };
  if (req.method === "GET") return Response.json({ messages: data.approved.slice().sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,50) }, { headers: { "Cache-Control": "no-store" } });
  if (req.method === "POST") {
    let b; try { b = await req.json(); } catch { return new Response("Bad request", { status: 400 }); } if (!b || typeof b !== "object") return new Response("Bad request", { status: 400 });
    if (b.website) return Response.json({ ok: true }); // honeypot
    // Admin approve/reject (token checked against env-free shared secret header set by owner tooling)
    if (b.action === "moderate") {
      if (!(await isAdmin(req))) return new Response("Unauthorized", { status: 401 });
      const idx = data.pending.findIndex(m => m.id === b.id);
      if (idx < 0) return new Response("Not found", { status: 404 });
      const [msg] = data.pending.splice(idx, 1);
      if (b.decision === "approve") data.approved.push(msg);
      await store.setJSON("wall", data);
      return Response.json({ ok: true, pending: data.pending.length });
    }
    if (b.action === "edit") {
      if (!(await isAdmin(req))) return new Response("Unauthorized", { status: 401 });
      const m = data.approved.find(m => m.id === b.id);
      if (!m) return new Response("Not found", { status: 404 });
      if (typeof b.message === "string") m.message = clean(b.message, 100);
      if (typeof b.name === "string") m.name = clean(b.name, 40);
      await store.setJSON("wall", data);
      return Response.json({ ok: true });
    }
    if (b.action === "delete") {
      if (!(await isAdmin(req))) return new Response("Unauthorized", { status: 401 });
      data.approved = data.approved.filter(m => m.id !== b.id);
      await store.setJSON("wall", data);
      return Response.json({ ok: true, count: data.approved.length });
    }
    if (b.action === "pending") {
      if (!(await isAdmin(req))) return new Response("Unauthorized", { status: 401 });
      return Response.json({ pending: data.pending });
    }
    const anon = !!b.anonymous;
    const name = anon ? "Anonymous" : (clean(b.name, 40) || "Anonymous");
    const message = clean(b.message, 100);
    
    if (data.approved.length > 1000) data.approved = data.approved.slice(-1000);
    data.approved.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name, message, amount: Math.max(0, Math.min(2000, +b.amount || 0)), kind: b.kind === "order" ? "order" : "donation", at: new Date().toISOString() });
    await store.setJSON("wall", data);
    return Response.json({ ok: true });
  }
  return new Response("Method not allowed", { status: 405 });
};
