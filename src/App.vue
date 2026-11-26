<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";

const pin = ref(localStorage.getItem("mc_pin") || "");
const hasPin = ref(!!pin.value);
const isAdmin = ref(false);

async function checkAdmin() {
  if (!pin.value) return (isAdmin.value = false);
  const d = await (
    await fetch("/api/auth", {
      method: "POST",
      body: JSON.stringify({ pin: pin.value }),
    })
  ).json();
  isAdmin.value = !!d.admin;
}

function applyHashPin() {
  const h = new URLSearchParams(location.hash.slice(1)).get("pin");
  if (!h) return;
  pin.value = h;
  hasPin.value = true;
  localStorage.setItem("mc_pin", h);
  history.replaceState(null, "", "/");
  checkAdmin();
}
applyHashPin();

const status = ref("...");
const running = ref(false);
const stopping = ref(false);
const msg = ref("");
let timer: ReturnType<typeof setInterval>;

async function refresh() {
  const d = await (await fetch("/api/status")).json();
  running.value = d.state !== "offline";
  status.value = d.state === "ready" ? "BEREIT" : d.state === "starting" ? "STARTET..." : "OFFLINE";
}

async function start() {
  running.value = true;
  status.value = "STARTET...";
  msg.value = "";
  const d = await (
    await fetch("/api/start", {
      method: "POST",
      body: JSON.stringify({ pin: pin.value }),
    })
  ).json();
  if (d.error) {
    msg.value = d.error;
    pin.value = "";
    hasPin.value = false;
    isAdmin.value = false;
    localStorage.removeItem("mc_pin");
  } else {
    hasPin.value = true;
    isAdmin.value = !!d.admin;
    localStorage.setItem("mc_pin", pin.value);
  }
  refresh();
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
  refresh();
}

onMounted(() => {
  checkAdmin();
  refresh();
  timer = setInterval(refresh, 4000);
  window.addEventListener("hashchange", applyHashPin);
});
onUnmounted(() => {
  clearInterval(timer);
  window.removeEventListener("hashchange", applyHashPin);
});
</script>

<template>
  <form @submit.prevent="start">
    <div class="box" :class="{ on: running }">{{ status }}</div>
    <input v-if="!hasPin" v-model="pin" type="password" inputmode="numeric" placeholder="PIN" required />
    <button :disabled="running">START</button>

    <template v-if="isAdmin">
      <hr />
      <button type="button" class="danger" :disabled="!running || stopping" @click="forceStop">
        FORCE STOP
      </button>
    </template>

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
.danger {
  background: #fff;
  color: #000;
}
hr {
  border: none;
  border-top: 2px solid #000;
  margin: 0.25rem 0;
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
