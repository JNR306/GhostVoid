<script setup lang="ts">
import { ref } from "vue";
import BaseButton from "./BaseButton.vue";
import BaseInput from "./BaseInput.vue";

type WhitelistEntry = {
  name: string;
  type: "java" | "bedrock";
  uuid: string;
};

defineProps<{
  whitelist: WhitelistEntry[];
}>();

const emit = defineEmits<{
  add: [player: string];
  remove: [player: string];
}>();

const newPlayer = ref("");
const playerType = ref<"java" | "bedrock">("java");

function handleAdd() {
  if (!newPlayer.value.trim()) return;

  emit(
    "add",
    playerType.value === "bedrock"
      ? `bedrock:${newPlayer.value}`
      : newPlayer.value
  );

  newPlayer.value = "";
}

function handleRemove(entry: WhitelistEntry) {
  emit(
    "remove",
    entry.type === "bedrock"
      ? `bedrock:${entry.uuid}`
      : entry.name
  );
}
</script>

<template>
  <div class="wl-wrap">
    <div class="type-toggle">
      <button
        type="button"
        :class="{ active: playerType === 'java' }"
        @click="playerType = 'java'"
      >
        JAVA
      </button>
      <button
        type="button"
        :class="{ active: playerType === 'bedrock' }"
        @click="playerType = 'bedrock'"
      >
        BEDROCK
      </button>
    </div>

    <div class="row">
      <BaseInput
        v-model="newPlayer"
        :placeholder="playerType === 'bedrock' ? 'GAMERTAG' : 'SPIELER'"
        maxlength="16"
        @keydown.enter.prevent="handleAdd"
      />
      <BaseButton compact @click="handleAdd">+</BaseButton>
    </div>

    <div v-if="playerType === 'bedrock'" class="wl-help">
      Der Bedrock-Spieler muss zuvor mindestens einmal einem Geyser-Server beigetreten sein.
    </div>

    <div v-for="p in whitelist" :key="p.uuid" class="row">
      <div class="wl-entry">
        <div class="wl-name">{{ p.name }}</div>
        <div class="wl-type">{{ p.type === "bedrock" ? "BEDROCK" : "JAVA" }}</div>
      </div>
      <BaseButton variant="danger" compact @click="handleRemove(p)">×</BaseButton>
    </div>
  </div>
</template>

<style scoped>
.wl-wrap {
  display: grid;
  gap: 0.75rem;
}

.type-toggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.type-toggle button {
  padding: 0.7rem;
  border: 2px solid var(--color-whitelist-border);
  background: var(--color-bg);
  color: var(--color-fg);
  font: inherit;
  letter-spacing: 0.05em;
  cursor: pointer;
}

.type-toggle button.active {
  background: var(--color-primary-bg);
  color: var(--color-primary-fg);
  border-color: var(--color-primary-border);
}

.row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.5rem;
}

.wl-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  min-width: 0;
  padding: 0.9rem;
  border: 2px solid var(--color-whitelist-border);
  background: var(--color-bg);
  color: var(--color-fg);
}

.wl-name {
  min-width: 0;
  overflow-wrap: anywhere;
  letter-spacing: 0.05em;
}

.wl-type {
  flex-shrink: 0;
  color: var(--color-disabled-fg);
  font-size: 0.72em;
  letter-spacing: 0.05em;
}

.wl-help {
  color: var(--color-disabled-fg);
  font-size: 0.85em;
  line-height: 1.4;
}
</style>