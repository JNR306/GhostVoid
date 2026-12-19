import { execFile, spawn } from "node:child_process";

export interface CommandResult {
  ok: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

export function runCommand(
  command: string,
  args: string[],
  timeout: number,
): Promise<CommandResult> {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      {
        encoding: "utf8",
        timeout,
        maxBuffer: 1024 * 1024,
      },
      (error, stdout, stderr) => {
        const commandError = error as
          | (NodeJS.ErrnoException & {
              killed?: boolean;
              code?: string | number;
            })
          | null;

        resolve({
          ok: !error,
          exitCode:
            typeof commandError?.code === "number"
              ? commandError.code
              : error
                ? 1
                : 0,
          stdout: stdout || "",
          stderr: stderr || "",
          timedOut: Boolean(
            commandError?.killed || commandError?.code === "ETIMEDOUT",
          ),
        });
      },
    );
  });
}

export function runDocker(
  args: string[],
  timeout = 8000,
): Promise<CommandResult> {
  return runCommand("docker", args, timeout);
}

export function startDetachedCommand(
  command: string,
  args: string[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
    });

    child.once("error", reject);

    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}