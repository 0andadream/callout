import { callout, json, rateLimit, clientIp } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit("pv:" + clientIp(req), 30, 60_000)) return json({ error: "slow down" }, 429);
  const { url, text } = await req.json().catch(() => ({}));
  try { return json(await callout.preview({ url, text })); } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
