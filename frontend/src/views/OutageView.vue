<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import BaseButton from "../components/BaseButton.vue";

const router = useRouter();
const {
  pin,
  locked,
  outageMode,
  authed,
  isAdmin,
  checking,
  login,
  logout,
} = useAuth();

let refreshTimer: ReturnType<typeof setInterval> | undefined;
let checkingAccess = false;

async function checkAccess() {
  if (checkingAccess || checking.value || !pin.value) return;

  checkingAccess = true;

  try {
    const valid = await login(pin.value);

    if (valid && authed.value && (isAdmin.value || !outageMode.value)) {
      await router.replace({
        name: !isAdmin.value && locked.value ? "waiting" : "dashboard",
      });
    }
  } catch {
  } finally {
    checkingAccess = false;
  }
}

function handleLogout() {
  logout();
  router.replace({ name: "login" });
}

onMounted(() => {
  checkAccess();
  refreshTimer = setInterval(checkAccess, 5000);
});

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer);
});
</script>

<template>
  <main class="waiting">
    <p class="label">VORÜBERGEHENDE STÖRUNG</p>
    <p class="message">
      Der Server ist derzeit nicht erreichbar. Bitte versuche es später erneut.
    </p>

    <div class="meta">
      <BaseButton variant="link" @click="handleLogout">LOGOUT</BaseButton>
    </div>
  </main>
</template>

<style scoped>
.waiting {
  width: 280px;
  display: grid;
  gap: 0.75rem;
}

.label {
  font-size: 0.95rem;
  text-align: center;
}

.message {
  font-weight: 400;
  font-size: 0.85rem;
  text-align: center;
  line-height: 1.5;
}

.meta {
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 0.75rem;
  margin-top: 0.25rem;
}
</style>