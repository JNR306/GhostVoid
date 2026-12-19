import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import type { McEnv } from "./provisioning/cloud-init";
import { authApp } from "./routes/auth";
import { serverApp } from "./routes/server";
import { whitelistApp } from "./routes/whitelist";

const routes = new OpenAPIHono<{ Bindings: McEnv }>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: "Ungültige Eingabe" }, 400);
  },
})
  .route("/", authApp)
  .route("/", serverApp)
  .route("/", whitelistApp);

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

app.use("/api/*", async (c, next) => {
  if (c.req.path === "/api/auth") {
    await next();
    return;
  }

  const pin = c.req.header("X-Pin");

  if (pin === c.env.ADMIN_PIN || pin !== c.env.APP_PIN) {
    await next();
    return;
  }

  const serverStartAt = c.env.SERVER_START_AT?.trim();

  if (!serverStartAt) {
    await next();
    return;
  }

  const releaseTime = Date.parse(serverStartAt);

  if (!Number.isFinite(releaseTime)) {
    return c.json({
      error: "SERVER_START_AT ist ungültig. Bitte ISO-8601 mit Zeitzone verwenden.",
    }, 500);
  }

  if (Date.now() < releaseTime) {
    return c.json({
      error: `Das Dashboard wird erst ab ${serverStartAt} freigeschaltet.`,
    }, 423);
  }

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

export default app;
