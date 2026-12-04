import { ACTION_HEADERS } from "@/lib/server";
export const dynamic = "force-static";
export function GET() {
  return new Response(JSON.stringify({
    rules: [
      { pathPattern: "/m/*", apiPath: "/api/actions/bet/*" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  }), { headers: ACTION_HEADERS });
}
export const OPTIONS = GET;
