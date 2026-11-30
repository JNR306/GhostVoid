import { OpenAPIHono } from "@hono/zod-openapi";
import type { McEnv } from "../cloud-init";
import { authRoute } from "../../shared/routes";

export const authApp = new OpenAPIHono<{ Bindings: McEnv }>().openapi(authRoute, (c) => {
  const { pin } = c.req.valid("json");
  const isAdmin = pin === c.env.ADMIN_PIN;
  const valid = isAdmin || pin === c.env.APP_PIN;
  if (!valid) return c.json({ valid: false as const }, 401);
  return c.json({ valid: true as const, admin: isAdmin }, 200);
});
