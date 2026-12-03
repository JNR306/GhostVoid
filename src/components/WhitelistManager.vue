<script setup lang="ts">
import { ref } from "vue";
import BaseButton from "./BaseButton.vue";
import BaseInput from "./BaseInput.vue";

defineProps<{
  whitelist: string[];
}>();

const emit = defineEmits<{
  add: [player: string];
  remove: [player: string];
}>();

const newPlayer = ref("");

function handleAdd() {
  if (!newPlayer.value.trim()) return;
  emit("add", newPlayer.value);
  newPlayer.value = "";
}
</script>

<template>
  <div class="wl-wrap">
    <div class="row">
      <BaseInput
        v-model="newPlayer"
        placeholder="SPIELER"
        maxlength="16"
        @keydown.enter.prevent="handleAdd"
      />
      <BaseButton compact @click="handleAdd">+</BaseButton>
    </div>

    <div v-for="p in whitelist" :key="p" class="row">
      <div class="wl-name">{{ p }}</div>
      <BaseButton variant="danger" compact @click="emit('remove', p)">×</BaseButton>
    </div>
  </div>
</template>

<style scoped>
.wl-wrap {
  display: grid;
  gap: 0.75rem;
}

.row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.5rem;
}

.wl-name {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid var(--color-whitelist-border);
  background: var(--color-bg);
  color: var(--color-fg);
  font: inherit;
  text-align: center;
  letter-spacing: 0.05em;
  display: grid;
  place-items: center;
}
</style>