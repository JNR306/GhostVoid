import { hc } from "hono/client";
import type { AppType } from "../../../contracts/dashboard-api/src/routes";

export const api = hc<AppType>("/api", {
  headers: (): Record<string, string> => {
    const pin = localStorage.getItem("mc_pin");
    return pin ? { "X-Pin": pin } : {};
  },
});

export async function parseError(res: Response, fallback = "Fehler"): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}
