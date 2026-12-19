import { config } from "../config.js";
import {
  runDocker,
  startDetachedCommand,
} from "./command.js";

export interface OnlinePlayers {
  playerCount: number;
  maxPlayers: number;
  players: string[];
}

export async function getOnlinePlayers(): Promise<OnlinePlayers> {
  const result = await runDocker(
    ["exec", config.containerName, "rcon-cli", "list"],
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
    /There are\s+(\d+)\s+of a max of\s+(\d+)\s+players online:?\s*(.*)/is,
  );

  if (!match) {
    throw new Error("Unerwartete Antwort vom Minecraft-list-Befehl");
  }

  return {
    playerCount: Number(match[1]),
    maxPlayers: Number(match[2]),
    players: (match[3] || "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean),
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