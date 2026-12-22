import { OpenAPIHono } from "@hono/zod-openapi";
import type { HttpBindings } from "@hono/node-server";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  getServerPresentationRoute,
  setServerPresentationRoute,
  uploadServerIconRoute,
} from "../../../../contracts/vm-api/src/routes.js";

import { isAdminPin } from "../auth.js";
import { config } from "../config.js";

const serverPropertiesPath = path.join(config.volumePath, "server.properties");
const geyserConfigPath = path.join(
  config.volumePath,
  "plugins",
  "Geyser-Spigot",
  "config.yml",
);
const serverIconPath = path.join(config.volumePath, "server-icon.png");

function readProperty(contents: string, key: string): string {
  const lines = contents.split(/\r?\n/);
  const matches = lines.filter((line) =>
    new RegExp(`^${key}\\s*=`).test(line),
  );

  if (matches.length !== 1) {
    throw new Error(`Eintrag ${key} fehlt oder ist nicht eindeutig.`);
  }

  const separator = matches[0].indexOf("=");
  const value = matches[0].slice(separator + 1);

  return value.replace(/\\\\/g, "\\");
}

function updateProperty(
  contents: string,
  key: string,
  value: string,
): string {
  const lines = contents.split(/\r?\n/);
  const matches = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => new RegExp(`^${key}\\s*=`).test(line));

  if (matches.length !== 1) {
    throw new Error(`Eintrag ${key} fehlt oder ist nicht eindeutig.`);
  }

  const escapedValue = value
    .replace(/\\/g, "\\\\")
    .replace(/^ +/, (spaces) => spaces.replace(/ /g, "\\ "));

  lines[matches[0].index] = `${key}=${escapedValue}`;

  const lineEnding = contents.includes("\r\n") ? "\r\n" : "\n";
  return lines.join(lineEnding);
}

function getYamlSectionRange(
  lines: string[],
  section: string,
): { start: number; end: number } {
  const sectionPattern = new RegExp(`^${section}:\\s*(?:#.*)?$`);
  const sectionMatches = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => sectionPattern.test(line));

  if (sectionMatches.length !== 1) {
    throw new Error(
      `Geyser-Abschnitt ${section} fehlt oder ist nicht eindeutig.`,
    );
  }

  const start = sectionMatches[0].index + 1;
  let end = lines.length;

  for (let index = start; index < lines.length; index++) {
    if (/^[A-Za-z0-9_-]+:\s*(?:#.*)?$/.test(lines[index])) {
      end = index;
      break;
    }
  }

  return { start, end };
}

function parseYamlScalar(value: string): string {
  const trimmed = value.trim();

  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }

  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed) as string;
    } catch {
      return trimmed.slice(1, -1);
    }
  }

  return trimmed.replace(/\s+#.*$/, "").trim();
}

function readYamlValue(
  contents: string,
  section: string,
  key: string,
): string {
  const lines = contents.split(/\r?\n/);
  const { start, end } = getYamlSectionRange(lines, section);
  const keyPattern = new RegExp(`^\\s+${key}:\\s*(.*)$`);
  const matches = lines
    .slice(start, end)
    .map((line) => keyPattern.exec(line))
    .filter((match) => match !== null);

  if (matches.length !== 1) {
    throw new Error(
      `Geyser-Eintrag ${section}.${key} fehlt oder ist nicht eindeutig.`,
    );
  }

  return parseYamlScalar(matches[0][1]);
}

function updateYamlValue(
  contents: string,
  section: string,
  key: string,
  value: string,
  quote = true,
): string {
  const lines = contents.split(/\r?\n/);
  const { start, end } = getYamlSectionRange(lines, section);
  const keyPattern = new RegExp(`^(\\s+)${key}:\\s*.*$`);
  const matches = lines
    .slice(start, end)
    .map((line, index) => ({
      match: keyPattern.exec(line),
      index: start + index,
    }))
    .filter(({ match }) => match !== null);

  if (matches.length !== 1) {
    throw new Error(
      `Geyser-Eintrag ${section}.${key} fehlt oder ist nicht eindeutig.`,
    );
  }

  const indentation = matches[0].match![1];
  const yamlValue = quote
    ? `'${value.replace(/'/g, "''")}'`
    : value;

  lines[matches[0].index] = `${indentation}${key}: ${yamlValue}`;

  const lineEnding = contents.includes("\r\n") ? "\r\n" : "\n";
  return lines.join(lineEnding);
}

