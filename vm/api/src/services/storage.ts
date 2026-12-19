import { statfs } from "node:fs/promises";
import { config } from "../config.js";
import { runCommand } from "./command.js";

export interface VolumeUsage {
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  percentUsed: number;
}

export async function isVolumeMounted(): Promise<boolean> {
  const result = await runCommand(
    "mountpoint",
    ["-q", config.volumePath],
    2000,
  );

  return result.ok;
}

export async function getVolumeUsage(): Promise<VolumeUsage> {
  if (!(await isVolumeMounted())) {
    throw new Error("Das persistente Volume ist nicht gemountet");
  }

  const info = await statfs(config.volumePath, { bigint: true });

  const total = info.blocks * info.bsize;
  const free = info.bavail * info.bsize;

  if (total <= 0n || free < 0n || free > total) {
    throw new Error("Ungültige Volume-Größe");
  }

  const totalBytes = Number(total);
  const freeBytes = Number(free);
  const usedBytes = totalBytes - freeBytes;

  if (
    !Number.isSafeInteger(totalBytes) ||
    !Number.isSafeInteger(freeBytes) ||
    !Number.isSafeInteger(usedBytes)
  ) {
    throw new Error("Volume-Größe überschreitet den sicheren Zahlenbereich");
  }

  return {
    totalBytes,
    usedBytes,
    freeBytes,
    percentUsed: Math.round((usedBytes / totalBytes) * 1000) / 10,
  };
}