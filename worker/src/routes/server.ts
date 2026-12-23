import { OpenAPIHono } from "@hono/zod-openapi";

import {
  MC_DEFAULTS,
  MC_SERVER_PROFILES,
  MC_SERVER_TYPE_ORDER,
  type McServerType,
} from "../config";

import { buildCloudInit, type McEnv } from "../provisioning/cloud-init";
import { getServer, hcloud, isPortOpen } from "../services/hetzner";
import { autoStopApp } from "./autostop";

import {
  OkResponseSchema as VmOkResponseSchema,
  PlayersResponseSchema,
  ServerPresentationResponseSchema as VmServerPresentationResponseSchema,
  StorageResponseSchema,
  VmVersionResponseSchema,
} from "../../../contracts/vm-api/src/schemas";

import {
  getPlayersRoute as vmGetPlayersRoute,
  getServerPresentationRoute as vmGetServerPresentationRoute,
  getStorageRoute as vmGetStorageRoute,
  getVersionRoute as vmGetVersionRoute,
  stopRoute as vmStopRoute,
  setServerPresentationRoute as vmSetServerPresentationRoute,
  uploadServerIconRoute as vmUploadServerIconRoute,
  updateRoute as vmUpdateRoute,
} from "../../../contracts/vm-api/src/routes";

import {
  getServerPresentationRoute,
  serverTypesRoute,
  setServerPresentationRoute,
  startRoute,
  statusRoute,
  stopRoute,
  updateVmRoute,
  uploadServerIconRoute,
  versionRoute,
  volumeStorageRoute,
} from "../../../contracts/dashboard-api/src/routes";

import {
  parseVmApiJson,
  requestVmApi,
  vmApiErrorMessage,
} from "../services/vm-api";

type HetznerServerTypeResponse = {
  server_types?: {
    name?: string;
    locations?: {
      name?: string;
      available?: boolean;
    }[];
  }[];
};

type HetznerLocationPrice = {
  location?: string;
  price_hourly?: {
    gross?: string;
  };
};

type HetznerPricingResponse = {
  pricing?: {
    currency?: string;
    server_types?: {
      name?: string;
      prices?: HetznerLocationPrice[];
    }[];
    primary_ips?: {
      type?: string;
      prices?: HetznerLocationPrice[];
    }[];
  };
};

type ServerTypePricing = {
  currency: string | null;
  price24h: Partial<Record<McServerType, number>>;
};

type VersionEnvironment = McEnv & {
  WORKER_BUILD_COMMIT?: string;
};

async function getServerTypeAvailability(
  token: string,
  location: string,
): Promise<Record<McServerType, boolean> | null> {
  try {
    const res = await hcloud("/server_types?per_page=50", token, {
      method: "GET",
    });

    if (!res.ok) return null;

    const data = (await res.json()) as HetznerServerTypeResponse;

    if (!Array.isArray(data.server_types)) return null;

    const availability = {} as Record<McServerType, boolean>;

    for (const type of MC_SERVER_TYPE_ORDER) {
      const entry = data.server_types.find((item) => item.name === type);

      availability[type] =
        entry?.locations?.some(
          (item) => item.name === location && item.available === true,
        ) ?? false;
    }

    return availability;
  } catch {
    return null;
  }
}

async function getServerTypePricing(
  token: string,
  location: string,
): Promise<ServerTypePricing | null> {
  try {
    const res = await hcloud("/pricing", token, {
      method: "GET",
    });

    if (!res.ok) return null;

    const data = (await res.json()) as HetznerPricingResponse;
    const pricing = data.pricing;

    if (!pricing) return null;

    const ipv4HourlyRaw = pricing.primary_ips
      ?.find((item) => item.type === "ipv4")
      ?.prices?.find((item) => item.location === location)
      ?.price_hourly?.gross;

    const ipv4Hourly = Number(ipv4HourlyRaw);

    if (
      typeof ipv4HourlyRaw !== "string" ||
      !Number.isFinite(ipv4Hourly) ||
      ipv4Hourly < 0
    ) {
      return null;
    }

    const price24h: Partial<Record<McServerType, number>> = {};

    for (const type of MC_SERVER_TYPE_ORDER) {
      const serverHourlyRaw = pricing.server_types
        ?.find((item) => item.name === type)
        ?.prices?.find((item) => item.location === location)
        ?.price_hourly?.gross;

      const serverHourly = Number(serverHourlyRaw);

      if (
        typeof serverHourlyRaw !== "string" ||
        !Number.isFinite(serverHourly) ||
        serverHourly < 0
      ) {
        continue;
      }

      price24h[type] =
        Math.round((serverHourly + ipv4Hourly) * 24 * 10000) / 10000;
    }

    return {
      currency: pricing.currency || null,
      price24h,
    };
  } catch {
    return null;
  }
}

