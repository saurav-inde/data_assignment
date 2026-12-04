// Vercel function for GET /api/dashboard. Same handler as the local Node server.
import raw from "../service-usage.json" with { type: "json" };
import { createHandler } from "../lib/handler.mjs";

const handle = createHandler(raw, {});
export const GET = (request) => handle(request);
