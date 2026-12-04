import { ref, computed } from "vue";
import { useAuth } from "./useAuth";
import { api, parseError } from "../api/client";

type WhitelistEntry = {
  name: string;
  type: "java" | "bedrock";
  uuid: string;
};

const BEDROCK_EVENT_PREFIX = "bedrock:";

export function useServer() {
  const { authed, isAdmin } = useAuth();

  const status = ref("...");
  const known = ref(false);
  const running = ref(false);
  const ready = ref(false);
  const stopping = ref(false);
  const msg = ref("");

  const whitelist = ref<WhitelistEntry[]>([]);
  const whitelistLoaded = ref(false);

  const players = ref<string[] | null>(null);
  const playerCount = ref<number | null>(null);
  const maxPlayers = ref<number | null>(null);

  const initializing = computed(
    () => !known.value || (isAdmin.value && ready.value && !whitelistLoaded.value)
  );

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
      const wasReady = ready.value;
      ready.value = data.state === "ready";

      status.value = ready.value
        ? "BEREIT"
        : data.state === "starting"
          ? "STARTET..."
          : "OFFLINE";

      if (ready.value) {
        playerCount.value =
          typeof data.playerCount === "number" ? data.playerCount : null;

        maxPlayers.value =
          typeof data.maxPlayers === "number" ? data.maxPlayers : null;

        players.value = Array.isArray(data.players) ? data.players : null;
      } else {
        playerCount.value = null;
        maxPlayers.value = null;
        players.value = null;
      }

      if (ready.value && !wasReady) {
        whitelistLoaded.value = false;
        await loadWhitelist();
      } else if (!ready.value) {
        whitelist.value = [];
        whitelistLoaded.value = false;
      }
    } catch {
    }
  }

  async function start() {
    if (!known.value || running.value) return;
    running.value = true;
    status.value = "STARTET...";
    msg.value = "";

    const res = await api.start.$post({ header: {} });
    if (!res.ok) msg.value = await parseError(res);
    await refresh();
  }

  async function forceStop() {
    if (!confirm("Server jetzt sauber speichern und beenden?")) return;
    stopping.value = true;
    status.value = "STOPPT...";
    msg.value = "";

    const res = await api.stop.$post({ header: {} });
    if (!res.ok) msg.value = await parseError(res);
    stopping.value = false;
    await refresh();
  }

  function resetState() {
    known.value = false;
    running.value = false;
    ready.value = false;
    stopping.value = false;
    status.value = "...";
    whitelist.value = [];
    whitelistLoaded.value = false;

    players.value = null;
    playerCount.value = null;
    maxPlayers.value = null;

    msg.value = "";
  }

  return {
    status,
    known,
    running,
    ready,
    stopping,
    initializing,
    msg,
    whitelist,
    players,
    playerCount,
    maxPlayers,
    refresh,
    start,
    forceStop,
    loadWhitelist,
    editWhitelist,
    resetState,
  };
}
