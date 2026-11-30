import { ref, computed } from "vue";
import { api } from "../api/client";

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
      const res = await api.auth.$post({ json: { pin: candidate } });
      if (!res.ok) {
        logout();
        authError.value = "Falsche PIN";
        return false;
      }

      const data = await res.json();
      pin.value = candidate;
      authed.value = true;
      isAdmin.value = data.admin;
      localStorage.setItem("mc_pin", candidate);
      return true;
    } catch {
      authError.value = "Netzwerkfehler";
      return false;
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

  return { pin, authed, isAdmin, checking, authError, hasStoredPin, login, logout, extractHashPin };
}
