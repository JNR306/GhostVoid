import { z } from "@hono/zod-openapi";

export const ErrorSchema = z.object({
  error: z.string().openapi({ example: "Falsche PIN" }),
});

export const PinBodySchema = z.object({
  pin: z.string().min(1).max(32).openapi({ example: "123456" }),
});

export const PinHeaderSchema = z.object({
  "x-pin": z.string().optional().openapi({ example: "654321" }),
});

export const AuthSuccessSchema = z.object({
  valid: z.literal(true),
  admin: z.boolean().openapi({ example: true }),
  locked: z.boolean().openapi({ example: false }),
  outageMode: z.boolean().openapi({ example: false }),
  serverStartAt: z.string().nullable().openapi({
    example: "2026-12-24T18:00:00+01:00",
  }),
});

export const AuthFailSchema = z.object({
  valid: z.literal(false),
});

export const ServerTypeSchema = z.enum([
  "cx23",
  "cax11",
  "cx33",
  "cax21",
  "cx43",
  "cpx22",
  "cax31",
  "cpx32",
  "cpx42",
]);

export const StartupStepSchema = z.enum([
  "preparation",
  "setup",
  "server",
]);

export const OnlinePlayerSchema = z.object({
  name: z.string(),
  uuid: z.string().optional(),
});

export const StatusResponseSchema = z.object({
  state: z.enum(["offline", "starting", "ready"]).openapi({
    example: "ready",
  }),
  serverType: ServerTypeSchema.optional(),
  startupProgress: z.number().int().min(0).max(100).optional(),
  startupStep: StartupStepSchema.optional(),
  playerCount: z.number().int().nonnegative().optional(),
  maxPlayers: z.number().int().positive().optional(),
  players: z.array(OnlinePlayerSchema).optional(),
});

export const StartBodySchema = z.object({
  serverType: ServerTypeSchema.optional(),
});

export const ServerTypeOptionSchema = z.object({
  type: ServerTypeSchema,
  cores: z.number().int().positive(),
  memory: z.number().positive(),
  architecture: z.enum(["x86", "arm64"]),
  available: z.boolean(),
  price24h: z.number().nonnegative().nullable(),
});

export const ServerTypesResponseSchema = z.object({
  location: z.string(),
  currency: z.string().nullable(),
  pricingAvailable: z.boolean(),
  serverTypes: z.array(ServerTypeOptionSchema),
});

export const VolumeStorageResponseSchema = z.object({
  totalBytes: z.number().int().positive(),
  usedBytes: z.number().int().nonnegative(),
  freeBytes: z.number().int().nonnegative(),
  percentUsed: z.number().min(0).max(100),
});

export const StartResponseSchema = z.object({
  ok: z.literal(true),
  admin: z.boolean().openapi({ example: true }),
});

export const StopResponseSchema = z.object({
  ok: z.literal(true),
  graceful: z.boolean().optional().openapi({ example: true }),
});

export const WhitelistEntrySchema = z.object({
  name: z.string(),
  type: z.enum(["java", "bedrock"]),
  uuid: z.string(),
});

export const WhitelistResponseSchema = z.object({
  whitelist: z.array(WhitelistEntrySchema).openapi({
    example: [
      {
        name: "Steve",
        type: "java",
        uuid: "8667ba71-b85a-4004-af54-457a9734eed7",
      },
      {
        name: "Tim203",
        type: "bedrock",
        uuid: "00000000-0000-0000-0009-01f64f65c7c3",
      },
    ],
  }),
});

export const WhitelistEditBodySchema = z.object({
  action: z.enum(["add", "remove"]).openapi({ example: "add" }),
  player: z.string().trim().min(1).max(36).openapi({ example: "Steve" }),
  type: z.enum(["java", "bedrock"]).default("java").openapi({
    example: "java",
  }),
});

export const OkResponseSchema = z.object({
  ok: z.literal(true),
});

export const AutoStopBodySchema = z.object({
  skipStop: z.boolean(),
});

export const AutoStopResponseSchema = z.object({
  skipStop: z.boolean(),
});

const SingleLineTextSchema = z
  .string()
  .max(256)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), {
    message: "Der Text muss einzeilig sein.",
  });

const ServerIconBase64Schema = z
  .string()
  .min(1)
  .max(350000)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, "Ungültige Base64-Datei.");

export const ServerPresentationResponseSchema = z.object({
  javaMotd: z.string(),
  bedrockServerName: z.string(),
  bedrockMotd: z.string(),
  iconBase64: z.string().nullable(),
});

export const ServerPresentationBodySchema = z.object({
  javaMotd: SingleLineTextSchema,
  bedrockServerName: SingleLineTextSchema,
  bedrockMotd: SingleLineTextSchema,
  iconBase64: ServerIconBase64Schema.optional(),
});

export const ServerIconUploadBodySchema = z.object({
  imageBase64: ServerIconBase64Schema,
});

export const VersionResponseSchema = z.object({
  workerCommit: z.string(),
  vmCommit: z.string().nullable(),
  vmStatus: z.enum(["offline", "starting", "online", "unavailable"]),
});