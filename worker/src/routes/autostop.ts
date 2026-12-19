import { OpenAPIHono } from "@hono/zod-openapi";
import type { McEnv } from "../provisioning/cloud-init";
import {
  AutoStopResponseSchema,
} from "../../../contracts/dashboard-api/src/schemas";
import {
  getAutoStopRoute,
  setAutoStopRoute,
} from "../../../contracts/dashboard-api/src/routes";

export const autoStopApp = new OpenAPIHono<{ Bindings: McEnv }>()
  .openapi(getAutoStopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    if (!c.env.CF_RECORD_NAME) {
      return c.json({ error: "Admin-Hook-Adresse ist nicht konfiguriert" }, 502);
    }

    try {
      const res = await fetch(
        `http://${c.env.CF_RECORD_NAME}:8080/autostop`,
        {
          headers: { "X-Pin": c.env.ADMIN_PIN },
          signal: AbortSignal.timeout(4000),
        },
      );

      if (!res.ok) {
        return c.json({ error: "Auto-Stop-Status konnte nicht geladen werden" }, 502);
      }

      const parsed = AutoStopResponseSchema.safeParse(await res.json());

      if (!parsed.success) {
        return c.json({ error: "Ungültige Antwort vom Admin-Hook" }, 502);
      }

      return c.json(parsed.data, 200);
    } catch {
      return c.json({ error: "Admin-Hook nicht erreichbar" }, 502);
    }
  })
  .openapi(setAutoStopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    if (!c.env.CF_RECORD_NAME) {
      return c.json({ error: "Admin-Hook-Adresse ist nicht konfiguriert" }, 502);
    }

    const { skipStop } = c.req.valid("json");

    try {
      const res = await fetch(
        `http://${c.env.CF_RECORD_NAME}:8080/autostop`,
        {
          method: "POST",
          headers: {
            "X-Pin": c.env.ADMIN_PIN,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ skipStop }),
          signal: AbortSignal.timeout(4000),
        },
      );

      if (!res.ok) {
        return c.json({ error: "Auto-Stop-Einstellung konnte nicht geändert werden" }, 502);
      }

      const parsed = AutoStopResponseSchema.safeParse(await res.json());

      if (!parsed.success) {
        return c.json({ error: "Ungültige Antwort vom Admin-Hook" }, 502);
      }

      return c.json(parsed.data, 200);
    } catch {
      return c.json({ error: "Auto-Stop-Einstellung konnte nicht geändert werden" }, 502);
    }
  });