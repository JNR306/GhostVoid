import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";

import { getPlayersRoute } from "../../../../contracts/vm-api/src/routes.js";
import { getOnlinePlayers } from "../services/minecraft.js";
import { isAdminPin } from "../auth.js";

export const playersApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>().openapi(getPlayersRoute, async (c) => {
  const { "x-pin": pin } = c.req.valid("header");

  if (!isAdminPin(pin)) {
    return c.json({ error: "Keine Berechtigung" }, 401);
  }

  try {
    return c.json(await getOnlinePlayers(), 200);
  } catch {
    return c.json({
      error: "Spielerliste nicht verfügbar",
    }, 503);
  }
});