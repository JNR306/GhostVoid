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
});

export const AuthFailSchema = z.object({
  valid: z.literal(false),
});

export const StatusResponseSchema = z.object({
  state: z.enum(["offline", "starting", "ready"]).openapi({ example: "ready" }),
  playerCount: z.number().int().nonnegative().optional(),
  maxPlayers: z.number().int().positive().optional(),
  players: z.array(z.string()).optional(),
});

export const StartResponseSchema = z.object({
  ok: z.literal(true),
  admin: z.boolean().openapi({ example: true }),
});

export const StopResponseSchema = z.object({
  ok: z.literal(true),
  graceful: z.boolean().optional().openapi({ example: true }),
});

export const WhitelistResponseSchema = z.object({
  whitelist: z.array(z.string()).openapi({ example: ["Steve", "Alex"] }),
});

export const WhitelistEditBodySchema = z.object({
  action: z.enum(["add", "remove"]).openapi({ example: "add" }),
  player: z.string().trim().min(1).max(16).openapi({ example: "Steve" }),
});

export const OkResponseSchema = z.object({
  ok: z.literal(true),
});
