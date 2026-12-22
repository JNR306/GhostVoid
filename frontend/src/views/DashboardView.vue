<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import { useServer } from "../composables/useServer";
import { api, parseError } from "../api/client";
import ServerStatus from "../components/ServerStatus.vue";
import VolumeStorage from "../components/VolumeStorage.vue";
import WhitelistManager from "../components/WhitelistManager.vue";
import ServerTypeSelect from "../components/ServerTypeSelect.vue";
import BaseButton from "../components/BaseButton.vue";
import BaseInput from "../components/BaseInput.vue";
import BaseSpinner from "../components/BaseSpinner.vue";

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

const router = useRouter();
const { isAdmin, logout, pin, login, outageMode, serverStartAt } = useAuth();
const {
  status,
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
  volumeStorage,
  volumeStorageLoading,
  volumeStorageError,
  skipAutoStop,
  autoStopLoading,
  autoStopError,
  loadServerTypes,
  refresh,
  start,
  forceStop,
  editWhitelist,
  resetState,
  toggleAutoStop,
} = useServer();

const isTestingEnvironment = import.meta.env.VITE_APP_ENV === "testing";

const selectedServerType = ref<ServerType>("cx23");
const now = ref(Date.now());

const javaMotd = ref("");
const bedrockServerName = ref("");
const bedrockMotd = ref("");
const serverIcon = ref<string | null>(null);

const presentationLoading = ref(false);
const presentationSaving = ref(false);
const iconUploading = ref(false);
const presentationLoaded = ref(false);
const presentationError = ref("");
const presentationMessage = ref("");
const serverIconInput = ref<HTMLInputElement | null>(null);

const serverIconUrl = computed(() =>
  serverIcon.value
    ? `data:image/png;base64,${serverIcon.value}`
    : null,
);

const startAtDate = computed(() => {
  if (!serverStartAt.value) return null;

  const date = new Date(serverStartAt.value);
  return Number.isNaN(date.getTime()) ? null : date;
});

const startRestrictionActive = computed(
  () => !!startAtDate.value && startAtDate.value.getTime() > now.value,
);

const startAtText = computed(() => {
  if (!startAtDate.value) return "";

  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Berlin",
  }).format(startAtDate.value).toLocaleUpperCase("de-DE");
});

const showAdminBanner = computed(
  () => isAdmin.value && (outageMode.value || startRestrictionActive.value),
);

watch(activeServerType, (serverType) => {
  selectedServerType.value = serverType ?? "cx23";
});

watch(
  [ready, isAdmin],
  ([isReady, admin]) => {
    if (isReady && admin) {
      void loadServerPresentation();
    } else {
      presentationLoaded.value = false;
      presentationError.value = "";
      presentationMessage.value = "";
    }
  },
  { immediate: true },
);

let timer: ReturnType<typeof setInterval>;

function handleLogout() {
  resetState();
  logout();
  router.replace({ name: "login" });
}

async function handleStart() {
  await start(selectedServerType.value);
}

async function loadServerPresentation() {
  if (!isAdmin.value || !ready.value || presentationLoading.value) return;

  presentationLoading.value = true;
  presentationError.value = "";
  presentationMessage.value = "";

  try {
    const res = await api["server-presentation"].$get({
      header: {},
    });

    if (!res.ok) {
      presentationError.value = await parseError(
        res,
        "Serverdarstellung konnte nicht geladen werden",
      );
      return;
    }

    const data = await res.json();

    javaMotd.value = data.javaMotd;
    bedrockServerName.value = data.bedrockServerName;
    bedrockMotd.value = data.bedrockMotd;
    serverIcon.value = data.iconBase64;

    presentationLoaded.value = true;
  } catch {
    presentationError.value =
      "Serverdarstellung konnte nicht geladen werden.";
  } finally {
    presentationLoading.value = false;
  }
}

async function saveServerPresentation() {
  if (
    !isAdmin.value ||
    !ready.value ||
    !presentationLoaded.value ||
    presentationSaving.value
  ) {
    return;
  }

  presentationSaving.value = true;
  presentationError.value = "";
  presentationMessage.value = "";

  try {
    const res = await api["server-presentation"].$post({
      header: {},
      json: {
        javaMotd: javaMotd.value,
        bedrockServerName: bedrockServerName.value,
        bedrockMotd: bedrockMotd.value,
      },
    });

    if (!res.ok) {
      presentationError.value = await parseError(
        res,
        "Serverdarstellung konnte nicht gespeichert werden",
      );
      return;
    }

    presentationMessage.value =
      "Änderungen gespeichert. Sichtbar beim nächsten Serverstart.";
  } catch {
    presentationError.value =
      "Serverdarstellung konnte nicht gespeichert werden.";
  } finally {
    presentationSaving.value = false;
  }
}

