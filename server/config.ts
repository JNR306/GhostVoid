export const MC_SERVER_PROFILES = {
  cx23: {
    cores: 2,
    memory: 4,
    architecture: "x86",
    mcMemory: "2500M",
  },
  cax11: {
    cores: 2,
    memory: 4,
    architecture: "arm64",
    mcMemory: "2500M",
  },
  cx33: {
    cores: 4,
    memory: 8,
    architecture: "x86",
    mcMemory: "6G",
  },
  cax21: {
    cores: 4,
    memory: 8,
    architecture: "arm64",
    mcMemory: "6G",
  },
  cx43: {
    cores: 8,
    memory: 16,
    architecture: "x86",
    mcMemory: "12G",
  },
  cpx22: {
    cores: 2,
    memory: 4,
    architecture: "x86",
    mcMemory: "2500M",
  },
  cax31: {
    cores: 8,
    memory: 16,
    architecture: "arm64",
    mcMemory: "12G",
  },
  cpx32: {
    cores: 4,
    memory: 8,
    architecture: "x86",
    mcMemory: "6G",
  },
  cpx42: {
    cores: 8,
    memory: 16,
    architecture: "x86",
    mcMemory: "12G",
  },
} as const;

export type McServerType = keyof typeof MC_SERVER_PROFILES;

export const MC_SERVER_TYPE_ORDER = [
  "cx23",
  "cax11",
  "cx33",
  "cax21",
  "cx43",
  "cpx22",
  "cax31",
  "cpx32",
  "cpx42",
] as const satisfies readonly McServerType[];

export const MC_DEFAULTS = {
  SERVER_NAME: "mc-server",
  SERVER_TYPE: "cx23",
  IMAGE: "ubuntu-24.04",
  LOCATION: "nbg1",
  MC_VERSION: "26.3",
  MC_MEMORY: "2500M",
  AUTOSTOP_INIT: 900,
  AUTOSTOP_EST: 600,
} as const;