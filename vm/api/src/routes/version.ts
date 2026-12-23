import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";

import { getVersionRoute } from "../../../../contracts/vm-api/src/routes.js";
import { isAdminPin } from "../auth.js";

const releaseCommit = process.env.VM_RELEASE_COMMIT || "unknown";

export const versionApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>().openapi(getVersionRoute, async (c) => {
  const { "x-pin": pin } = c.req.valid("header");

  if (!isAdminPin(pin)) {
    return c.json({ error: "Keine Berechtigung" }, 401);
  }

  return c.json({ commit: releaseCommit }, 200);
});