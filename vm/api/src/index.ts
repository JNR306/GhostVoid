import { serve } from "@hono/node-server";
import app from "./app.js";
import { assertConfig, config } from "./config.js";

assertConfig();

serve(
  {
    fetch: app.fetch,
    hostname: config.host,
    port: config.port,
  },
  (info) => {
    console.log(
      `Ghostvoid VM API läuft auf http://${info.address}:${info.port}`,
    );

    console.log(
      `API-Dokumentation: ${
        config.docsEnabled
          ? `http://${info.address}:${info.port}/docs`
          : "deaktiviert"
      }`,
    );
  },
);