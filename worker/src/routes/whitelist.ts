import { OpenAPIHono } from "@hono/zod-openapi";
import type { McEnv } from "../provisioning/cloud-init";
import { getServer } from "../services/hetzner";
import {
  getWhitelistRoute,
  postWhitelistRoute,
} from "../../../contracts/dashboard-api/src/routes";

export const whitelistApp = new OpenAPIHono<{ Bindings: McEnv }>()
  .openapi(getWhitelistRoute, async (c) => {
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

    const data = (await res.json()) as {
      whitelist?: { name: string; type: "java" | "bedrock"; uuid: string }[];
    };

    return c.json({ whitelist: data.whitelist || [] }, 200);
  })
  .openapi(postWhitelistRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");
    if (pin !== c.env.ADMIN_PIN) return c.json({ error: "Keine Berechtigung" }, 401);

    const server = await getServer(c.env.HCLOUD_TOKEN);
    if (server?.status !== "running" || !c.env.CF_RECORD_NAME) {
      return c.json({ error: "Server offline" }, 409);
    }

    const body = c.req.valid("json");

    const res = await fetch(`http://${c.env.CF_RECORD_NAME}:8080/whitelist`, {
      method: "POST",
      headers: {
        "X-Pin": c.env.ADMIN_PIN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const error = await res.json().catch(() => null) as { error?: string } | null;
      return c.json({ error: error?.error || "Whitelist-Fehler" }, 502);
    }

    return c.json({ ok: true as const }, 200);
  });