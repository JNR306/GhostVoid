<script setup lang="ts">
import { ref, watch, nextTick, onMounted, onUnmounted } from "vue";

const pin = ref(localStorage.getItem("mc_pin") || "");
const pinInput = ref<HTMLInputElement | null>(null);
const authed = ref(false);
const isAdmin = ref(false);
const checking = ref(false);

const status = ref("...");
const known = ref(false);
const running = ref(false);
const ready = ref(false);
const stopping = ref(false);
const msg = ref("");
const whitelist = ref<string[]>([]);
const newPlayer = ref("");
let timer: ReturnType<typeof setInterval>;

async function login(candidate: string) {
  if (!candidate || checking.value) return;
  checking.value = true;
  msg.value = "";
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
      msg.value = "Falsche PIN";
      return;
    }
    const d = await res.json();
    pin.value = candidate;
    authed.value = true;
    isAdmin.value = !!d.admin;
    localStorage.setItem("mc_pin", candidate);
    await refresh();
    if (isAdmin.value && ready.value) loadWhitelist();
  } finally {
    checking.value = false;
  }
}

async function logout() {
  pin.value = "";
  authed.value = false;
  isAdmin.value = false;
  checking.value = false;
  known.value = false;
  running.value = false;
  ready.value = false;
  status.value = "...";
  whitelist.value = [];
  msg.value = "";
  localStorage.removeItem("mc_pin");
  await nextTick();
  pinInput.value?.focus();
}

function applyHashPin() {
  const h = new URLSearchParams(location.hash.slice(1)).get("pin");
  if (!h) return false;
  history.replaceState(null, "", "/");
  login(h);
  return true;
}

watch(pin, (val) => {
  if (!authed.value && val.length === 6) {
    login(val);
  }
});

async function loadWhitelist() {
  if (!isAdmin.value || !ready.value) return;
  const res = await fetch("/api/whitelist", { headers: { "X-Pin": pin.value } });
  if (res.ok) whitelist.value = (await res.json()).whitelist || [];
}

async function editWhitelist(action: "add" | "remove", player: string) {
  const name = player.trim();
  if (!name) return;
  const res = await fetch("/api/whitelist", {
    method: "POST",
    headers: { "X-Pin": pin.value, "Content-Type": "application/json" },
    body: JSON.stringify({ action, player: name }),
  });
  if (res.ok) {
    if (action === "add") newPlayer.value = "";
    await loadWhitelist();
  } else {
    msg.value = "Whitelist-Fehler";
  }
}

async function refresh() {
  if (!authed.value) return;
  try {
    const res = await fetch("/api/status");
    if (res.status === 204 || !res.ok) return;
    const d = await res.json();
    if (!d.state) return;

    known.value = true;
    running.value = d.state !== "offline";
    const wasReady = ready.value;
    ready.value = d.state === "ready";
    status.value = ready.value ? "BEREIT" : d.state === "starting" ? "STARTET..." : "OFFLINE";
    if (ready.value && !wasReady) loadWhitelist();
    if (!ready.value) whitelist.value = [];
  } catch {
    
  }
}

async function start() {
  if (!known.value || running.value) return;
  running.value = true;
  status.value = "STARTET...";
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
  if (!applyHashPin() && pin.value) {
    login(pin.value);
  }
  timer = setInterval(refresh, 4000);
  window.addEventListener("hashchange", applyHashPin);
});
onUnmounted(() => {
  clearInterval(timer);
  window.removeEventListener("hashchange", applyHashPin);
});
</script>

<template>
  <form v-if="!authed" @submit.prevent="login(pin)">
    <input
      ref="pinInput"
      v-model="pin"
      type="password"
      inputmode="numeric"
      maxlength="6"
      placeholder="PIN"
      :disabled="checking"
      autofocus
      required
    />
    <p v-if="msg">{{ msg }}</p>
  </form>

  <form v-else @submit.prevent="start">
    <div class="box" :class="{ on: running }">{{ status }}</div>
    <button :disabled="!known || running">START</button>

    <template v-if="isAdmin">
      <hr />
      <button type="button" class="danger" :disabled="!known || !running || stopping" @click="forceStop">
        FORCE STOP
      </button>

      <template v-if="ready">
        <div class="row">
          <input v-model="newPlayer" placeholder="SPIELER" maxlength="16" />
          <button type="button" @click="editWhitelist('add', newPlayer)">+</button>
        </div>
        <div v-for="p in whitelist" :key="p" class="wl-item">
          <span>{{ p }}</span>
          <button type="button" class="del" @click="editWhitelist('remove', p)">×</button>
        </div>
      </template>
    </template>

    <p v-if="msg">{{ msg }}</p>

    <div class="meta">
      <span>{{ isAdmin ? "ADMIN" : "" }}</span>
      <button type="button" class="link" @click="logout">LOGOUT</button>
    </div>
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
.row {
  display: grid;
  grid-template-columns: 1fr 48px;
  gap: 0.5rem;
}
.row input {
  letter-spacing: 0.05em;
}
.row button {
  padding: 0.9rem 0;
}
.wl-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border: 2px solid #000;
  padding-left: 0.75rem;
  font-size: 0.85rem;
}
.del {
  width: 40px;
  padding: 0.55rem 0;
  border: none;
  border-left: 2px solid #000;
  background: #fff;
  color: #000;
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
