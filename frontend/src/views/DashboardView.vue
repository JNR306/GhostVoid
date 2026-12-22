<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import { useServer } from "../composables/useServer";
import ServerStatus from "../components/ServerStatus.vue";
import VolumeStorage from "../components/VolumeStorage.vue";
import WhitelistManager from "../components/WhitelistManager.vue";
import ServerTypeSelect from "../components/ServerTypeSelect.vue";
import ServerPresentation from "../components/ServerPresentation.vue";
import BaseButton from "../components/BaseButton.vue";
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

let timer: ReturnType<typeof setInterval>;

function handleLogout() {
  resetState();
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

.loading-wrap {
  display: grid;
  place-items: center;
  gap: 0.75rem;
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