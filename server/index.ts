import { connect } from "cloudflare:sockets";
import { MC_DEFAULTS } from "./config";
import { buildCloudInit, type McEnv } from "./cloud-init";

const API = "https://" + "api-hetzner-cloud".replace(/-/g, ".") + "/v1";

interface HetznerServer {
  id: number;
  status: string;
  public_net?: { ipv4?: { ip?: string } };
}

async function hcloud(path: string, token: string, init?: RequestInit) {
  return fetch(`${API}${path}`, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(4500),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers },
  });
}

async function getServer(token: string): Promise<HetznerServer | null | undefined> {
  try {
    const res = await hcloud("/servers?label_selector=app%3Dminecraft", token);
    if (!res.ok) return undefined;
    const { servers } = (await res.json()) as { servers?: HetznerServer[] };
    return servers?.at(0) || null;
  } catch {
    return undefined;
  }
}

async function isPortOpen(hostname: string, port: number): Promise<boolean> {
  try {
    const socket = connect({ hostname, port });
    await Promise.race([
      socket.opened,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500)),
    ]);
    await socket.close();
    return true;
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: McEnv): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/status") {
      const server = await getServer(env.HCLOUD_TOKEN);
      if (server === undefined) return new Response(null, { status: 204 });
      if (!server) return Response.json({ state: "offline" });

      const ip = server.public_net?.ipv4?.ip;
      if (server.status !== "running" || !ip) return Response.json({ state: "starting" });

      const ready = await isPortOpen(ip, 25565);
      return Response.json({ state: ready ? "ready" : "starting" });
    }

    if (pathname === "/api/auth" && request.method === "POST") {
      const { pin } = (await request.json().catch(() => ({}))) as { pin?: string };
      const isAdmin = !!pin && pin === env.ADMIN_PIN;
      const valid = isAdmin || (!!pin && pin === env.APP_PIN);
      if (!valid) return Response.json({ valid: false }, { status: 401 });
      return Response.json({ valid: true, admin: isAdmin });
    }

    if (pathname === "/api/start" && request.method === "POST") {
      const { pin } = (await request.json().catch(() => ({}))) as { pin?: string };
      const isAdmin = !!pin && pin === env.ADMIN_PIN;
      if (!isAdmin && pin !== env.APP_PIN) {
        return Response.json({ error: "Falsche PIN" }, { status: 401 });
      }

      if (!(await getServer(env.HCLOUD_TOKEN))) {
        const res = await hcloud("/servers", env.HCLOUD_TOKEN, {
          method: "POST",
          body: JSON.stringify({
            name: MC_DEFAULTS.SERVER_NAME,
            server_type: env.SERVER_TYPE || MC_DEFAULTS.SERVER_TYPE,
            image: MC_DEFAULTS.IMAGE,
            location: env.LOCATION || MC_DEFAULTS.LOCATION,
            ssh_keys: env.SSH_KEYS ? env.SSH_KEYS.split(",").map((s) => s.trim()) : [],
            volumes: [Number(env.VOLUME_ID)],
            labels: { app: "minecraft" },
            user_data: buildCloudInit(env),
          }),
        });
        if (!res.ok) return Response.json({ error: await res.text() }, { status: res.status });
      }

      return Response.json({ ok: true, admin: isAdmin });
    }

    if (pathname === "/api/stop" && request.method === "POST") {
      const { pin } = (await request.json().catch(() => ({}))) as { pin?: string };
      if (!pin || pin !== env.ADMIN_PIN) {
        return Response.json({ error: "Keine Berechtigung" }, { status: 401 });
      }

      const server = await getServer(env.HCLOUD_TOKEN);
      if (!server) return Response.json({ ok: true });

      let graceful = false;

      if (server.status === "running" && env.CF_RECORD_NAME) {
        try {
          const res = await fetch(`http://${env.CF_RECORD_NAME}:8080/stop`, {
            method: "POST",
            headers: { "X-Pin": env.ADMIN_PIN },
            signal: AbortSignal.timeout(3000),
          });
          graceful = res.ok;
        } catch {
          graceful = false;
        }
      }

      if (!graceful) {
        await hcloud(`/servers/${server.id}`, env.HCLOUD_TOKEN, { method: "DELETE" });
      }

      return Response.json({ ok: true, graceful });
    }

    if (pathname === "/api/whitelist") {
      const pin = request.headers.get("X-Pin") || "";
      if (!pin || pin !== env.ADMIN_PIN) {
        return Response.json({ error: "Keine Berechtigung" }, { status: 401 });
      }

      const server = await getServer(env.HCLOUD_TOKEN);
      if (server?.status !== "running" || !env.CF_RECORD_NAME) {
        return Response.json({ error: "Server offline" }, { status: 409 });
      }

      const res = await fetch(`http://${env.CF_RECORD_NAME}:8080/whitelist`, {
        method: request.method,
        headers: { "X-Pin": env.ADMIN_PIN, "Content-Type": "application/json" },
        body: request.method === "POST" ? await request.text() : undefined,
        signal: AbortSignal.timeout(3000),
      });

      return new Response(await res.text(), {
        status: res.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(null, { status: 404 });
  },
};