async function readServerPresentation() {
  const [properties, geyserConfig] = await Promise.all([
    readFile(serverPropertiesPath, "utf8"),
    readFile(geyserConfigPath, "utf8"),
  ]);

  let iconBase64: string | null = null;

  try {
    const icon = await readFile(serverIconPath);
    iconBase64 = icon.toString("base64");
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !("code" in error) ||
      error.code !== "ENOENT"
    ) {
      throw error;
    }
  }

  return {
    javaMotd: readProperty(properties, "motd"),
    bedrockServerName: readYamlValue(
      geyserConfig,
      "gameplay",
      "server-name",
    ),
    bedrockMotd: readYamlValue(
      geyserConfig,
      "motd",
      "primary-motd",
    ),
    iconBase64,
  };
}

function decodeAndValidateIcon(imageBase64: string): Buffer {
  const image = Buffer.from(imageBase64, "base64");

  if (
    image.toString("base64").replace(/=+$/, "") !==
    imageBase64.replace(/=+$/, "")
  ) {
    throw new Error("Ungültige Base64-Datei.");
  }

  if (image.length > 256 * 1024) {
    throw new Error("Das Server-Icon darf maximal 256 KB groß sein.");
  }

  const pngSignature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  if (
    image.length < 24 ||
    !image.subarray(0, 8).equals(pngSignature) ||
    image.toString("ascii", 12, 16) !== "IHDR"
  ) {
    throw new Error("Die Datei ist kein gültiges PNG.");
  }

  const width = image.readUInt32BE(16);
  const height = image.readUInt32BE(20);

  if (width !== 64 || height !== 64) {
    throw new Error("Das Server-Icon muss genau 64 × 64 Pixel groß sein.");
  }

  return image;
}

async function saveServerPresentation(
  values: {
    javaMotd: string;
    bedrockServerName: string;
    bedrockMotd: string;
  },
  icon: Buffer | null,
) {
  const [properties, geyserConfig] = await Promise.all([
    readFile(serverPropertiesPath, "utf8"),
    readFile(geyserConfigPath, "utf8"),
  ]);

  const updatedProperties = updateProperty(
    properties,
    "motd",
    values.javaMotd,
  );

  let updatedGeyserConfig = updateYamlValue(
    geyserConfig,
    "motd",
    "primary-motd",
    values.bedrockMotd,
  );

  updatedGeyserConfig = updateYamlValue(
    updatedGeyserConfig,
    "motd",
    "passthrough-motd",
    "false",
    false,
  );

  updatedGeyserConfig = updateYamlValue(
    updatedGeyserConfig,
    "gameplay",
    "server-name",
    values.bedrockServerName,
  );

  await writeFile(serverPropertiesPath, updatedProperties, "utf8");
  await writeFile(geyserConfigPath, updatedGeyserConfig, "utf8");

  if (icon) {
    await writeFile(serverIconPath, icon);
  }
}

export const serverPresentationApp = new OpenAPIHono<{
  Bindings: HttpBindings;
}>()
  .openapi(getServerPresentationRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!isAdminPin(pin)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    try {
      return c.json(await readServerPresentation(), 200);
    } catch {
      return c.json(
        {
          error:
            "Serverkonfiguration oder persistentes Volume nicht verfügbar",
        },
        503,
      );
    }
  })
  .openapi(setServerPresentationRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!isAdminPin(pin)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const values = c.req.valid("json");
    let icon: Buffer | null = null;

    if (values.iconBase64 !== undefined) {
      try {
        icon = decodeAndValidateIcon(values.iconBase64);
      } catch (error) {
        return c.json(
          {
            error:
              error instanceof Error
                ? error.message
                : "Ungültiges Server-Icon",
          },
          400,
        );
      }
    }

    try {
      await saveServerPresentation(values, icon);
      return c.json({ ok: true as const }, 200);
    } catch {
      return c.json(
        { error: "Serverdarstellung konnte nicht gespeichert werden" },
        503,
      );
    }
  })
  .openapi(uploadServerIconRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!isAdminPin(pin)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const { imageBase64 } = c.req.valid("json");

    let image: Buffer;

    try {
      image = decodeAndValidateIcon(imageBase64);
    } catch (error) {
      return c.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Ungültiges Server-Icon",
        },
        400,
      );
    }

    try {
      await writeFile(serverIconPath, image);
      return c.json({ ok: true as const }, 200);
    } catch {
      return c.json(
        { error: "Server-Icon konnte nicht gespeichert werden" },
        503,
      );
    }
  });