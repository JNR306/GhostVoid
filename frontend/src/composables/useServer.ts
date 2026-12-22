import { ref, computed } from "vue";
import { useAuth } from "./useAuth";
import { api, parseError } from "../api/client";

type ServerType =
  | "cx23"
  | "cax11"
  | "cx33"
  | "cax21"
  | "cx43"
  | "cpx22"
  | "cax31"
  | "cpx32"
  | "cpx42";

type StartupStep = "preparation" | "setup" | "server";

type ServerTypeOption = {
  type: ServerType;
  cores: number;
  memory: number;
  architecture: "x86" | "arm64";
  available: boolean;
  price24h: number | null;
};

type WhitelistEntry = {
  name: string;
  type: "java" | "bedrock";
  uuid: string;
};

type OnlinePlayer = {
  name: string;
  uuid?: string;
};

type VolumeStorageData = {
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  percentUsed: number;
};

const VOLUME_STORAGE_REFRESH_INTERVAL = 30_000;
const AUTO_STOP_REFRESH_INTERVAL = 10_000;

const BEDROCK_EVENT_PREFIX = "bedrock:";

export function useServer() {
  const { authed, isAdmin } = useAuth();

  const status = ref("...");
  const known = ref(false);
  const running = ref(false);
  const activeServerType = ref<ServerType | null>(null);
  const ready = ref(false);
  const stopping = ref(false);
  const msg = ref("");

  const startupProgress = ref(0);
  const startupStep = ref<StartupStep>("preparation");

  const whitelist = ref<WhitelistEntry[]>([]);
  const whitelistLoaded = ref(false);

  const players = ref<OnlinePlayer[] | null>(null);
  const playerCount = ref<number | null>(null);
  const maxPlayers = ref<number | null>(null);

  const serverTypes = ref<ServerTypeOption[]>([]);
  const serverTypesLoading = ref(false);
  const serverTypesError = ref("");
  const serverTypesCurrency = ref<string | null>(null);
  const serverTypesPricingAvailable = ref(false);

  const volumeStorage = ref<VolumeStorageData | null>(null);
  const volumeStorageLoading = ref(false);
  const volumeStorageError = ref("");

  const skipAutoStop = ref<boolean | null>(null);
  const autoStopLoading = ref(false);
  const autoStopError = ref("");

  let lastVolumeStorageLoad = 0;
  let volumeStorageRequestId = 0;
  let lastAutoStopLoad = 0;

  const initializing = computed(
    () => !known.value || (isAdmin.value && ready.value && !whitelistLoaded.value)
  );

  async function loadServerTypes() {
    if (!isAdmin.value) return;

    serverTypesLoading.value = true;
    serverTypesError.value = "";
    serverTypes.value = [];

    try {
      const res = await api["server-types"].$get({ header: {} });

      if (!res.ok) {
        serverTypesError.value = await parseError(
          res,
          "Serververfügbarkeit konnte nicht geladen werden",
        );
        return;
      }

      const data = await res.json();

      serverTypesCurrency.value = data.currency;
      serverTypesPricingAvailable.value = data.pricingAvailable;
      serverTypes.value = data.serverTypes;
    } catch {
      serverTypesError.value = "Serververfügbarkeit konnte nicht abgefragt werden.";
    } finally {
      serverTypesLoading.value = false;
    }
  }

  async function loadWhitelist() {
    if (!isAdmin.value || !ready.value) return;
    try {
      const res = await api.whitelist.$get({ header: {} });
      if (res.ok) {
        const data = await res.json();
        whitelist.value = data.whitelist;
      }
    } finally {
      whitelistLoaded.value = true;
    }
  }

  function clearVolumeStorage() {
    volumeStorageRequestId++;
    volumeStorage.value = null;
    volumeStorageLoading.value = false;
    volumeStorageError.value = "";
    lastVolumeStorageLoad = 0;
  }

  async function loadVolumeStorage() {
    if (!isAdmin.value || !ready.value || volumeStorageLoading.value) return;

    const requestId = ++volumeStorageRequestId;

    volumeStorageLoading.value = true;
    volumeStorageError.value = "";
    lastVolumeStorageLoad = Date.now();

    try {
      const res = await api["volume-storage"].$get({ header: {} });

      if (requestId !== volumeStorageRequestId) return;

      if (!res.ok) {
        volumeStorageError.value = await parseError(
          res,
          "Volume-Speicherbelegung konnte nicht geladen werden",
        );
        return;
      }

      volumeStorage.value = await res.json();
    } catch {
      if (requestId === volumeStorageRequestId) {
        volumeStorageError.value = "Volume-Speicherbelegung konnte nicht abgefragt werden.";
      }
    } finally {
      if (requestId === volumeStorageRequestId) {
        volumeStorageLoading.value = false;
      }
    }
  }

  async function loadAutoStop() {
    if (!isAdmin.value || !ready.value || autoStopLoading.value) return;

    const initialLoad = skipAutoStop.value === null;

    if (initialLoad) {
      autoStopLoading.value = true;
    }

    autoStopError.value = "";
    lastAutoStopLoad = Date.now();

    try {
      const res = await api.autostop.$get({ header: {} });

      if (!res.ok) {
        autoStopError.value = await parseError(
          res,
          "Auto-Stop-Status konnte nicht geladen werden",
        );
        return;
      }

      const data = await res.json();
      skipAutoStop.value = data.skipStop;
    } catch {
      autoStopError.value = "Auto-Stop-Status konnte nicht abgefragt werden.";
    } finally {
      if (initialLoad) {
        autoStopLoading.value = false;
      }
    }
  }

  async function toggleAutoStop() {
    if (
      !isAdmin.value ||
      !ready.value ||
      autoStopLoading.value ||
      skipAutoStop.value === null
    ) return;

    autoStopLoading.value = true;
    autoStopError.value = "";

    try {
      const res = await api.autostop.$post({
        header: {},
        json: { skipStop: !skipAutoStop.value },
      });

      if (!res.ok) {
        autoStopError.value = await parseError(
          res,
          "Auto-Stop-Einstellung konnte nicht geändert werden",
        );
        return;
      }

      const data = await res.json();
      skipAutoStop.value = data.skipStop;
      lastAutoStopLoad = Date.now();
    } catch {
      autoStopError.value = "Auto-Stop-Einstellung konnte nicht geändert werden.";
    } finally {
      autoStopLoading.value = false;
    }
  }

  async function editWhitelist(
    action: "add" | "remove",
    player: string
  ): Promise<boolean> {
    const isBedrock = player.startsWith(BEDROCK_EVENT_PREFIX);
    const type = isBedrock ? "bedrock" : "java";
    const name = (
      isBedrock ? player.slice(BEDROCK_EVENT_PREFIX.length) : player
    ).trim();

    if (!name) return false;
    msg.value = "";

    const res = await api.whitelist.$post({
      header: {},
      json: { action, player: name, type },
    });

    if (!res.ok) {
      msg.value = await parseError(res, "Whitelist-Fehler");
      return false;
    }

    await loadWhitelist();
    return true;
  }

  async function refresh() {
    if (!authed.value) return;
    try {
      const res = await api.status.$get({ header: {} });
      if (!res.ok || res.status === 204) return;

      const data = await res.json();
      known.value = true;
      running.value = data.state !== "offline";

      if (data.state === "offline") {
        stopping.value = false;
        startupProgress.value = 0;
        startupStep.value = "preparation";
      } else if (data.state === "starting") {
        startupProgress.value =
          typeof data.startupProgress === "number" &&
          Number.isFinite(data.startupProgress)
            ? Math.min(99, Math.max(0, data.startupProgress))
            : 5;

        startupStep.value =
          data.startupStep === "setup" || data.startupStep === "server"
            ? data.startupStep
            : "preparation";
      } else {
        startupProgress.value = 100;
        startupStep.value = "server";
      }

      if (data.serverType) {
        activeServerType.value = data.serverType;
      } else if (data.state === "offline") {
        activeServerType.value = null;
      }

      const wasReady = ready.value;
      ready.value = data.state === "ready";

      status.value = stopping.value
        ? "STOPPT..."
        : ready.value
          ? "ONLINE"
          : data.state === "starting"
            ? "STARTET..."
            : "OFFLINE";

      if (ready.value) {
        playerCount.value =
          typeof data.playerCount === "number" ? data.playerCount : null;

        maxPlayers.value =
          typeof data.maxPlayers === "number" ? data.maxPlayers : null;

        players.value = Array.isArray(data.players) ? data.players : null;

        if (!wasReady) {
          whitelistLoaded.value = false;
          await loadWhitelist();
        }

        if (
          isAdmin.value &&
          Date.now() - lastVolumeStorageLoad >= VOLUME_STORAGE_REFRESH_INTERVAL
        ) {
          void loadVolumeStorage();
        }

        if (
          isAdmin.value &&
          Date.now() - lastAutoStopLoad >= AUTO_STOP_REFRESH_INTERVAL
        ) {
          void loadAutoStop();
        }
      } else {
        playerCount.value = null;
        maxPlayers.value = null;
        players.value = null;

        whitelist.value = [];
        whitelistLoaded.value = false;

        clearVolumeStorage();
      }
    } catch {
    }
  }

  async function start(serverType: ServerType = "cx23") {
    if (!known.value || running.value) return;
    running.value = true;
    status.value = "STARTET...";
    startupProgress.value = 5;
    startupStep.value = "preparation";
    msg.value = "";

    const selectedServerType = isAdmin.value ? serverType : "cx23";

    const res = await api.start.$post({
      header: {},
      json: { serverType: selectedServerType },
    });

    if (!res.ok) {
      msg.value = await parseError(res);

      if (res.status === 409 && isAdmin.value) {
        await loadServerTypes();
      }
    }

    await refresh();
  }

  async function forceStop() {
    if (!confirm("Server jetzt beenden?")) return;
    stopping.value = true;
    status.value = "STOPPT...";
    msg.value = "";

    try {
      const res = await api.stop.$post({ header: {} });

      if (!res.ok) {
        msg.value = await parseError(res);
        stopping.value = false;
        await refresh();
        return;
      }

      await refresh();
    } catch {
      msg.value = "Server konnte nicht gestoppt werden.";
      stopping.value = false;
      await refresh();
    }
  }

  function resetState() {
    known.value = false;
    running.value = false;
    activeServerType.value = null;
    ready.value = false;
    stopping.value = false;
    status.value = "...";

    startupProgress.value = 0;
    startupStep.value = "preparation";

    whitelist.value = [];
    whitelistLoaded.value = false;

    players.value = null;
    playerCount.value = null;
    maxPlayers.value = null;

    serverTypes.value = [];
    serverTypesLoading.value = false;
    serverTypesError.value = "";
    serverTypesCurrency.value = null;
    serverTypesPricingAvailable.value = false;

    clearVolumeStorage();

    skipAutoStop.value = null;
    autoStopLoading.value = false;
    autoStopError.value = "";
    lastAutoStopLoad = 0;

    msg.value = "";
  }

  return {
    status,
    known,
    running,
    activeServerType,
    ready,
    stopping,
    initializing,
    msg,
    startupProgress,
    startupStep,
    whitelist,
    players,
    playerCount,
    maxPlayers,
    serverTypes,
    serverTypesLoading,
    serverTypesError,
    serverTypesCurrency,
    serverTypesPricingAvailable,
    volumeStorage,
    volumeStorageLoading,
    volumeStorageError,
    skipAutoStop,
    autoStopLoading,
    autoStopError,
    loadServerTypes,
    loadVolumeStorage,
    loadAutoStop,
    toggleAutoStop,
    refresh,
    start,
    forceStop,
    loadWhitelist,
    editWhitelist,
    resetState,
  };
}