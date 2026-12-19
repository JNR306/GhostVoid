import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";

import { stopRoute } from "../../../../contracts/vm-api/src/routes.js";
import { stopMinecraft } from "../services/minecraft.js";
import { isAdminPin } from "../auth.js";

export const stopApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>().openapi(stopRoute, async (c) => {
  const { "x-pin": pin } = c.req.valid("header");

  if (!isAdminPin(pin)) {
    return c.json({ error: "Keine Berechtigung" }, 401);
  }

  try {
    await stopMinecraft();
    return c.json({ ok: true as const }, 200);
  } catch {
    return c.json({
      error: "Minecraft-Server konnte nicht gestoppt werden",
    }, 503);
  }
});