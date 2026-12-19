import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";

import { getStorageRoute } from "../../../../contracts/vm-api/src/routes.js";
import { getVolumeUsage } from "../services/storage.js";
import { isAdminPin } from "../auth.js";

export const storageApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>().openapi(getStorageRoute, async (c) => {
  const { "x-pin": pin } = c.req.valid("header");

  if (!isAdminPin(pin)) {
    return c.json({ error: "Keine Berechtigung" }, 401);
  }

  try {
    return c.json(await getVolumeUsage(), 200);
  } catch {
    return c.json({
      error: "Volume-Speicherbelegung nicht verfügbar",
    }, 503);
  }
});