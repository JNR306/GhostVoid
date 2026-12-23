import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import type { HttpBindings } from "@hono/node-server";

import { config } from "./config.js";

import { healthApp } from "./routes/health.js";
import { playersApp } from "./routes/players.js";
import { whitelistApp } from "./routes/whitelist.js";
import { storageApp } from "./routes/storage.js";
import { autoStopApp } from "./routes/autostop.js";
import { stopApp } from "./routes/stop.js";
import { serverPresentationApp } from "./routes/server-presentation.js";
import { versionApp } from "./routes/version.js";
import { updateApp } from "./routes/update.js";

const app = new OpenAPIHono<{
  Bindings: HttpBindings;
}>({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json(
        {
          error: "Ungültige Eingabe",
        },
        400,
      );
    }
  },
});

app.route("/", healthApp);
app.route("/", playersApp);
app.route("/", whitelistApp);
app.route("/", storageApp);
app.route("/", autoStopApp);
app.route("/", stopApp);
app.route("/", serverPresentationApp);
app.route("/", versionApp);
app.route("/", updateApp);

if (config.docsEnabled) {
  app.doc("/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "Ghostvoid VM API",
      version: "1.0.0",
      description: "Minecraft VM Admin API",
    },
  });

  app.get(
    "/docs",
    swaggerUI({
      url: "/openapi.json",
    }),
  );
}

export type AppType = typeof app;

export default app;