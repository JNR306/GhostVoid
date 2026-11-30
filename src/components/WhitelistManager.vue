<script setup lang="ts">
import { ref } from "vue";
import BaseButton from "./BaseButton.vue";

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
      <input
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
  grid-template-columns: 1fr 48px;
  gap: 0.5rem;
}
input,
.wl-name {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid #000;
  font: inherit;
  text-align: center;
  letter-spacing: 0.05em;
}
input {
  outline: none;
}
.wl-name {
  font-size: 0.85rem;
  display: grid;
  place-items: center;
}
</style>
