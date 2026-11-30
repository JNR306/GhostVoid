import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import type { McEnv } from "../cloud-init";
import { AuthFailSchema, AuthSuccessSchema, PinBodySchema } from "../../shared/schemas";

const authRoute = createRoute({
  method: "post",
  path: "/",
  tags: ["Auth"],
  summary: "PIN prüfen & Rolle ermitteln",
  request: {
    body: { content: { "application/json": { schema: PinBodySchema } } },
  },
  responses: {
    200: { description: "PIN gültig", content: { "application/json": { schema: AuthSuccessSchema } } },
    401: { description: "Falsche PIN", content: { "application/json": { schema: AuthFailSchema } } },
  },
});

export const authApp = new OpenAPIHono<{ Bindings: McEnv }>().openapi(authRoute, (c) => {
  const { pin } = c.req.valid("json");
  const isAdmin = pin === c.env.ADMIN_PIN;
  const valid = isAdmin || pin === c.env.APP_PIN;
  if (!valid) return c.json({ valid: false as const }, 401);
  return c.json({ valid: true as const, admin: isAdmin }, 200);
});
