import { getStore } from "@netlify/blobs";
export default async () => {
  const store = getStore("eag3d-goal");
  const data = (await store.get("total", { type: "json" })) || { raised: 0, txns: [] };
  return Response.json({ raised: data.raised || 0, goal: 2000 });
};
