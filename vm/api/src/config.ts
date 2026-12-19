function readPort(value: string | undefined, fallback: number): number {
  if (!value) return fallback;

  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Ungültiger Port: ${value}`);
  }

  return port;
}

export const config = {
  host: process.env.HOST || "0.0.0.0",
  port: readPort(process.env.PORT, 8081),
  adminPin: process.env.ADMIN_PIN || "",
  docsEnabled: process.env.ENABLE_DOCS?.trim().toLowerCase() === "true",

  volumePath: process.env.MC_VOLUME_PATH || "/mnt/minecraft",
  containerName: process.env.MC_CONTAINER_NAME || "mc-server",

  whitelistPath: process.env.MC_WHITELIST_PATH || "/mnt/minecraft/whitelist.json",
  floodgateConfigPath:
    process.env.MC_FLOODGATE_CONFIG_PATH ||
    "/mnt/minecraft/plugins/floodgate/config.yml",

  autoStopSkipPath:
    process.env.MC_AUTOSTOP_SKIP_PATH || "/mnt/minecraft/.skip-stop",
} as const;

export function assertConfig(): void {
  if (!config.adminPin) {
    throw new Error("ADMIN_PIN ist nicht konfiguriert.");
  }
}