import { OpenAPIHono, createRoute } from "@hono/zod-openapi";

import {
  AuthFailSchema,
  AuthSuccessSchema,
  AutoStopBodySchema,
  AutoStopResponseSchema,
  ErrorSchema,
  OkResponseSchema,
  PinBodySchema,
  PinHeaderSchema,
  ServerIconUploadBodySchema,
  ServerPresentationBodySchema,
  ServerPresentationResponseSchema,
  ServerTypesResponseSchema,
  StartBodySchema,
  StartResponseSchema,
  StatusResponseSchema,
  StopResponseSchema,
  VersionResponseSchema,
  VolumeStorageResponseSchema,
  WhitelistEditBodySchema,
  WhitelistResponseSchema,
} from "./schemas";

export const authRoute = createRoute({
  method: "post",
  path: "/auth",
  tags: ["Auth"],
  summary: "PIN prüfen & Rolle ermitteln",
  request: {
    body: {
      content: {
        "application/json": {
          schema: PinBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "PIN gültig",
      content: {
        "application/json": {
          schema: AuthSuccessSchema,
        },
      },
    },
    401: {
      description: "Falsche PIN",
      content: {
        "application/json": {
          schema: AuthFailSchema,
        },
      },
    },
    500: {
      description: "Ungültige SERVER_START_AT-Konfiguration",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const statusRoute = createRoute({
  method: "get",
  path: "/status",
  tags: ["Server"],
  summary: "Aktuellen Server-Status abfragen (User & Admin)",
  request: { headers: PinHeaderSchema },
  responses: {
    200: {
      description: "Server-Status",
      content: {
        "application/json": {
          schema: StatusResponseSchema,
        },
      },
    },
    204: {
      description: "Hetzner API vorübergehend nicht erreichbar",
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

export const serverTypesRoute = createRoute({
  method: "get",
  path: "/server-types",
  tags: ["Admin"],
  summary: "Servertypen und aktuelle Verfügbarkeit laden (Admin)",
  request: { headers: PinHeaderSchema },
  responses: {
    200: {
      description: "Servertypen und Verfügbarkeit",
      content: {
        "application/json": {
          schema: ServerTypesResponseSchema,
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
    502: {
      description: "Hetzner API Fehler",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const volumeStorageRoute = createRoute({
  method: "get",
  path: "/volume-storage",
  tags: ["Admin"],
  summary: "Belegung des gemounteten Volumes abfragen (Admin)",
  request: { headers: PinHeaderSchema },
  responses: {
    200: {
      description: "Volume-Speicherbelegung",
      content: {
        "application/json": {
          schema: VolumeStorageResponseSchema,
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
    409: {
      description: "Server offline oder noch nicht bereit",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "Volume-Speicherbelegung konnte nicht abgefragt werden",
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
  tags: ["Admin"],
  summary: "Auto-Stop-Status abfragen (Admin)",
  request: { headers: PinHeaderSchema },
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
    502: {
      description: "Admin-Hook nicht erreichbar",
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
  tags: ["Admin"],
  summary: "Auto-Stop aktivieren oder deaktivieren (Admin)",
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
      description: "Auto-Stop aktualisiert",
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
    502: {
      description: "Admin-Hook nicht erreichbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const startRoute = createRoute({
  method: "post",
  path: "/start",
  tags: ["Server"],
  summary: "Cloud-Server erstellen & Minecraft starten",
  request: {
    headers: PinHeaderSchema,
    body: {
      content: {
        "application/json": {
          schema: StartBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Server wird gestartet",
      content: {
        "application/json": {
          schema: StartResponseSchema,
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
    409: {
      description: "Servertyp aktuell nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "Hetzner API Fehler",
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
  tags: ["Admin"],
  summary: "Server speichern, stoppen & Instanz löschen (Admin)",
  request: { headers: PinHeaderSchema },
  responses: {
    200: {
      description: "Server gestoppt",
      content: {
        "application/json": {
          schema: StopResponseSchema,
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
    502: {
      description:
        "Admin-Hook konnte nicht erreicht werden; Server wurde nicht gelöscht",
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
  tags: ["Admin"],
  summary: "Aktuelle Whitelist laden (Admin)",
  request: { headers: PinHeaderSchema },
  responses: {
    200: {
      description: "Whitelist-Spieler",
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
    409: {
      description: "Server offline",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "Admin-Hook Fehler",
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
  tags: ["Admin"],
  summary: "Spieler zur Whitelist hinzufügen oder entfernen (Admin)",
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
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    409: {
      description: "Server offline",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "Admin-Hook Fehler",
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
  tags: ["Admin"],
  summary: "Java- und Bedrock-Serverdarstellung laden",
  request: { headers: PinHeaderSchema },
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
    409: {
      description: "Server nicht bereit",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "Serverdarstellung konnte nicht geladen werden",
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
  tags: ["Admin"],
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
    409: {
      description: "Server nicht bereit",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "Serverdarstellung konnte nicht gespeichert werden",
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
  tags: ["Admin"],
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
    409: {
      description: "Server nicht bereit",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "Server-Icon konnte nicht gespeichert werden",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const versionRoute = createRoute({
  method: "get",
  path: "/version",
  tags: ["Admin"],
  summary: "Laufende Commit-Versionen von Worker und VM laden",
  request: {
    headers: PinHeaderSchema,
  },
  responses: {
    200: {
      description: "Build-Versionen",
      content: {
        "application/json": {
          schema: VersionResponseSchema,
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

export const updateVmRoute = createRoute({
  method: "post",
  path: "/vm/update",
  tags: ["Admin"],
  summary: "VM-Admin-Hook auf das aktuelle Release aktualisieren",
  request: {
    headers: PinHeaderSchema,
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
    401: {
      description: "Keine Berechtigung",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    409: {
      description: "VM offline, bereits aktuell oder Bootstrap erforderlich",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    502: {
      description: "VM-Admin-Hook nicht erreichbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    503: {
      description: "Worker-Version nicht verfügbar",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

const contractApp = new OpenAPIHono()
  .openapi(authRoute, (() => {}) as any)
  .openapi(statusRoute, (() => {}) as any)
  .openapi(serverTypesRoute, (() => {}) as any)
  .openapi(volumeStorageRoute, (() => {}) as any)
  .openapi(getAutoStopRoute, (() => {}) as any)
  .openapi(setAutoStopRoute, (() => {}) as any)
  .openapi(startRoute, (() => {}) as any)
  .openapi(stopRoute, (() => {}) as any)
  .openapi(getWhitelistRoute, (() => {}) as any)
  .openapi(postWhitelistRoute, (() => {}) as any)
  .openapi(getServerPresentationRoute, (() => {}) as any)
  .openapi(setServerPresentationRoute, (() => {}) as any)
  .openapi(uploadServerIconRoute, (() => {}) as any)
  .openapi(versionRoute, (() => {}) as any)
  .openapi(updateVmRoute, (() => {}) as any);

export type AppType = typeof contractApp;