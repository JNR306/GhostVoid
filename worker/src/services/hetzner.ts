import { connect } from "cloudflare:sockets";

const API = "https://" + "api-hetzner-cloud".replace(/-/g, ".") + "/v1";

export interface HetznerServer {
  id: number;
  status: string;
  server_type?: { name?: string };
  public_net?: { ipv4?: { ip?: string } };
  labels?: Record<string, string>;
}

export async function hcloud(path: string, token: string, init?: RequestInit) {
  return fetch(`${API}${path}`, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(4500),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
}

export async function getServer(token: string): Promise<HetznerServer | null | undefined> {
  try {
    const res = await hcloud("/servers?label_selector=app%3Dminecraft", token);
    if (!res.ok) return undefined;
    const { servers } = (await res.json()) as { servers?: HetznerServer[] };
    return servers?.at(0) || null;
  } catch {
    return undefined;
  }
}

export async function isPortOpen(hostname: string, port: number): Promise<boolean> {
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
