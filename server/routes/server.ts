import { OpenAPIHono } from "@hono/zod-openapi";
import { MC_DEFAULTS } from "../config";
import { buildCloudInit, type McEnv } from "../cloud-init";
import { getServer, hcloud, isPortOpen } from "../hetzner";
import { startRoute, statusRoute, stopRoute } from "../../shared/routes";

export const serverApp = new OpenAPIHono<{ Bindings: McEnv }>()
  .openapi(statusRoute, async (c) => {
    c.header("Cache-Control", "no-store");

    const { "x-pin": pin } = c.req.valid("header");
    if (!pin || (pin !== c.env.APP_PIN && pin !== c.env.ADMIN_PIN)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);
    if (server === undefined) return c.body(null, 204);
    if (!server) return c.json({ state: "offline" as const }, 200);

    const ip = server.public_net?.ipv4?.ip;
    if (server.status !== "running" || !ip) {
      return c.json({ state: "starting" as const }, 200);
    }

    const ready = await isPortOpen(ip, 25565);

    if (!ready) {
      return c.json({ state: "starting" as const }, 200);
    }

    if (c.env.CF_RECORD_NAME) {
      try {
        const playersRes = await fetch(
          `http://${c.env.CF_RECORD_NAME}:8080/players`,
          {
            headers: { "X-Pin": c.env.ADMIN_PIN },
            signal: AbortSignal.timeout(4000),
          },
        );

        if (playersRes.ok) {
          const data = (await playersRes.json()) as {
            playerCount?: number;
            maxPlayers?: number;
            players?: string[];
          };

          if (
            typeof data.playerCount === "number" &&
            typeof data.maxPlayers === "number" &&
            Array.isArray(data.players)
          ) {
            return c.json({
              state: "ready" as const,
              playerCount: data.playerCount,
              maxPlayers: data.maxPlayers,
              players: data.players,
            }, 200);
          }
        }
      } catch {
      }
    }

    return c.json({ state: "ready" as const }, 200);
  })
  .openapi(startRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");
    const isAdmin = !!pin && pin === c.env.ADMIN_PIN;
    if (!isAdmin && pin !== c.env.APP_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    if (!(await getServer(c.env.HCLOUD_TOKEN))) {
      const res = await hcloud("/servers", c.env.HCLOUD_TOKEN, {
        method: "POST",
        body: JSON.stringify({
          name: MC_DEFAULTS.SERVER_NAME,
          server_type: c.env.SERVER_TYPE || MC_DEFAULTS.SERVER_TYPE,
          image: MC_DEFAULTS.IMAGE,
          location: c.env.LOCATION || MC_DEFAULTS.LOCATION,
          ssh_keys: c.env.SSH_KEYS ? c.env.SSH_KEYS.split(",").map((s) => s.trim()) : [],
          volumes: [Number(c.env.VOLUME_ID)],
          labels: { app: "minecraft" },
          user_data: buildCloudInit(c.env),
        }),
      });
      if (!res.ok) return c.json({ error: await res.text() }, 502);
    }

    return c.json({ ok: true as const, admin: isAdmin }, 200);
  })
  .openapi(stopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");
    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);
    if (!server) return c.json({ ok: true as const }, 200);

    let graceful = false;
    if (server.status === "running" && c.env.CF_RECORD_NAME) {
      try {
        const res = await fetch(`http://${c.env.CF_RECORD_NAME}:8080/stop`, {
          method: "POST",
          headers: { "X-Pin": c.env.ADMIN_PIN },
          signal: AbortSignal.timeout(3000),
        });
        graceful = res.ok;
      } catch {
        graceful = false;
      }
    }

    if (!graceful) {
      await hcloud(`/servers/${server.id}`, c.env.HCLOUD_TOKEN, { method: "DELETE" });
    }

    return c.json({ ok: true as const, graceful }, 200);
  });
