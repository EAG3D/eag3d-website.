import { getStore } from "../_kv.js";
// PayPal Instant Payment Notification listener.
// Counts every completed USD payment received (donations + orders) toward the goal.
export async function onRequest({request:req,env}) {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await req.text();
  // Verify with PayPal that this IPN really came from them
  const verify = await fetch("https://ipnpb.paypal.com/cgi-bin/webscr", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "cmd=_notify-validate&" + raw,
  });
  const verdict = await verify.text();
  if (verdict !== "VERIFIED") return new Response("Not verified", { status: 400 });
  const p = new URLSearchParams(raw);
  if (p.get("payment_status") !== "Completed") return new Response("Ignored: not completed");
  if ((p.get("mc_currency") || "USD") !== "USD") return new Response("Ignored: currency");
  const amount = parseFloat(p.get("mc_gross") || "0");
  const txn = p.get("txn_id") || "";
  if (!(amount > 0) || !txn) return new Response("Ignored: amount/txn");
  const store = getStore(env,"eag3d-goal");
  const data = (await store.get("total", { type: "json" })) || { raised: 0, txns: [] };
  if (data.txns.includes(txn)) return new Response("Duplicate ignored");
  data.raised = Math.round(((data.raised || 0) + amount) * 100) / 100;
  data.txns.push(txn);
  await store.setJSON("total", data);
  return new Response("OK");
};
