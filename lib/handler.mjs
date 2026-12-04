import { dashboard, normalize } from "./data.mjs";
export function createHandler(raw, assets) {
  const model = normalize(raw);
  return async (request) => {
    const url = new URL(request.url);
    if (request.method !== "GET")
      return new Response("Method not allowed", {
        status: 405,
        headers: { Allow: "GET" },
      });
    if (url.pathname === "/api/dashboard") {
      try {
        return Response.json(dashboard(model, url.searchParams));
      } catch (error) {
        return Response.json({ error: error.message }, { status: 400 });
      }
    }
    const asset = assets[url.pathname];
    if (!asset) return new Response("Not found", { status: 404 });
    return new Response(asset.body, {
      headers: {
        "Content-Type": asset.type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-cache",
      },
    });
  };
}
