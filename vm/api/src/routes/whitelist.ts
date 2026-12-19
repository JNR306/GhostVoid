import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";

import {
  getWhitelistRoute,
  postWhitelistRoute,
} from "../../../../contracts/vm-api/src/routes.js";

import {
  editWhitelist,
  getWhitelistEntries,
} from "../services/whitelist.js";

import { isAdminPin } from "../auth.js";

export const whitelistApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>()
  .openapi(getWhitelistRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!isAdminPin(pin)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    return c.json({
      whitelist: await getWhitelistEntries(),
    }, 200);
  })
  .openapi(postWhitelistRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!isAdminPin(pin)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const body = c.req.valid("json");

    const result = await editWhitelist(
      body.action,
      body.player,
      body.type,
    );

    if (!result.ok) {
      return c.json(
        { error: result.error },
        result.status,
      );
    }

    return c.json({ ok: true as const }, 200);
  });