<script setup lang="ts">
import { ref } from "vue";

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
      <button type="button" @click="handleAdd">+</button>
    </div>

    <div v-for="p in whitelist" :key="p" class="wl-item">
      <span>{{ p }}</span>
      <button type="button" class="del" @click="emit('remove', p)">×</button>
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
button {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid #000;
  font: inherit;
  text-align: center;
}
input {
  letter-spacing: 0.05em;
  outline: none;
}
button {
  background: #000;
  color: #fff;
  letter-spacing: 0.1em;
  cursor: pointer;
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
</style>
