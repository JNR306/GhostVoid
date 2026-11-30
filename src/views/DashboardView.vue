<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import { useServer } from "../composables/useServer";
import ServerStatus from "../components/ServerStatus.vue";
import WhitelistManager from "../components/WhitelistManager.vue";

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
  <form @submit.prevent="start">
    <ServerStatus :status="status" :running="running" />

    <button :disabled="!known || running">START</button>

    <template v-if="isAdmin">
      <hr />
      <button
        type="button"
        class="danger"
        :disabled="!known || !running || stopping"
        @click="forceStop"
      >
        FORCE STOP
      </button>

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
      <button type="button" class="link" @click="handleLogout">LOGOUT</button>
    </div>
  </form>
</template>

<style scoped>
form {
  width: 280px;
  display: grid;
  gap: 0.75rem;
}
button {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid #000;
  font: inherit;
  text-align: center;
  background: #000;
  color: #fff;
  letter-spacing: 0.1em;
  cursor: pointer;
}
button:disabled {
  background: #e5e5e5;
  border-color: #999;
  color: #777;
  cursor: not-allowed;
}
.danger {
  background: #fff;
  color: #000;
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
.link {
  width: auto;
  padding: 0;
  border: none;
  background: none;
  color: #000;
  text-decoration: underline;
  font-size: 0.75rem;
}
p {
  font-weight: 400;
  font-size: 0.85rem;
  text-align: center;
}
</style>
