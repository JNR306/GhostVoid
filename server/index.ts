import { MC_CONFIG } from "./config";
import { buildCloudInit, type McEnv } from "./cloud-init";

const API = "https://" + "api-hetzner-cloud".replace(/-/g, ".") + "/v1";
const MC_PING = "https://" + "api-mcsrvstat-us".replace(/-/g, ".") + "/3";

interface HetznerServer {
  id: number;
  status: string;
  public_net?: { ipv4?: { ip?: string } };
}

async function hcloud(path: string, token: string, init?: RequestInit) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers },
  });
}

async function getServer(token: string): Promise<HetznerServer | null> {
  const res = await hcloud("/servers?label_selector=app%3Dminecraft", token);
  const { servers } = (await res.json()) as { servers?: HetznerServer[] };
  return servers?.at(0) || null;
}

export default {
  async fetch(request: Request, env: McEnv): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/status") {
      const server = await getServer(env.HCLOUD_TOKEN);
      if (!server) return Response.json({ state: "offline" });

      const ip = server.public_net?.ipv4?.ip;
      if (server.status !== "running" || !ip) {
        return Response.json({ state: "starting" });
      }

      const mc = await fetch(`${MC_PING}/${ip}`, {
        headers: { "User-Agent": "ghostvoid" },
      }).then((r) => r.json() as Promise<{ online?: boolean; players?: { online?: number; max?: number } }>);

      return Response.json(
        mc.online
          ? { state: "ready", players: mc.players?.online ?? 0, max: mc.players?.max ?? 20 }
          : { state: "starting" }
      );
    }

    if (pathname === "/api/start" && request.method === "POST") {
      const { pin } = (await request.json().catch(() => ({}))) as { pin?: string };
      if (pin !== env.APP_PIN) return Response.json({ error: "Falsche PIN" }, { status: 401 });

      if (!(await getServer(env.HCLOUD_TOKEN))) {
        const res = await hcloud("/servers", env.HCLOUD_TOKEN, {
          method: "POST",
          body: JSON.stringify({
            name: MC_CONFIG.SERVER_NAME,
            server_type: MC_CONFIG.SERVER_TYPE,
            image: MC_CONFIG.IMAGE,
            location: MC_CONFIG.LOCATION,
            volumes: [Number(env.VOLUME_ID)],
            labels: { app: "minecraft" },
            user_data: buildCloudInit(env),
          }),
        });
        if (!res.ok) return Response.json({ error: await res.text() }, { status: res.status });
      }

      return Response.json({ ok: true });
    }

    return new Response(null, { status: 404 });
  },
};
