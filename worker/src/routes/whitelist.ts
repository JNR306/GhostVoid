import { OpenAPIHono } from "@hono/zod-openapi";
import type { McEnv } from "../provisioning/cloud-init";
import { getServer } from "../services/hetzner";

import {
  WhitelistResponseSchema,
} from "../../../contracts/vm-api/src/schemas";

import {
  getWhitelistRoute as vmGetWhitelistRoute,
  postWhitelistRoute as vmPostWhitelistRoute,
} from "../../../contracts/vm-api/src/routes";

import {
  getWhitelistRoute,
  postWhitelistRoute,
} from "../../../contracts/dashboard-api/src/routes";

import {
  parseVmApiJson,
  requestVmApi,
  vmApiErrorMessage,
} from "../services/vm-api";

export const whitelistApp = new OpenAPIHono<{ Bindings: McEnv }>()
  .openapi(getWhitelistRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);

    if (server?.status !== "running" || !c.env.CF_RECORD_NAME) {
      return c.json({ error: "Server offline" }, 409);
    }

    const res = await requestVmApi(c.env, vmGetWhitelistRoute.path, {
      timeoutMs: 3000,
    });

    if (!res.ok) {
      return c.json({ error: "Whitelist-Fehler" }, 502);
    }

    const parsed = await parseVmApiJson(res, WhitelistResponseSchema);

    if (!parsed) {
      return c.json(
        { error: "Ungültige Antwort vom Admin-Hook" },
        502,
      );
    }

    return c.json(parsed, 200);
  })
  .openapi(postWhitelistRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);

    if (server?.status !== "running" || !c.env.CF_RECORD_NAME) {
      return c.json({ error: "Server offline" }, 409);
    }

    const body = c.req.valid("json");

    const res = await requestVmApi(c.env, vmPostWhitelistRoute.path, {
      method: "POST",
      body,
      timeoutMs: 10000,
    });

    if (!res.ok) {
      const error = await vmApiErrorMessage(res, "Whitelist-Fehler");
      return c.json({ error }, 502);
    }

    return c.json({ ok: true as const }, 200);
  });