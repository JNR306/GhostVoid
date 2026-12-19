import { access, open, unlink } from "node:fs/promises";
import { constants } from "node:fs";
import { config } from "../config.js";
import { isVolumeMounted } from "./storage.js";

export async function getAutoStopStatus(): Promise<boolean> {
  if (!(await isVolumeMounted())) {
    throw new Error("Das persistente Volume ist nicht gemountet");
  }

  try {
    await access(config.autoStopSkipPath);
    return true;
  } catch {
    return false;
  }
}

export async function setAutoStopStatus(skipStop: boolean): Promise<boolean> {
  if (!(await isVolumeMounted())) {
    throw new Error("Das persistente Volume ist nicht gemountet");
  }

  if (skipStop) {
    const file = await open(config.autoStopSkipPath, "a");
    await file.close();
  } else {
    try {
      await access(config.autoStopSkipPath, constants.F_OK);
      await unlink(config.autoStopSkipPath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code !== "ENOENT") {
        throw error;
      }
    }
  }

  return skipStop;
}