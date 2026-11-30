import { ref, computed } from "vue";

const pin = ref(localStorage.getItem("mc_pin") || "");
const authed = ref(false);
const isAdmin = ref(false);
const checking = ref(false);
const authError = ref("");

export function useAuth() {
  const hasStoredPin = computed(() => !!pin.value);

  async function login(candidate: string): Promise<boolean> {
    if (!candidate || checking.value) return false;
    checking.value = true;
    authError.value = "";
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        body: JSON.stringify({ pin: candidate }),
      });
      if (!res.ok) {
        pin.value = "";
        authed.value = false;
        isAdmin.value = false;
        localStorage.removeItem("mc_pin");
        authError.value = "Falsche PIN";
        return false;
      }
      const d = await res.json();
      pin.value = candidate;
      authed.value = true;
      isAdmin.value = !!d.admin;
      localStorage.setItem("mc_pin", candidate);
      return true;
    } finally {
      checking.value = false;
    }
  }

  function logout() {
    pin.value = "";
    authed.value = false;
    isAdmin.value = false;
    checking.value = false;
    authError.value = "";
    localStorage.removeItem("mc_pin");
  }

  function extractHashPin(): string | null {
    const h = new URLSearchParams(location.hash.slice(1)).get("pin");
    if (!h) return null;
    history.replaceState(null, "", location.pathname);
    return h;
  }

  return {
    pin,
    authed,
    isAdmin,
    checking,
    authError,
    hasStoredPin,
    login,
    logout,
    extractHashPin,
  };
}
