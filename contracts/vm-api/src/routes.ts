import { createRoute, z } from "@hono/zod-openapi";

import {
  AutoStopBodySchema,
  AutoStopResponseSchema,
  ErrorSchema,
  HealthResponseSchema,
  OkResponseSchema,
  PinHeaderSchema,
  PlayersResponseSchema,
  ServerIconUploadBodySchema,
  ServerPresentationBodySchema,
  ServerPresentationResponseSchema,
  StorageResponseSchema,
  VmVersionResponseSchema,
  WhitelistEditBodySchema,
  WhitelistResponseSchema,
} from "./schemas.js";

export const healthRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["System"],
  summary: "Lokalen Health-Status prüfen",
  responses: {
    200: {
      description: "API ist erreichbar",
      content: {
        "application/json": {
          schema: HealthResponseSchema,
        },
      },
    },
    401: {
      description: "Zugriff nicht erlaubt",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const getPlayersRoute = createRoute({
  method: "get",
  path: "/players",
  tags: ["Minecraft"],
  summary: "Aktuell eingeloggte Spieler abfragen",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "Spielerliste",
      content: {
        "application/json": {
          schema: PlayersResponseSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Minecraft antwortet nicht",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const getWhitelistRoute = createRoute({
  method: "get",
  path: "/whitelist",
  tags: ["Whitelist"],
  summary: "Whitelist laden",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "Aktuelle Whitelist",
      content: {
        "application/json": {
          schema: WhitelistResponseSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const postWhitelistRoute = createRoute({
  method: "post",
  path: "/whitelist",
  tags: ["Whitelist"],
  summary: "Spieler zur Whitelist hinzufügen oder entfernen",
  request: {
    headers: PinHeaderSchema,
    body: {
      content: {
        "application/json": {
          schema: WhitelistEditBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Whitelist aktualisiert",
      content: {
        "application/json": {
          schema: OkResponseSchema,
        },
      },
    },
    400: {
      description: "Ungültige Eingabe oder fehlgeschlagener Befehl",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Minecraft oder Whitelist-Datei nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const getStorageRoute = createRoute({
  method: "get",
  path: "/storage",
  tags: ["Storage"],
  summary: "Speicherbelegung des persistenten Volumes abfragen",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "Speicherbelegung",
      content: {
        "application/json": {
          schema: StorageResponseSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Volume nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const getAutoStopRoute = createRoute({
  method: "get",
  path: "/autostop",
  tags: ["Auto-Stop"],
  summary: "Auto-Stop-Status abfragen",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "Auto-Stop-Status",
      content: {
        "application/json": {
          schema: AutoStopResponseSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Volume nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const setAutoStopRoute = createRoute({
  method: "post",
  path: "/autostop",
  tags: ["Auto-Stop"],
  summary: "Auto-Stop aktivieren oder deaktivieren",
  request: {
    headers: PinHeaderSchema,
    body: {
      content: {
        "application/json": {
          schema: AutoStopBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Auto-Stop-Einstellung aktualisiert",
      content: {
        "application/json": {
          schema: AutoStopResponseSchema,
        },
      },
    },
    400: {
      description: "Ungültige Eingabe",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Volume nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const stopRoute = createRoute({
  method: "post",
  path: "/stop",
  tags: ["Minecraft"],
  summary: "Minecraft-Server kontrolliert beenden",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "Stop-Vorgang gestartet",
      content: {
        "application/json": {
          schema: OkResponseSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Stop-Vorgang konnte nicht gestartet werden",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const getServerPresentationRoute = createRoute({
  method: "get",
  path: "/server-presentation",
  tags: ["Server Presentation"],
  summary: "Java- und Bedrock-Serverdarstellung laden",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "Aktuelle Serverdarstellung",
      content: {
        "application/json": {
          schema: ServerPresentationResponseSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Volume oder Konfigurationsdateien nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const setServerPresentationRoute = createRoute({
  method: "post",
  path: "/server-presentation",
  tags: ["Server Presentation"],
  summary: "Java- und Bedrock-Serverdarstellung speichern",
  request: {
    headers: PinHeaderSchema,
    body: {
      content: {
        "application/json": {
          schema: ServerPresentationBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Serverdarstellung gespeichert",
      content: {
        "application/json": {
          schema: OkResponseSchema,
        },
      },
    },
    400: {
      description: "Ungültige Eingabe",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Konfigurationsdateien nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const uploadServerIconRoute = createRoute({
  method: "post",
  path: "/server-presentation/icon",
  tags: ["Server Presentation"],
  summary: "Java-Server-Icon hochladen",
  request: {
    headers: PinHeaderSchema,
    body: {
      content: {
        "application/json": {
          schema: ServerIconUploadBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Server-Icon gespeichert",
      content: {
        "application/json": {
          schema: OkResponseSchema,
        },
      },
    },
    400: {
      description: "Ungültiges PNG-Icon",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Server-Icon konnte nicht gespeichert werden",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const getVersionRoute = createRoute({
  method: "get",
  path: "/version",
  tags: ["System"],
  summary: "Commit-Version des laufenden VM-Releases laden",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "VM-Release-Version",
      content: {
        "application/json": {
          schema: VmVersionResponseSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

const VmUpdateBodySchema = z.object({
  releaseUrl: z
    .string()
    .url()
    .refine((value) => value.startsWith("https://"), {
      message: "Die Release-URL muss HTTPS verwenden.",
    }),
});

export const updateRoute = createRoute({
  method: "post",
  path: "/update",
  tags: ["System"],
  summary: "Neues VM-Release herunterladen und installieren",
  request: {
    headers: PinHeaderSchema,
    body: {
      content: {
        "application/json": {
          schema: VmUpdateBodySchema,
        },
      },
    },
  },
  responses: {
    202: {
      description: "VM-Update wurde gestartet",
      content: {
        "application/json": {
          schema: OkResponseSchema,
        },
      },
    },
    400: {
      description: "Ungültige Release-URL",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Update konnte nicht gestartet werden",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});