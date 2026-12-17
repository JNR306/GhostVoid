<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth";
import BaseInput from "../components/BaseInput.vue";

const router = useRouter();
const { pin, authed, checking, authError, login, extractHashPin } = useAuth();
const pinInput = ref<InstanceType<typeof BaseInput> | null>(null);

const isTestingEnvironment = import.meta.env.VITE_APP_ENV === "testing";

async function submitPin(candidate: string) {
  const ok = await login(candidate);
  if (ok) {
    router.replace({ name: "dashboard" });
  } else {
    pinInput.value?.focus();
  }
}

function handleHashPin() {
  const h = extractHashPin();
  if (h) submitPin(h);
}

watch(pin, (val) => {
  if (!authed.value && val.length === 10) {
    submitPin(val);
  }
});

onMounted(() => {
  const hashPin = extractHashPin();
  if (hashPin) {
    submitPin(hashPin);
  } else if (pin.value) {
    submitPin(pin.value);
  } else {
    pinInput.value?.focus();
  }

  window.addEventListener("hashchange", handleHashPin);
});

onUnmounted(() => {
  window.removeEventListener("hashchange", handleHashPin);
});
</script>

<template>
  <form @submit.prevent="submitPin(pin)">
    <div v-if="isTestingEnvironment" class="environment-label">
      TESTUMGEBUNG
    </div>

    <BaseInput
      ref="pinInput"
      v-model="pin"
      variant="pin"
      type="password"
      inputmode="text"
      maxlength="10"
      placeholder="PIN"
      :disabled="checking"
      autofocus
      required
    />
    <p v-if="authError">{{ authError }}</p>
  </form>
</template>

<style scoped>
form {
  width: 280px;
  display: grid;
  gap: 0.75rem;
}

.environment-label {
  color: var(--color-text-secondary);
  opacity: 0.65;
  font-size: 0.65rem;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-align: center;
}

p {
  font-weight: 400;
  font-size: 0.85rem;
  text-align: center;
}
</style>