function getStartupProgress(serverLabels?: Record<string, string>) {
  const rawProgress = Number(serverLabels?.["startup-progress"]);
  const rawStep = serverLabels?.["startup-step"];

  return {
    startupProgress: Number.isInteger(rawProgress)
      ? Math.min(99, Math.max(5, rawProgress))
      : 5,
    startupStep:
      rawStep === "setup" || rawStep === "server"
        ? rawStep
        : "preparation",
  } as const;
}

async function checkServerPresentationAvailability(
  env: McEnv,
): Promise<
  | { ok: true }
  | { ok: false; status: 409 | 502; error: string }
> {
  const server = await getServer(env.HCLOUD_TOKEN);

  if (server === undefined) {
    return {
      ok: false,
      status: 502,
      error: "Hetzner API vorübergehend nicht erreichbar",
    };
  }

  if (!server) {
    return {
      ok: false,
      status: 409,
      error: "Server ist offline",
    };
  }

  const ip = server.public_net?.ipv4?.ip;

  if (server.status !== "running" || !ip) {
    return {
      ok: false,
      status: 409,
      error: "Server ist noch nicht bereit",
    };
  }

  if (!(await isPortOpen(ip, 25565))) {
    return {
      ok: false,
      status: 409,
      error: "Server ist noch nicht bereit",
    };
  }

  if (!env.CF_RECORD_NAME) {
    return {
      ok: false,
      status: 502,
      error: "Admin-Hook-Adresse ist nicht konfiguriert",
    };
  }

  return { ok: true };
}

