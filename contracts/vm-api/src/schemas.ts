import { z } from "@hono/zod-openapi";

export const ErrorSchema = z.object({
  error: z.string().openapi({
    example: "Keine Berechtigung",
  }),
});

export const PinHeaderSchema = z.object({
  "x-pin": z.string().optional().openapi({
    example: "123456",
  }),
});

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
});

export const OnlinePlayerSchema = z.object({
  name: z.string(),
  uuid: z.string(),
});

export const PlayersResponseSchema = z.object({
  playerCount: z.number().int().nonnegative(),
  maxPlayers: z.number().int().positive(),
  // Accept the previous name-only response while older VMs are still deployed.
  players: z.array(z.union([OnlinePlayerSchema, z.string()])),
});

export const WhitelistEntrySchema = z.object({
  name: z.string(),
  type: z.enum(["java", "bedrock"]),
  uuid: z.string(),
});

export const WhitelistResponseSchema = z.object({
  whitelist: z.array(WhitelistEntrySchema),
});

export const WhitelistEditBodySchema = z.object({
  action: z.enum(["add", "remove"]),
  player: z.string().trim().min(1).max(36),
  type: z.enum(["java", "bedrock"]).default("java"),
});

export const OkResponseSchema = z.object({
  ok: z.literal(true),
});

export const StorageResponseSchema = z.object({
  totalBytes: z.number().int().positive(),
  usedBytes: z.number().int().nonnegative(),
  freeBytes: z.number().int().nonnegative(),
  percentUsed: z.number().min(0).max(100),
});

export const AutoStopBodySchema = z.object({
  skipStop: z.boolean(),
});

export const AutoStopResponseSchema = z.object({
  skipStop: z.boolean(),
});