function chooseServerIcon() {
  serverIconInput.value?.click();
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Datei konnte nicht gelesen werden."));
        return;
      }

      resolve(reader.result);
    };

    reader.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
    reader.readAsDataURL(file);
  });
}

async function handleServerIconChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];

  input.value = "";

  if (!file) return;

  presentationError.value = "";
  presentationMessage.value = "";

  if (file.type && file.type !== "image/png") {
    presentationError.value = "Bitte eine PNG-Datei auswählen.";
    return;
  }

  if (file.size > 256 * 1024) {
    presentationError.value = "Das Server-Icon darf maximal 256 KB groß sein.";
    return;
  }

  iconUploading.value = true;

  try {
    const dataUrl = await readFileAsDataUrl(file);
    const prefix = "data:image/png;base64,";

    if (!dataUrl.startsWith(prefix)) {
      presentationError.value = "Die ausgewählte Datei ist keine gültige PNG-Datei.";
      return;
    }

    const imageBase64 = dataUrl.slice(prefix.length);

    const res = await api["server-presentation"].icon.$post({
      header: {},
      json: { imageBase64 },
    });

    if (!res.ok) {
      presentationError.value = await parseError(
        res,
        "Server-Icon konnte nicht gespeichert werden",
      );
      return;
    }

    serverIcon.value = imageBase64;
    presentationMessage.value =
      "Server-Icon gespeichert. Sichtbar beim nächsten Serverstart.";
  } catch {
    presentationError.value = "Server-Icon konnte nicht gespeichert werden.";
  } finally {
    iconUploading.value = false;
  }
}

onMounted(() => {
  void refresh();

  if (isAdmin.value) {
    void loadServerTypes();
  }

  timer = setInterval(() => {
    now.value = Date.now();
    void refresh();

    if (isAdmin.value && pin.value) {
      void login(pin.value);
    }
  }, 4000);
});

onUnmounted(() => {
  clearInterval(timer);
});
</script>

<template>
  <div v-if="showAdminBanner" class="admin-banner" role="status">
    <span v-if="outageMode">STÖRUNG AKTIV</span>
    <span v-if="startRestrictionActive">
      STARTSPERRE BIS {{ startAtText }}
    </span>
  </div>

  <div
    v-if="initializing"
    class="loading-wrap"
    :class="{ 'with-admin-banner': showAdminBanner }"
  >
    <div v-if="isTestingEnvironment" class="environment-label">
      TESTUMGEBUNG
    </div>
    <BaseSpinner />
  </div>

  <form
    v-else
    :class="{ 'with-admin-banner': showAdminBanner }"
    @submit.prevent="handleStart"
  >
    <div v-if="isTestingEnvironment" class="environment-label">
      TESTUMGEBUNG
    </div>

    <ServerStatus
      :status="status"
      :running="running"
      :ready="ready"
      :player-count="playerCount"
      :max-players="maxPlayers"
      :players="players"
      :startup-progress="startupProgress"
      :startup-step="startupStep"
    />

    <VolumeStorage
      v-if="isAdmin && ready"
      :storage="volumeStorage"
      :loading="volumeStorageLoading"
      :error="volumeStorageError"
    />

    <div v-if="isAdmin && running" class="auto-stop-control">
      <BaseButton
        type="button"
        :disabled="!ready || skipAutoStop === null || autoStopLoading"
        @click="toggleAutoStop"
      >
        {{
          autoStopLoading
            ? "BITTE WARTEN..."
            : skipAutoStop === null
              ? "STATUS WIRD GELADEN..."
              : skipAutoStop
                ? "DAUERBETRIEB DEAKTIVIEREN"
                : "DAUERBETRIEB AKTIVIEREN"
        }}
      </BaseButton>

      <p v-if="autoStopError">{{ autoStopError }}</p>
    </div>

    <section v-if="isAdmin && ready" class="server-presentation">
      <h3>SERVERDARSTELLUNG</h3>

      <div class="presentation-group">
        <h4>JAVA EDITION</h4>

        <label for="java-motd">MOTD</label>
        <BaseInput
          id="java-motd"
          v-model="javaMotd"
          maxlength="256"
          placeholder="Java-MOTD"
          :disabled="presentationLoading || !presentationLoaded || presentationSaving"
        />

        <label>SERVER-ICON</label>
        <div class="server-icon-row">
          <img
            v-if="serverIconUrl"
            :src="serverIconUrl"
            alt="Aktuelles Java-Server-Icon"
            class="server-icon-preview"
          />
          <div v-else class="server-icon-empty">
            KEIN ICON
          </div>

          <div class="server-icon-action">
            <BaseButton
              type="button"
              :disabled="presentationLoading || !presentationLoaded || iconUploading"
              @click="chooseServerIcon"
            >
              {{ iconUploading ? "BITTE WARTEN..." : "ICON ÄNDERN" }}
            </BaseButton>
            <input
              ref="serverIconInput"
              type="file"
              accept="image/png"
              hidden
              @change="handleServerIconChange"
            />
          </div>
        </div>
      </div>

      <hr />

      <div class="presentation-group">
        <h4>BEDROCK EDITION</h4>

        <label for="bedrock-server-name">SERVERNAME</label>
        <BaseInput
          id="bedrock-server-name"
          v-model="bedrockServerName"
          maxlength="256"
          placeholder="Bedrock-Servername"
          :disabled="presentationLoading || !presentationLoaded || presentationSaving"
        />

        <label for="bedrock-motd">MOTD</label>
        <BaseInput
          id="bedrock-motd"
          v-model="bedrockMotd"
          maxlength="256"
          placeholder="Bedrock-MOTD"
          :disabled="presentationLoading || !presentationLoaded || presentationSaving"
        />
      </div>

      <BaseButton
        type="button"
        :disabled="presentationLoading || !presentationLoaded || presentationSaving || iconUploading"
        @click="saveServerPresentation"
      >
        {{ presentationSaving ? "BITTE WARTEN..." : "EINSTELLUNGEN SPEICHERN" }}
      </BaseButton>

      <p v-if="presentationLoading">EINSTELLUNGEN WERDEN GELADEN...</p>
      <p class="presentation-note">
        Änderungen werden gespeichert und beim nächsten Serverstart sichtbar.
      </p>
      <p v-if="presentationMessage">{{ presentationMessage }}</p>
      <p v-if="presentationError" class="presentation-error">
        {{ presentationError }}
      </p>
    </section>

    <div v-if="isAdmin" class="start-controls">
      <ServerTypeSelect
        v-model="selectedServerType"
        :options="serverTypes"
        :currency="serverTypesCurrency"
        :loading="serverTypesLoading"
        :disabled="running"
        @open="loadServerTypes"
      />

      <BaseButton type="submit" :disabled="running || serverTypesLoading">
        START
      </BaseButton>
    </div>

    <BaseButton v-else type="submit" :disabled="running">
      START
    </BaseButton>

    <p v-if="serverTypesError">{{ serverTypesError }}</p>

    <template v-if="isAdmin">
      <hr />
      <BaseButton
        variant="danger"
        :disabled="!running || stopping"
        @click="forceStop"
      >
        STOPP
      </BaseButton>

      <WhitelistManager
        v-if="ready"
        :whitelist="whitelist"
        @add="(p) => editWhitelist('add', p)"
        @remove="(p) => editWhitelist('remove', p)"
      />
    </template>

    <p v-if="msg">{{ msg }}</p>

    <div class="meta">
      <span>{{ isAdmin ? "ADMIN" : "" }}</span>
      <BaseButton variant="link" @click="handleLogout">LOGOUT</BaseButton>
    </div>
  </form>
