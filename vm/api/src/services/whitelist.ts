import {
  access,
  chown,
  chmod,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { config } from "../config.js";
import { runDocker } from "./command.js";

export interface WhitelistEntry {
  name: string;
  type: "java" | "bedrock";
  uuid: string;
}

interface StoredPlayer {
  name?: unknown;
  uuid?: unknown;
  [key: string]: unknown;
}

export type WhitelistAction = "add" | "remove";
export type PlayerType = "java" | "bedrock";

export type WhitelistEditResult =
  | { ok: true }
  | {
      ok: false;
      status: 400 | 503;
      error: string;
    };

const JAVA_NAME_RE = /^[a-zA-Z0-9_]{3,16}$/;
const BEDROCK_NAME_RE = /^[a-zA-Z0-9_ .#'-]{3,16}$/;

const FLOODGATE_UUID_RE =
  /^00000000-0000-0000-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function isFloodgateUuid(uuid: string): boolean {
  return FLOODGATE_UUID_RE.test(uuid);
}

async function getFloodgatePrefix(): Promise<string> {
  try {
    const content = await readFile(
      config.floodgateConfigPath,
      "utf8",
    );

    for (const line of content.split("\n")) {
      const match = line.match(/^\s*username-prefix\s*:\s*(.*?)\s*$/);

      if (!match) continue;

      let value = match[1].split("#", 1)[0].trim();

      if (
        value.length >= 2 &&
        value[0] === value[value.length - 1] &&
        (value[0] === "'" || value[0] === '"')
      ) {
        value = value.slice(1, -1);
      }

      return value;
    }
  } catch {
  }

  return ".";
}

async function readWhitelistFile(): Promise<StoredPlayer[]> {
  const content = await readFile(config.whitelistPath, "utf8");
  const entries: unknown = JSON.parse(content);

  if (!Array.isArray(entries)) {
    throw new Error("Ungültige whitelist.json");
  }

  return entries as StoredPlayer[];
}

async function saveWhitelistFile(
  entries: StoredPlayer[],
): Promise<void> {
  const tempPath = `${config.whitelistPath}.${process.pid}.${randomUUID()}.tmp`;

  try {
    await writeFile(
      tempPath,
      `${JSON.stringify(entries, null, 2)}\n`,
      {
        encoding: "utf8",
        mode: 0o644,
        flag: "wx",
      },
    );

    await chown(tempPath, 1000, 1000);
    await chmod(tempPath, 0o644);
    await rename(tempPath, config.whitelistPath);
  } catch (error) {
    try {
      await unlink(tempPath);
    } catch {
    }

    throw error;
  }
}

export async function getWhitelistEntries(): Promise<WhitelistEntry[]> {
  let entries: StoredPlayer[];

  try {
    entries = await readWhitelistFile();
  } catch {
    return [];
  }

  const prefix = await getFloodgatePrefix();
  const whitelist: WhitelistEntry[] = [];

  for (const player of entries) {
    const name = String(player?.name ?? "");
    const uuid = String(player?.uuid ?? "");

    if (!name || !uuid) continue;

    const bedrock = isFloodgateUuid(uuid);

    const displayName =
      bedrock && prefix && name.startsWith(prefix)
        ? name.slice(prefix.length)
        : name;

    whitelist.push({
      name: displayName,
      type: bedrock ? "bedrock" : "java",
      uuid,
    });
  }

  return whitelist;
}

function normalizeName(name: string): string {
  return name.replace(/ /g, "_").toLowerCase();
}

function findPlayer(
  whitelist: WhitelistEntry[],
  player: string,
  playerType: PlayerType,
): boolean {
  const normalized = normalizeName(player);

  return whitelist.some(
    (entry) =>
      entry.type === playerType &&
      (
        isFloodgateUuid(player)
          ? entry.uuid.toLowerCase() === player.toLowerCase()
          : normalizeName(entry.name) === normalized
      ),
  );
}

function errorResult(
  status: 400 | 503,
  error: string,
): WhitelistEditResult {
  return {
    ok: false,
    status,
    error,
  };
}

export async function editWhitelist(
  action: WhitelistAction,
  player: string,
  playerType: PlayerType,
): Promise<WhitelistEditResult> {
  const cleanPlayer = player.trim();

  if (!cleanPlayer) {
    return errorResult(400, "Ungültiger Spielername");
  }

  if (playerType === "bedrock" && action === "remove") {
    if (!isFloodgateUuid(cleanPlayer)) {
      return errorResult(400, "Ungültige Floodgate-UUID");
    }

    try {
      const entries = await readWhitelistFile();

      const remaining = entries.filter(
        (entry) =>
          String(entry.uuid ?? "").toLowerCase() !==
          cleanPlayer.toLowerCase(),
      );

      if (remaining.length !== entries.length) {
        await saveWhitelistFile(remaining);
      }

      const result = await runDocker(
        [
          "exec",
          config.containerName,
          "rcon-cli",
          "whitelist",
          "reload",
        ],
        8000,
      );

      if (!result.ok) {
        return errorResult(
          503,
          result.stderr.trim() || "Whitelist konnte nicht neu geladen werden",
        );
      }
    } catch (error) {
      return errorResult(
        503,
        error instanceof Error ? error.message : "Whitelist-Fehler",
      );
    }

    return { ok: true };
  }

  const valid =
    playerType === "java"
      ? JAVA_NAME_RE.test(cleanPlayer)
      : BEDROCK_NAME_RE.test(cleanPlayer) || isFloodgateUuid(cleanPlayer);

  if (!valid) {
    return errorResult(400, "Ungültiger Spielername");
  }

  const command = playerType === "java" ? "whitelist" : "fwhitelist";
  const commandPlayer = cleanPlayer.includes(" ")
    ? `"${cleanPlayer}"`
    : cleanPlayer;

  try {
    const result = await runDocker(
      [
        "exec",
        config.containerName,
        "rcon-cli",
        command,
        action,
        commandPlayer,
      ],
      8000,
    );

    if (result.timedOut) {
      return errorResult(
        503,
        "Minecraft hat nicht rechtzeitig geantwortet",
      );
    }

    if (!result.ok) {
      return errorResult(
        400,
        result.stderr.trim() || "Whitelist-Befehl fehlgeschlagen",
      );
    }

    const whitelist = await getWhitelistEntries();
    const found = findPlayer(whitelist, cleanPlayer, playerType);

    if (action === "add" && !found) {
      return errorResult(
        400,
        result.stdout.trim() ||
          "Spieler wurde nicht zur Whitelist hinzugefügt",
      );
    }

    if (action === "remove" && found) {
      return errorResult(
        400,
        result.stdout.trim() ||
          "Spieler ist weiterhin auf der Whitelist",
      );
    }

    return { ok: true };
  } catch (error) {
    return errorResult(
      503,
      error instanceof Error ? error.message : "Whitelist-Fehler",
    );
  }
}