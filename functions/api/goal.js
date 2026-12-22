export async function onRequest({request}) {
  try {
    const r = await fetch(new URL("/goal.md", request.url));
    const t = await r.text();
    const raised = parseFloat((t.match(/raised:\s*([0-9.]+)/) || [])[1]) || 0;
    const goal = parseFloat((t.match(/goal:\s*([0-9.]+)/) || [])[1]) || 2000;
    return Response.json({ raised, goal }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ raised: 155, goal: 2000 }); }
}