</template>

<style scoped>
.environment-label {
  color: var(--color-text-secondary);
  opacity: 0.65;
  font-size: 0.65rem;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-align: center;
}

.admin-banner {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  padding: 0.7rem 1rem;
  border-bottom: 2px solid var(--color-divider-border);
  background: var(--color-background, transparent);
  font-size: 0.75rem;
  text-align: center;
  text-transform: uppercase;
}

.with-admin-banner {
  margin-top: 5rem;
}

form {
  width: 280px;
  display: grid;
  gap: 0.75rem;
}

.start-controls {
  --start-controls-gap: 0.5rem;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--start-controls-gap);
  align-items: stretch;
}

.start-controls > * {
  min-width: 0;
}

.auto-stop-control {
  display: grid;
  gap: 0.5rem;
  text-align: center;
}

.server-presentation {
  display: grid;
  gap: 0.75rem;
  padding: 0.75rem;
  border: 2px solid var(--color-divider-border);
}

.server-presentation h3,
.presentation-group h4 {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-align: center;
}

.presentation-group {
  display: grid;
  gap: 0.5rem;
}

.presentation-group h4 {
  margin-bottom: 0.25rem;
}

.presentation-group label {
  font-size: 0.7rem;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-align: center;
}

.server-icon-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
}

.server-icon-preview,
.server-icon-empty {
  width: 64px;
  height: 64px;
  flex: 0 0 64px;
  border: 2px solid var(--color-input-border);
  object-fit: cover;
  image-rendering: pixelated;
}

.server-icon-empty {
  display: grid;
  place-items: center;
  font-size: 0.55rem;
  text-align: center;
}

.server-icon-action {
  flex: 1;
  min-width: 0;
}

.presentation-note {
  opacity: 0.7;
}

.presentation-error {
  color: var(--color-danger-fg);
}

hr {
  border: none;
  border-top: 2px solid var(--color-divider-border);
  margin: 0.25rem 0;
}

.meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.75rem;
  margin-top: 0.25rem;
}

p {
  font-weight: 400;
  font-size: 0.85rem;
  text-align: center;
}
</style>