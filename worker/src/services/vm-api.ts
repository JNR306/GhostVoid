import { ErrorSchema } from "../../../contracts/vm-api/src/schemas";
import type { McEnv } from "../provisioning/cloud-init";

const VM_API_PORT = 8080;

type VmApiEnvironment = Pick<McEnv, "ADMIN_PIN" | "CF_RECORD_NAME">;

type VmApiRequestOptions = {
  method?: "GET" | "POST";
  body?: unknown;
  timeoutMs?: number;
};

type VmApiSchema<T> = {
  safeParse(
    input: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: unknown };
};

export async function requestVmApi(
  env: VmApiEnvironment,
  path: string,
  options: VmApiRequestOptions = {},
): Promise<Response> {
  const hostname = env.CF_RECORD_NAME?.trim();

  if (!hostname) {
    throw new Error("CF_RECORD_NAME ist nicht konfiguriert");
  }

  const headers = new Headers({
    "X-Pin": env.ADMIN_PIN,
  });

  const body =
    options.body === undefined ? undefined : JSON.stringify(options.body);

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`http://${hostname}:${VM_API_PORT}${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(body === undefined ? {} : { body }),
    signal: AbortSignal.timeout(options.timeoutMs ?? 4000),
  });
}

export async function parseVmApiJson<T>(
  response: Response,
  schema: VmApiSchema<T>,
): Promise<T | null> {
  const payload = await response.json().catch(() => null);
  const parsed = schema.safeParse(payload);

  return parsed.success ? parsed.data : null;
}

export async function vmApiErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const payload = await response.json().catch(() => null);
  const parsed = ErrorSchema.safeParse(payload);

  return parsed.success ? parsed.data.error : fallback;
}