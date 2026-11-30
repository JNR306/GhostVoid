import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import type { McEnv } from "./cloud-init";
import { authApp } from "./routes/auth";
import { serverApp } from "./routes/server";
import { whitelistApp } from "./routes/whitelist";

const routes = new OpenAPIHono<{ Bindings: McEnv }>({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json({ error: "Ungültige Eingabe" }, 400);
    }
  },
})
  .route("/auth", authApp)
  .route("/", serverApp)
  .route("/whitelist", whitelistApp);

const app = new OpenAPIHono<{ Bindings: McEnv }>();

app.use("/api/openapi.json", async (c, next) => {
  if (c.env.ENABLE_DOCS !== "true") return c.notFound();
  await next();
});

app.use("/api/docs/*", async (c, next) => {
  if (c.env.ENABLE_DOCS !== "true") return c.notFound();
  await next();
});

app.use("/api/docs", async (c, next) => {
  if (c.env.ENABLE_DOCS !== "true") return c.notFound();
  await next();
});

app.route("/api", routes);

app.doc("/api/openapi.json", {
  openapi: "3.1.0",
  info: {
    title: "Ghostvoid API",
    version: "1.0.0",
    description: "On-Demand Minecraft Server Dashboard API",
  },
});

app.get("/api/docs", swaggerUI({ url: "/api/openapi.json" }));

export type AppType = typeof routes;
export default app;