import { getStore } from "../_kv.js";
export async function onRequest({env}) {
  const store = getStore(env,"eag3d-goal");
  const data = (await store.get("total", { type: "json" })) || { raised: 0, txns: [] };
  return Response.json({ raised: data.raised || 0, goal: 2000 });
};
