<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import { useServer } from "../composables/useServer";
import { api } from "../api/client";
import ServerStatus from "../components/ServerStatus.vue";
import VolumeStorage from "../components/VolumeStorage.vue";
import WhitelistManager from "../components/WhitelistManager.vue";
import ServerTypeSelect from "../components/ServerTypeSelect.vue";
import ServerPresentation from "../components/ServerPresentation.vue";
import BaseButton from "../components/BaseButton.vue";
import BaseSpinner from "../components/BaseSpinner.vue";

declare const __BUILD_COMMIT__: string;
declare const __BUILD_DIRTY__: boolean;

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

type VersionInfo = {
  workerCommit: string;
  vmCommit: string | null;
  vmStatus: "offline" | "starting" | "online" | "unavailable";
};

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

const buildCommit =
  typeof __BUILD_COMMIT__ === "string" ? __BUILD_COMMIT__ : "unknown";

const buildDirty =
  typeof __BUILD_DIRTY__ === "boolean" && __BUILD_DIRTY__;

const versionInfo = ref<VersionInfo | null>(null);
const versionLoading = ref(false);

let lastVersionLoad = 0;
let timer: ReturnType<typeof setInterval>;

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
  })
    .format(startAtDate.value)
    .toLocaleUpperCase("de-DE");
});

const showAdminBanner = computed(
  () => isAdmin.value && (outageMode.value || startRestrictionActive.value),
);

const showVersionRow = computed(
  () => isTestingEnvironment || isAdmin.value,
);

const vmCommit = computed(() => {
  const commit = versionInfo.value?.vmCommit;

  if (!commit || commit.toLowerCase() === "unknown") {
    return "";
  }

  return commit.length > 7
    ? commit.slice(0, 7).toUpperCase()
    : commit.toUpperCase();
});

const showVmVersion = computed(
  () =>
    isAdmin.value &&
    versionInfo.value?.vmStatus !== "offline" &&
    !!vmCommit.value,
);

watch(activeServerType, (serverType) => {
  selectedServerType.value = serverType ?? "cx23";
});

async function loadVersionInfo() {
  if (
    !isAdmin.value ||
    versionLoading.value ||
    Date.now() - lastVersionLoad < 30_000
  ) {
    return;
  }

  versionLoading.value = true;
  lastVersionLoad = Date.now();

  try {
    const res = await api.version.$get({
      header: {},
    });

    if (!res.ok) {
      versionInfo.value = null;
      return;
    }

    versionInfo.value = await res.json();
  } catch {
    versionInfo.value = null;
  } finally {
    versionLoading.value = false;
  }
}

function shortCommit(commit: string) {
  return commit.length > 7 ? commit.slice(0, 7) : commit;
}

function handleLogout() {
  resetState();
  versionInfo.value = null;
  logout();
  router.replace({ name: "login" });
}

async function handleStart() {
  await start(selectedServerType.value);
}

onMounted(() => {
  void refresh();

  if (isAdmin.value) {
    void loadServerTypes();
    void loadVersionInfo();
  }

  timer = setInterval(() => {
    now.value = Date.now();
    void refresh();

    if (isAdmin.value && pin.value) {
      void login(pin.value);
      void loadVersionInfo();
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

  <div class="dashboard-content">
    <div v-if="initializing" class="loading-wrap">
      <BaseSpinner />
    </div>

    <template v-else>
      <div v-if="showVersionRow" class="build-info">
        <div v-if="isAdmin" class="build-info-left">
          <code :title="buildDirty ? `${buildCommit} (dirty)` : buildCommit">
            {{ shortCommit(buildCommit).toUpperCase() }}{{ buildDirty ? "*" : "" }}
          </code>
        </div>

        <span v-if="isTestingEnvironment" class="build-info-center">
          BETA
        </span>

        <div v-if="showVmVersion" class="build-info-right">
          <span>VM</span>
          <code :title="versionInfo?.vmCommit ?? undefined">
            {{ vmCommit }}
          </code>
        </div>
      </div>

      <form @submit.prevent="handleStart">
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

          <ServerPresentation v-if="ready" />
        </template>

        <p v-if="msg">{{ msg }}</p>

        <div class="meta">
          <span>{{ isAdmin ? "ADMIN" : "" }}</span>
          <BaseButton variant="link" @click="handleLogout">
            LOGOUT
          </BaseButton>
        </div>
      </form>
    </template>
  </div>
</template>

<style scoped>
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

.dashboard-content {
  width: 280px;
  display: grid;
  gap: 0.75rem;
}

.build-info {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  font-size: 0.75rem;
  text-transform: uppercase;
}

.build-info-left {
  grid-column: 1;
  justify-self: start;
  min-width: 0;
}

.build-info-center {
  grid-column: 2;
  justify-self: center;
  text-align: center;
}

.build-info-right {
  grid-column: 3;
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
}

.build-info code {
  color: var(--color-fg);
  font: inherit;
  text-transform: inherit;
}

.loading-wrap {
  width: 100%;
  display: grid;
  place-items: center;
  gap: 0.75rem;
}

form {
  width: 100%;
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