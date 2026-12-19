import { OpenAPIHono } from "@hono/zod-openapi";
import type { McEnv } from "../provisioning/cloud-init";
import { authRoute } from "../../../contracts/dashboard-api/src/routes";

export const authApp = new OpenAPIHono<{ Bindings: McEnv }>().openapi(authRoute, (c) => {
  const { pin } = c.req.valid("json");
  const isAdmin = pin === c.env.ADMIN_PIN;
  const valid = isAdmin || pin === c.env.APP_PIN;

  if (!valid) return c.json({ valid: false as const }, 401);

  const serverStartAt = c.env.SERVER_START_AT?.trim() || null;
  const releaseTime = serverStartAt ? Date.parse(serverStartAt) : undefined;

  if (serverStartAt && (releaseTime === undefined || !Number.isFinite(releaseTime))) {
    return c.json({
      error: "SERVER_START_AT ist ungültig. Bitte ISO-8601 mit Zeitzone verwenden.",
    }, 500);
  }

  const locked = !isAdmin && releaseTime !== undefined && Date.now() < releaseTime;
  const outageMode = c.env.OUTAGE_MODE?.trim().toLowerCase() === "true";

  return c.json({
    valid: true as const,
    admin: isAdmin,
    locked,
    outageMode,
    serverStartAt,
  }, 200);
});