<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import { useServer } from "../composables/useServer";
import ServerStatus from "../components/ServerStatus.vue";
import VolumeStorage from "../components/VolumeStorage.vue";
import WhitelistManager from "../components/WhitelistManager.vue";
import ServerTypeSelect from "../components/ServerTypeSelect.vue";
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
const { isAdmin, logout } = useAuth();
const {
  status,
  running,
  activeServerType,
  ready,
  stopping,
  initializing,
  msg,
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
  loadServerTypes,
  refresh,
  start,
  forceStop,
  editWhitelist,
  resetState,
} = useServer();

const selectedServerType = ref<ServerType>("cx23");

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
    void refresh();
  }, 4000);
});

onUnmounted(() => {
  clearInterval(timer);
});
</script>

<template>
  <div v-if="initializing" class="loading-wrap">
    <BaseSpinner />
  </div>

  <form v-else @submit.prevent="handleStart">
    <ServerStatus
      :status="status"
      :running="running"
      :ready="ready"
      :player-count="playerCount"
      :max-players="maxPlayers"
      :players="players"
    />

    <VolumeStorage
      v-if="isAdmin && ready"
      :storage="volumeStorage"
      :loading="volumeStorageLoading"
      :error="volumeStorageError"
    />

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
        FORCE STOP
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
.loading-wrap {
  display: grid;
  place-items: center;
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