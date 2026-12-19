import { OpenAPIHono } from "@hono/zod-openapi";
import type { McEnv } from "../provisioning/cloud-init";

import {
  AutoStopResponseSchema,
} from "../../../contracts/vm-api/src/schemas";

import {
  getAutoStopRoute as vmGetAutoStopRoute,
  setAutoStopRoute as vmSetAutoStopRoute,
} from "../../../contracts/vm-api/src/routes";

import {
  getAutoStopRoute,
  setAutoStopRoute,
} from "../../../contracts/dashboard-api/src/routes";

import {
  parseVmApiJson,
  requestVmApi,
} from "../services/vm-api";

export const autoStopApp = new OpenAPIHono<{ Bindings: McEnv }>()
  .openapi(getAutoStopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    if (!c.env.CF_RECORD_NAME) {
      return c.json(
        { error: "Admin-Hook-Adresse ist nicht konfiguriert" },
        502,
      );
    }

    try {
      const res = await requestVmApi(c.env, vmGetAutoStopRoute.path, {
        timeoutMs: 4000,
      });

      if (!res.ok) {
        return c.json(
          { error: "Auto-Stop-Status konnte nicht geladen werden" },
          502,
        );
      }

      const parsed = await parseVmApiJson(
        res,
        AutoStopResponseSchema,
      );

      if (!parsed) {
        return c.json(
          { error: "Ungültige Antwort vom Admin-Hook" },
          502,
        );
      }

      return c.json(parsed, 200);
    } catch {
      return c.json(
        { error: "Admin-Hook nicht erreichbar" },
        502,
      );
    }
  })
  .openapi(setAutoStopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    if (!c.env.CF_RECORD_NAME) {
      return c.json(
        { error: "Admin-Hook-Adresse ist nicht konfiguriert" },
        502,
      );
    }

    const { skipStop } = c.req.valid("json");

    try {
      const res = await requestVmApi(c.env, vmSetAutoStopRoute.path, {
        method: "POST",
        body: { skipStop },
        timeoutMs: 4000,
      });

      if (!res.ok) {
        return c.json(
          {
            error: "Auto-Stop-Einstellung konnte nicht geändert werden",
          },
          502,
        );
      }

      const parsed = await parseVmApiJson(
        res,
        AutoStopResponseSchema,
      );

      if (!parsed) {
        return c.json(
          { error: "Ungültige Antwort vom Admin-Hook" },
          502,
        );
      }

      return c.json(parsed, 200);
    } catch {
      return c.json(
        {
          error: "Auto-Stop-Einstellung konnte nicht geändert werden",
        },
        502,
      );
    }
  });