export const MC_CONFIG = {
  SERVER_NAME: "mc-server",
  SERVER_TYPE: "cx23",
  IMAGE: "ubuntu-24.04",
  LOCATION: "nbg1",
  SSH_KEYS: ["default-ssh-key"],
  MC_VERSION: "1.21.4",
  MC_MEMORY: "3G",
  MC_OPS: "Steve",
  MC_WHITELIST: "Steve",
  AUTOSTOP_INIT: 900,
  AUTOSTOP_EST: 600,
} as const;
