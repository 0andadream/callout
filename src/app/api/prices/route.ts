import { callout, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const p = await callout.pricesCached();
  return json({ prices: Object.fromEntries(Object.entries(p).map(([k, v]: any) => [k, { price: v.price, publishTime: v.publishTime, account: v.account }])) });
}
