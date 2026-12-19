import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";

import {
  getAutoStopRoute,
  setAutoStopRoute,
} from "../../../../contracts/vm-api/src/routes.js";

import {
  getAutoStopStatus,
  setAutoStopStatus,
} from "../services/autostop.js";

import { isAdminPin } from "../auth.js";

export const autoStopApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>()
  .openapi(getAutoStopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!isAdminPin(pin)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    try {
      return c.json({
        skipStop: await getAutoStopStatus(),
      }, 200);
    } catch {
      return c.json({
        error: "Persistentes Volume ist nicht verfügbar",
      }, 503);
    }
  })
  .openapi(setAutoStopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!isAdminPin(pin)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const { skipStop } = c.req.valid("json");

    try {
      return c.json({
        skipStop: await setAutoStopStatus(skipStop),
      }, 200);
    } catch {
      return c.json({
        error: "Auto-Stop-Einstellung konnte nicht geändert werden",
      }, 503);
    }
  });