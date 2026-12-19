import { config } from "./config.js";

export function isAdminPin(pin: string | undefined): boolean {
  return Boolean(pin && config.adminPin && pin === config.adminPin);
}