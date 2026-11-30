import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import type { McEnv } from "../cloud-init";
import { getServer } from "../hetzner";
import {
  ErrorSchema,
  OkResponseSchema,
  PinHeaderSchema,
  WhitelistEditBodySchema,
  WhitelistResponseSchema,
} from "../../shared/schemas";

const getRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["Admin"],
  summary: "Aktuelle Whitelist laden (Admin)",
  request: { headers: PinHeaderSchema },
  responses: {
    200: { description: "Whitelist-Spieler", content: { "application/json": { schema: WhitelistResponseSchema } } },
    401: { description: "Keine Berechtigung", content: { "application/json": { schema: ErrorSchema } } },
    409: { description: "Server offline", content: { "application/json": { schema: ErrorSchema } } },
    502: { description: "Admin-Hook Fehler", content: { "application/json": { schema: ErrorSchema } } },
  },
});

const postRoute = createRoute({
  method: "post",
  path: "/",
  tags: ["Admin"],
  summary: "Spieler zur Whitelist hinzufügen oder entfernen (Admin)",
  request: {
    headers: PinHeaderSchema,
    body: { content: { "application/json": { schema: WhitelistEditBodySchema } } },
  },
  responses: {
    200: { description: "Whitelist aktualisiert", content: { "application/json": { schema: OkResponseSchema } } },
    401: { description: "Keine Berechtigung", content: { "application/json": { schema: ErrorSchema } } },
    409: { description: "Server offline", content: { "application/json": { schema: ErrorSchema } } },
    502: { description: "Admin-Hook Fehler", content: { "application/json": { schema: ErrorSchema } } },
  },
});

export const whitelistApp = new OpenAPIHono<{ Bindings: McEnv }>()
  .openapi(getRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");
    if (pin !== c.env.ADMIN_PIN) return c.json({ error: "Keine Berechtigung" }, 401);

    const server = await getServer(c.env.HCLOUD_TOKEN);
    if (server?.status !== "running" || !c.env.CF_RECORD_NAME) {
      return c.json({ error: "Server offline" }, 409);
    }

    const res = await fetch(`http://${c.env.CF_RECORD_NAME}:8080/whitelist`, {
      headers: { "X-Pin": c.env.ADMIN_PIN },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return c.json({ error: "Whitelist-Fehler" }, 502);

    const data = (await res.json()) as { whitelist?: string[] };
    return c.json({ whitelist: data.whitelist || [] }, 200);
  })
  .openapi(postRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");
    if (pin !== c.env.ADMIN_PIN) return c.json({ error: "Keine Berechtigung" }, 401);

    const server = await getServer(c.env.HCLOUD_TOKEN);
    if (server?.status !== "running" || !c.env.CF_RECORD_NAME) {
      return c.json({ error: "Server offline" }, 409);
    }

    const body = c.req.valid("json");
    const res = await fetch(`http://${c.env.CF_RECORD_NAME}:8080/whitelist`, {
      method: "POST",
      headers: { "X-Pin": c.env.ADMIN_PIN, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return c.json({ error: "Whitelist-Fehler" }, 502);

    return c.json({ ok: true as const }, 200);
  });
