<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import { useServer } from "../composables/useServer";
import ServerStatus from "../components/ServerStatus.vue";
import WhitelistManager from "../components/WhitelistManager.vue";
import BaseButton from "../components/BaseButton.vue";
import BaseSpinner from "../components/BaseSpinner.vue";

const router = useRouter();
const { isAdmin, logout } = useAuth();
const {
  status,
  known,
  running,
  ready,
  stopping,
  msg,
  whitelist,
  refresh,
  start,
  forceStop,
  loadWhitelist,
  editWhitelist,
  resetState,
} = useServer();

let timer: ReturnType<typeof setInterval>;

function handleLogout() {
  resetState();
  logout();
  router.replace({ name: "login" });
}

onMounted(async () => {
  await refresh();
  if (isAdmin.value && ready.value) {
    await loadWhitelist();
  }
  timer = setInterval(refresh, 4000);
});

onUnmounted(() => {
  clearInterval(timer);
});
</script>

<template>
  <div v-if="!known" class="loading-wrap">
    <BaseSpinner />
  </div>

  <form v-else @submit.prevent="start">
    <ServerStatus :status="status" :running="running" />

    <BaseButton type="submit" :disabled="running">START</BaseButton>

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
hr {
  border: none;
  border-top: 2px solid #000;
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
