import { ref, computed } from "vue";
import { useAuth } from "./useAuth";

export function useServer() {
  const { pin, authed, isAdmin } = useAuth();

  const status = ref("...");
  const known = ref(false);
  const running = ref(false);
  const ready = ref(false);
  const stopping = ref(false);
  const msg = ref("");
  const whitelist = ref<string[]>([]);
  const whitelistLoaded = ref(false);

  const initializing = computed(() => {
    if (!known.value) return true;
    if (isAdmin.value && ready.value && !whitelistLoaded.value) return true;
    return false;
  });

  async function loadWhitelist() {
    if (!isAdmin.value || !ready.value) return;
    try {
      const res = await fetch("/api/whitelist", { headers: { "X-Pin": pin.value } });
      if (res.ok) whitelist.value = (await res.json()).whitelist || [];
    } finally {
      whitelistLoaded.value = true;
    }
  }

  async function editWhitelist(action: "add" | "remove", player: string): Promise<boolean> {
    const name = player.trim();
    if (!name) return false;
    msg.value = "";
    const res = await fetch("/api/whitelist", {
      method: "POST",
      headers: { "X-Pin": pin.value, "Content-Type": "application/json" },
      body: JSON.stringify({ action, player: name }),
    });
    if (res.ok) {
      await loadWhitelist();
      return true;
    }
    msg.value = "Whitelist-Fehler";
    return false;
  }

  async function refresh() {
    if (!authed.value) return;
    try {
      const res = await fetch("/api/status");
      if (res.status === 204 || !res.ok) return;
      const d = await res.json();
      if (!d.state) return;

      known.value = true;
      running.value = d.state !== "offline";
      const wasReady = ready.value;
      ready.value = d.state === "ready";
      status.value = ready.value ? "BEREIT" : d.state === "starting" ? "STARTET..." : "OFFLINE";

      if (ready.value && !wasReady) {
        whitelistLoaded.value = false;
        await loadWhitelist();
      }
      if (!ready.value) {
        whitelist.value = [];
        whitelistLoaded.value = false;
      }
    } catch {
      // Netzwerkfehler beim Polling ignorieren
    }
  }

  async function start() {
    if (!known.value || running.value) return;
    running.value = true;
    status.value = "STARTET...";
    msg.value = "";
    const d = await (
      await fetch("/api/start", {
        method: "POST",
        body: JSON.stringify({ pin: pin.value }),
      })
    ).json();
    if (d.error) msg.value = d.error;
    await refresh();
  }

  async function forceStop() {
    if (!confirm("Server jetzt sauber speichern und beenden?")) return;
    stopping.value = true;
    status.value = "STOPPT...";
    msg.value = "";
    const d = await (
      await fetch("/api/stop", {
        method: "POST",
        body: JSON.stringify({ pin: pin.value }),
      })
    ).json();
    if (d.error) msg.value = d.error;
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
    refresh,
    start,
    forceStop,
    loadWhitelist,
    editWhitelist,
    resetState,
  };
}
