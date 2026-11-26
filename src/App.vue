<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";

const status = ref("...");
const running = ref(false);
const pin = ref("");
const msg = ref("");
let timer: ReturnType<typeof setInterval>;

async function refresh() {
  const d = await (await fetch("/api/status")).json();
  running.value = !!d.running;
  status.value = d.running ? `ONLINE (${d.status.toUpperCase()})` : "OFFLINE";
}

async function start() {
  running.value = true;
  msg.value = "";
  const d = await (
    await fetch("/api/start", {
      method: "POST",
      body: JSON.stringify({ pin: pin.value }),
    })
  ).json();
  if (d.error) msg.value = d.error;
  refresh();
}

onMounted(() => {
  refresh();
  timer = setInterval(refresh, 10000);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <form @submit.prevent="start">
    <div class="box" :class="{ on: running }">{{ status }}</div>
    <input v-model="pin" type="password" inputmode="numeric" placeholder="PIN" required />
    <button :disabled="running">START</button>
    <p v-if="msg">{{ msg }}</p>
  </form>
</template>

<style>
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
#app {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  font: 700 0.95rem ui-monospace, monospace;
}
</style>

<style scoped>
form {
  width: 280px;
  display: grid;
  gap: 0.75rem;
}
.box, input, button {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid #000;
  font: inherit;
  text-align: center;
}
.on, button {
  background: #000;
  color: #fff;
}
button {
  letter-spacing: 0.1em;
  cursor: pointer;
}
button:disabled {
  background: #e5e5e5;
  border-color: #999;
  color: #777;
  cursor: not-allowed;
}
input {
  letter-spacing: 0.25em;
  outline: none;
}
p {
  font-weight: 400;
  font-size: 0.85rem;
  text-align: center;
}
</style>
