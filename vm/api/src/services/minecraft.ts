import { config } from "../config.js";
import {
  runDocker,
  startDetachedCommand,
} from "./command.js";

export interface OnlinePlayer {
  name: string;
  uuid: string;
}

export interface OnlinePlayers {
  playerCount: number;
  maxPlayers: number;
  players: OnlinePlayer[];
}

export async function getOnlinePlayers(): Promise<OnlinePlayers> {
  const result = await runDocker(
    ["exec", config.containerName, "rcon-cli", "list", "uuids"],
    3000,
  );

  const output = `${result.stdout}\n${result.stderr}`;

  if (!result.ok) {
    if (result.timedOut) {
      throw new Error("Minecraft hat nicht rechtzeitig geantwortet");
    }

    throw new Error("Spielerliste konnte nicht geladen werden");
  }

  const match = output.match(
    /There are\s+(\d+)\s+of a max of\s+(\d+)\s+players online:?\s*([\s\S]*)/i,
  );

  if (!match) {
    throw new Error("Unerwartete Antwort vom Minecraft-list-Befehl");
  }

  const playerCount = Number(match[1]);
  const maxPlayers = Number(match[2]);
  const playerList = match[3] || "";
  const playerPattern =
    /([^,\r\n]+?)\s+\(([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})\)/gi;

  const players: OnlinePlayer[] = [];

  for (const playerMatch of playerList.matchAll(playerPattern)) {
    const name = playerMatch[1].trim();
    const uuid = playerMatch[2];

    if (name && uuid) {
      players.push({ name, uuid });
    }
  }

  if (players.length !== playerCount) {
    throw new Error(
      `Spielerliste enthält ${players.length} UUIDs, Minecraft meldet aber ${playerCount} Spieler`,
    );
  }

  return {
    playerCount,
    maxPlayers,
    players,
  };
}

export async function stopMinecraft(): Promise<void> {
  await startDetachedCommand("docker", [
    "stop",
    "--time",
    "120",
    config.containerName,
  ]);
}