export const serverApp = new OpenAPIHono<{ Bindings: McEnv }>()
  .route("/", autoStopApp)

  .openapi(versionRoute, async (c) => {
    c.header("Cache-Control", "no-store");

    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const workerCommit =
      (c.env as VersionEnvironment).WORKER_BUILD_COMMIT || "unknown";

    let vmCommit: string | null = null;
    let vmStatus: "offline" | "starting" | "online" | "unavailable" =
      "unavailable";

    try {
      const server = await getServer(c.env.HCLOUD_TOKEN);

      if (server === undefined) {
        vmStatus = "unavailable";
      } else if (!server) {
        vmStatus = "offline";
      } else if (server.status !== "running") {
        vmStatus = "starting";
      } else if (!c.env.CF_RECORD_NAME) {
        vmStatus = "unavailable";
      } else {
        const response = await requestVmApi(
          c.env,
          vmGetVersionRoute.path,
          { timeoutMs: 4000 },
        );

        if (response.ok) {
          const version = await parseVmApiJson(
            response,
            VmVersionResponseSchema,
          );

          if (version) {
            vmCommit = version.commit;
            vmStatus = "online";
          }
        }
      }
    } catch {
      vmStatus = "unavailable";
    }

    return c.json(
      {
        workerCommit,
        vmCommit,
        vmStatus,
      },
      200,
    );
  })

  .openapi(updateVmRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const workerCommit =
      (c.env as VersionEnvironment).WORKER_BUILD_COMMIT || "unknown";

    if (!workerCommit || workerCommit.toLowerCase() === "unknown") {
      return c.json(
        { error: "Worker-Version ist nicht verfügbar" },
        503,
      );
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);

    if (server === undefined) {
      return c.json(
        { error: "Hetzner API vorübergehend nicht erreichbar" },
        502,
      );
    }

    if (!server) {
      return c.json({ error: "Server ist offline" }, 409);
    }

    if (server.status !== "running") {
      return c.json({ error: "Server ist noch nicht bereit" }, 409);
    }

    if (!c.env.CF_RECORD_NAME) {
      return c.json(
        { error: "Admin-Hook-Adresse ist nicht konfiguriert" },
        502,
      );
    }

    try {
      const versionResponse = await requestVmApi(
        c.env,
        vmGetVersionRoute.path,
        { timeoutMs: 4000 },
      );

      if (!versionResponse.ok) {
        return c.json(
          {
            error: await vmApiErrorMessage(
              versionResponse,
              "VM-Version konnte nicht abgefragt werden",
            ),
          },
          502,
        );
      }

      const version = await parseVmApiJson(
        versionResponse,
        VmVersionResponseSchema,
      );

      if (
        !version ||
        !version.commit ||
        version.commit.toLowerCase() === "unknown"
      ) {
        return c.json(
          { error: "VM-Version ist nicht verfügbar" },
          502,
        );
      }

      if (
        version.commit.slice(0, 7).toLowerCase() ===
        workerCommit.slice(0, 7).toLowerCase()
      ) {
        return c.json({ error: "VM ist bereits aktuell" }, 409);
      }

      const releaseUrl = new URL(
        "/_vm/ghostvoid-vm.tar.gz",
        c.req.url,
      ).toString();

      const updateResponse = await requestVmApi(
        c.env,
        vmUpdateRoute.path,
        {
          method: "POST",
          body: { releaseUrl },
          timeoutMs: 10000,
        },
      );

      if (!updateResponse.ok) {
        if (updateResponse.status === 404) {
          return c.json(
            {
              error:
                "Diese VM-Version unterstützt noch kein automatisches Update. Bitte zuerst das einmalige Bootstrap per SSH durchführen.",
            },
            409,
          );
        }

        const error = await vmApiErrorMessage(
          updateResponse,
          "VM-Update konnte nicht gestartet werden",
        );

        return c.json(
          { error },
          updateResponse.status === 409 ? 409 : 502,
        );
      }

      const parsed = await parseVmApiJson(
        updateResponse,
        VmOkResponseSchema,
      );

      if (!parsed) {
        return c.json(
          { error: "Ungültige Antwort vom VM-Update" },
          502,
        );
      }

      return c.json({ ok: true as const }, 202);
    } catch {
      return c.json(
        { error: "VM-Update konnte nicht gestartet werden" },
        502,
      );
    }
  })

  .openapi(serverTypesRoute, async (c) => {
    c.header("Cache-Control", "no-store");

    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const location = (c.env.LOCATION || MC_DEFAULTS.LOCATION).toLowerCase();

    const [availability, pricing] = await Promise.all([
      getServerTypeAvailability(c.env.HCLOUD_TOKEN, location),
      getServerTypePricing(c.env.HCLOUD_TOKEN, location),
    ]);

    if (!availability) {
      return c.json(
        { error: "Hetzner-Verfügbarkeit konnte nicht abgefragt werden" },
        502,
      );
    }

    const serverTypes = MC_SERVER_TYPE_ORDER.map((type) => ({
      type,
      ...MC_SERVER_PROFILES[type],
      available: availability[type],
      price24h: pricing?.price24h[type] ?? null,
    }));

    if (pricing) {
      serverTypes.sort((a, b) => {
        if (a.price24h === null) return b.price24h === null ? 0 : 1;
        if (b.price24h === null) return -1;

        return a.price24h - b.price24h;
      });
    }

    return c.json(
      {
        location,
        currency: pricing?.currency ?? null,
        pricingAvailable: pricing !== null,
        serverTypes,
      },
      200,
    );
  })

  .openapi(statusRoute, async (c) => {
    c.header("Cache-Control", "no-store");

    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || (pin !== c.env.APP_PIN && pin !== c.env.ADMIN_PIN)) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);

    if (server === undefined) return c.body(null, 204);
    if (!server) return c.json({ state: "offline" as const }, 200);

    const serverType = MC_SERVER_TYPE_ORDER.find(
      (type) => type === server.server_type?.name,
    );

    const serverTypePayload = serverType ? { serverType } : {};
    const startupProgressPayload = getStartupProgress(server.labels);

    const startingResponse = {
      state: "starting" as const,
      ...serverTypePayload,
      ...startupProgressPayload,
    };

    const ip = server.public_net?.ipv4?.ip;

    if (server.status !== "running" || !ip) {
      return c.json(startingResponse, 200);
    }

    const portOpen = await isPortOpen(ip, 25565);

    if (!portOpen) {
      return c.json(startingResponse, 200);
    }

    if (c.env.CF_RECORD_NAME) {
      try {
        const playersRes = await requestVmApi(
          c.env,
          vmGetPlayersRoute.path,
          { timeoutMs: 4000 },
        );

        if (playersRes.ok) {
          const players = await parseVmApiJson(
            playersRes,
            PlayersResponseSchema,
          );

          if (players) {
            return c.json(
              {
                state: "ready" as const,
                ...serverTypePayload,
                playerCount: players.playerCount,
                maxPlayers: players.maxPlayers,
                players: players.players,
              },
              200,
            );
          }
        }
      } catch {
      }
    }

    return c.json(
      {
        state: "starting" as const,
        ...serverTypePayload,
        startupProgress: Math.max(
          startupProgressPayload.startupProgress,
          94,
        ),
        startupStep: "server" as const,
      },
      200,
    );
  })

  .openapi(volumeStorageRoute, async (c) => {
    c.header("Cache-Control", "no-store");

    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);

    if (server === undefined) {
      return c.json(
        { error: "Hetzner API vorübergehend nicht erreichbar" },
        502,
      );
    }

    if (!server) {
      return c.json({ error: "Server ist offline" }, 409);
    }

    const ip = server.public_net?.ipv4?.ip;

    if (server.status !== "running" || !ip) {
      return c.json({ error: "Server ist noch nicht bereit" }, 409);
    }

    if (!(await isPortOpen(ip, 25565))) {
      return c.json({ error: "Server ist noch nicht bereit" }, 409);
    }

    if (!c.env.CF_RECORD_NAME) {
      return c.json(
        { error: "Admin-Hook-Adresse ist nicht konfiguriert" },
        502,
      );
    }

    try {
      const storageRes = await requestVmApi(
        c.env,
        vmGetStorageRoute.path,
        { timeoutMs: 4000 },
      );

      if (!storageRes.ok) {
        const error = await vmApiErrorMessage(
          storageRes,
          "Volume-Speicherbelegung konnte nicht abgefragt werden",
        );

        return c.json({ error }, 502);
      }

      const parsed = await parseVmApiJson(
        storageRes,
        StorageResponseSchema,
      );

      if (!parsed) {
        return c.json(
          { error: "Ungültige Antwort zur Volume-Speicherbelegung" },
          502,
        );
      }

      return c.json(parsed, 200);
    } catch {
      return c.json(
        {
          error: "Volume-Speicherbelegung konnte nicht abgefragt werden",
        },
        502,
      );
    }
  })

  .openapi(getServerPresentationRoute, async (c) => {
    c.header("Cache-Control", "no-store");

    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const availability = await checkServerPresentationAvailability(c.env);

    if (!availability.ok) {
      return c.json(
        { error: availability.error },
        availability.status,
      );
    }

    try {
      const response = await requestVmApi(
        c.env,
        vmGetServerPresentationRoute.path,
        { timeoutMs: 8000 },
      );

      if (!response.ok) {
        return c.json(
          {
            error: await vmApiErrorMessage(
              response,
              "Serverdarstellung konnte nicht geladen werden",
            ),
          },
          502,
        );
      }

      const parsed = await parseVmApiJson(
        response,
        VmServerPresentationResponseSchema,
      );

      if (!parsed) {
        return c.json(
          { error: "Ungültige Antwort zur Serverdarstellung" },
          502,
        );
      }

      return c.json(parsed, 200);
    } catch {
      return c.json(
        { error: "Serverdarstellung konnte nicht geladen werden" },
        502,
      );
    }
  })

  .openapi(setServerPresentationRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const availability = await checkServerPresentationAvailability(c.env);

    if (!availability.ok) {
      return c.json(
        { error: availability.error },
        availability.status,
      );
    }

    const body = c.req.valid("json");

    try {
      const response = await requestVmApi(
        c.env,
        vmSetServerPresentationRoute.path,
        {
          method: "POST",
          body,
          timeoutMs: 8000,
        },
      );

      if (!response.ok) {
        const error = await vmApiErrorMessage(
          response,
          "Serverdarstellung konnte nicht gespeichert werden",
        );

        return c.json(
          { error },
          response.status === 400 ? 400 : 502,
        );
      }

      const parsed = await parseVmApiJson(
        response,
        VmOkResponseSchema,
      );

      if (!parsed) {
        return c.json(
          { error: "Ungültige Antwort beim Speichern der Serverdarstellung" },
          502,
        );
      }

      return c.json(parsed, 200);
    } catch {
      return c.json(
        { error: "Serverdarstellung konnte nicht gespeichert werden" },
        502,
      );
    }
  })

  .openapi(uploadServerIconRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const availability = await checkServerPresentationAvailability(c.env);

    if (!availability.ok) {
      return c.json(
        { error: availability.error },
        availability.status,
      );
    }

    const body = c.req.valid("json");

    try {
      const response = await requestVmApi(
        c.env,
        vmUploadServerIconRoute.path,
        {
          method: "POST",
          body,
          timeoutMs: 12000,
        },
      );

      if (!response.ok) {
        const error = await vmApiErrorMessage(
          response,
          "Server-Icon konnte nicht gespeichert werden",
        );

        return c.json(
          { error },
          response.status === 400 ? 400 : 502,
        );
      }

      const parsed = await parseVmApiJson(
        response,
        VmOkResponseSchema,
      );

      if (!parsed) {
        return c.json(
          { error: "Ungültige Antwort beim Speichern des Server-Icons" },
          502,
        );
      }

      return c.json(parsed, 200);
    } catch {
      return c.json(
        { error: "Server-Icon konnte nicht gespeichert werden" },
        502,
      );
    }
  })

  .openapi(startRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");
    const isAdmin = !!pin && pin === c.env.ADMIN_PIN;

    if (!isAdmin && pin !== c.env.APP_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const { serverType: requestedServerType } = c.req.valid("json");

    const serverType: McServerType = isAdmin
      ? requestedServerType || MC_DEFAULTS.SERVER_TYPE
      : MC_DEFAULTS.SERVER_TYPE;

    const existingServer = await getServer(c.env.HCLOUD_TOKEN);

    if (existingServer === undefined) {
      return c.json(
        { error: "Hetzner API vorübergehend nicht erreichbar" },
        502,
      );
    }

    if (!existingServer) {
      const location = (c.env.LOCATION || MC_DEFAULTS.LOCATION).toLowerCase();

      const vmReleaseUrl = new URL(
        "/_vm/ghostvoid-vm.tar.gz",
        c.req.url,
      ).toString();

      const res = await hcloud("/servers", c.env.HCLOUD_TOKEN, {
        method: "POST",
        body: JSON.stringify({
          name: MC_DEFAULTS.SERVER_NAME,
          server_type: serverType,
          image: MC_DEFAULTS.IMAGE,
          location,
          ssh_keys: c.env.SSH_KEYS
            ? c.env.SSH_KEYS.split(",").map((s) => s.trim())
            : [],
          volumes: [Number(c.env.VOLUME_ID)],
          labels: {
            app: "minecraft",
            "startup-progress": "5",
            "startup-step": "preparation",
          },
          user_data: buildCloudInit(
            {
              ...c.env,
              MC_MEMORY: MC_SERVER_PROFILES[serverType].mcMemory,
            },
            vmReleaseUrl,
          ),
        }),
      });

      if (!res.ok) {
        if (res.status === 412) {
          return c.json(
            {
              error: `${serverType.toUpperCase()} konnte gerade nicht bereitgestellt werden. Bitte einen anderen Servertyp versuchen.`,
            },
            409,
          );
        }

        return c.json({ error: await res.text() }, 502);
      }
    }

    return c.json({ ok: true as const, admin: isAdmin }, 200);
  })

  .openapi(stopRoute, async (c) => {
    const { "x-pin": pin } = c.req.valid("header");

    if (!pin || pin !== c.env.ADMIN_PIN) {
      return c.json({ error: "Keine Berechtigung" }, 401);
    }

    const server = await getServer(c.env.HCLOUD_TOKEN);

    if (server === undefined) {
      return c.json(
        { error: "Hetzner API vorübergehend nicht erreichbar" },
        502,
      );
    }

    if (!server) return c.json({ ok: true as const }, 200);

    if (server.status !== "running" || !c.env.CF_RECORD_NAME) {
      return c.json(
        {
          error:
            "Der Admin-Hook ist nicht erreichbar. Der Server wurde aus Sicherheitsgründen nicht gelöscht.",
        },
        502,
      );
    }

    try {
      const res = await requestVmApi(c.env, vmStopRoute.path, {
        method: "POST",
        timeoutMs: 3000,
      });

      if (!res.ok) {
        const details = await res.text();

        return c.json(
          {
            error:
              details ||
              "Der Admin-Hook konnte den Server nicht stoppen. Der Server wurde nicht gelöscht.",
          },
          502,
        );
      }
    } catch {
      return c.json(
        {
          error:
            "Der Admin-Hook konnte nicht erreicht werden. Der Server wurde aus Sicherheitsgründen nicht gelöscht.",
        },
        502,
      );
    }

    return c.json({ ok: true as const, graceful: true }, 200);
  });