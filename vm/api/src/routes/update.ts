import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmod, copyFile, rm } from "node:fs/promises";

import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";

import { updateRoute } from "../../../../contracts/vm-api/src/routes.js";
import { isAdminPin } from "../auth.js";

const UPDATE_SCRIPT_SOURCE =
  "/opt/ghostvoid-vm/scripts/update-vm.sh";

function startSystemdUpdate(
  scriptPath: string,
  releaseUrl: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "/usr/bin/systemd-run",
      [
        "--quiet",
        "--collect",
        `--unit=ghostvoid-vm-update-${randomUUID()}`,
        "/usr/bin/bash",
        scriptPath,
        releaseUrl,
      ],
      {
        stdio: "ignore",
      },
    );

    child.once("error", reject);

    child.once("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`systemd-run exited with code ${code}`));
      }
    });
  });
}

export const updateApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>().openapi(updateRoute, async (c) => {
  const { "x-pin": pin } = c.req.valid("header");

  if (!isAdminPin(pin)) {
    return c.json({ error: "Keine Berechtigung" }, 401);
  }

  const { releaseUrl } = c.req.valid("json");
  const runnerPath = `/run/ghostvoid-vm-update-${randomUUID()}.sh`;

  try {
    await copyFile(UPDATE_SCRIPT_SOURCE, runnerPath);
    await chmod(runnerPath, 0o700);

    await startSystemdUpdate(runnerPath, releaseUrl);

    return c.json({ ok: true as const }, 202);
  } catch {
    await rm(runnerPath, { force: true }).catch(() => undefined);

    return c.json(
      {
        error:
          "VM-Update konnte nicht gestartet werden. Bitte prüfen, ob das Update-Skript installiert ist.",
      },
      503,
    );
  }
});