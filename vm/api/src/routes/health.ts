import { OpenAPIHono } from "@hono/zod-openapi";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { HttpBindings } from "@hono/node-server";

import { healthRoute } from "../../../../contracts/vm-api/src/routes.js";

const loopbackAddresses = new Set([
  "127.0.0.1",
  "::1",
  "::ffff:127.0.0.1",
]);

export const healthApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>().openapi(healthRoute, (c) => {
  const address = getConnInfo(c).remote.address;

  if (!address || !loopbackAddresses.has(address)) {
    return c.json({ error: "Keine Berechtigung" }, 401);
  }

  return c.json({ ok: true as const }, 200);
});