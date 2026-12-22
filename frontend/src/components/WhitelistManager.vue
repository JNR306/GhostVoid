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
const expanded = ref(false);
const addExpanded = ref(false);
const unavailablePlayerHeads = ref<Set<string>>(new Set());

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
  if (!window.confirm(`${entry.name} wirklich von der Whitelist entfernen?`)) {
    return;
  }

  emit(
    "remove",
    entry.type === "bedrock"
      ? `bedrock:${entry.uuid}`
      : entry.name
  );
}

function playerHeadUrl(entry: WhitelistEntry) {
  return `https://mc-heads.net/avatar/${encodeURIComponent(entry.uuid)}/32`;
}

function markPlayerHeadUnavailable(entry: WhitelistEntry) {
  unavailablePlayerHeads.value = new Set([
    ...unavailablePlayerHeads.value,
    entry.uuid,
  ]);
}

function playerInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || "?";
}
</script>

<template>
  <div class="wl-wrap">
    <div class="box">
      <button
        class="wl-header"
        type="button"
        :aria-expanded="expanded"
        aria-controls="whitelist-content"
        @click="expanded = !expanded"
      >
        <span class="wl-label">WHITELIST</span>

        <span class="wl-right">
          <span class="wl-count">{{ whitelist.length }}</span>

          <svg
            class="chevron"
            :class="{ expanded }"
            viewBox="0 0 16 16"
            aria-hidden="true"
          >
            <path d="m3.5 6 4.5 4 4.5-4" />
          </svg>
        </span>
      </button>

      <div
        v-if="expanded"
        id="whitelist-content"
        class="wl-content"
      >
        <p v-if="whitelist.length === 0" class="empty">
          Keine Spieler auf der Whitelist
        </p>

        <div
          v-for="p in whitelist"
          :key="p.uuid"
          class="wl-row"
        >
          <div class="wl-player">
            <img
              v-if="!unavailablePlayerHeads.has(p.uuid)"
              class="wl-head"
              :src="playerHeadUrl(p)"
              alt=""
              loading="lazy"
              decoding="async"
              @error="markPlayerHeadUnavailable(p)"
            />
            <span
              v-else
              class="wl-head wl-head-fallback"
              aria-hidden="true"
            >
              {{ playerInitial(p.name) }}
            </span>

            <div class="wl-player-info">
              <span class="wl-name">{{ p.name }}</span>
              <span class="wl-type">
                {{ p.type === "bedrock" ? "BEDROCK" : "JAVA" }}
              </span>
            </div>
          </div>

          <button
            class="remove-button"
            type="button"
            :aria-label="`${p.name} von der Whitelist entfernen`"
            @click="handleRemove(p)"
          >
            ×
          </button>
        </div>
      </div>
    </div>

    <div class="box">
      <button
        class="wl-header"
        type="button"
        :aria-expanded="addExpanded"
        aria-controls="whitelist-add-content"
        @click="addExpanded = !addExpanded"
      >
        <span class="wl-label">SPIELER HINZUFÜGEN</span>

        <span class="wl-right">
          <svg
            class="chevron"
            :class="{ expanded: addExpanded }"
            viewBox="0 0 16 16"
            aria-hidden="true"
          >
            <path d="m3.5 6 4.5 4 4.5-4" />
          </svg>
        </span>
      </button>

      <div
        v-if="addExpanded"
        id="whitelist-add-content"
        class="add-content"
      >
        <div class="type-toggle">
          <button
            type="button"
            :class="{ active: playerType === 'java' }"
            :aria-pressed="playerType === 'java'"
            @click="playerType = 'java'"
          >
            JAVA
          </button>

          <button
            type="button"
            :class="{ active: playerType === 'bedrock' }"
            :aria-pressed="playerType === 'bedrock'"
            @click="playerType = 'bedrock'"
          >
            BEDROCK
          </button>
        </div>

        <div class="wl-input-row">
          <BaseInput
            v-model="newPlayer"
            :placeholder="playerType === 'bedrock' ? 'GAMERTAG' : 'SPIELERNAME'"
            maxlength="16"
            @keydown.enter.prevent="handleAdd"
          />

          <BaseButton compact @click="handleAdd">+</BaseButton>
        </div>

        <div v-if="playerType === 'bedrock'" class="wl-help">
          Der Bedrock-Spieler muss zuvor mindestens einmal einem Geyser-Server beigetreten sein.
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wl-wrap {
  display: grid;
  gap: 0.75rem;
  width: 100%;
  min-width: 0;
}

.box {
  width: 100%;
  min-width: 0;
  overflow: hidden;
  border: 2px solid var(--color-whitelist-border);
  background: var(--color-bg);
  color: var(--color-fg);
}

.wl-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  width: 100%;
  min-height: 48px;
  padding: 0.75rem 0.9rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: center;
  cursor: pointer;
}

.wl-label {
  grid-column: 2;
  justify-self: center;
}

.wl-right {
  grid-column: 3;
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.wl-count {
  min-width: 1ch;
}

.chevron {
  display: block;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  transform-origin: center;
  transition: transform 160ms ease;
}

.chevron.expanded {
  transform: rotate(180deg);
}

.wl-content {
  min-width: 0;
  padding: 0.4rem 1rem 0.55rem;
  border-top: 2px solid var(--color-whitelist-border);
}

.wl-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 40px;
  align-items: center;
  gap: 0.9rem;
  min-width: 0;
  padding: 0.85rem 0;
}

.wl-row + .wl-row {
  border-top: 2px solid var(--color-whitelist-border);
}

.wl-player {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  min-width: 0;
}

.wl-player-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.3rem;
  min-width: 0;
}

.wl-head {
  display: block;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  box-sizing: border-box;
  border: 2px solid var(--color-whitelist-border);
  background: var(--color-disabled-bg);
}

.wl-head:not(.wl-head-fallback) {
  object-fit: cover;
  image-rendering: pixelated;
}

.wl-head-fallback {
  display: grid;
  place-items: center;
  font-size: 0.9rem;
  font-weight: 600;
}

.wl-name {
  width: 100%;
  min-width: 0;
  color: var(--color-fg);
  font-size: 0.9rem;
  line-height: 1.4;
  letter-spacing: 0.025em;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wl-type {
  color: var(--color-disabled-fg);
  font-size: 0.7rem;
  letter-spacing: 0.07em;
}

.remove-button {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 2px solid var(--color-danger-border);
  border-radius: 0;
  background: transparent;
  color: var(--color-danger-border);
  font: inherit;
  font-size: 1.55rem;
  line-height: 1;
  cursor: pointer;
}

.remove-button:hover {
  background: var(--color-danger-bg);
  color: var(--color-danger-fg);
}

.empty {
  margin: 0;
  padding: 1rem 0;
  color: var(--color-disabled-fg);
  font-size: 0.85rem;
  text-align: center;
}

.add-content {
  display: grid;
  gap: 1rem;
  min-width: 0;
  padding: 1rem;
  border-top: 2px solid var(--color-whitelist-border);
}

.type-toggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  width: 100%;
  max-width: 20rem;
  border-bottom: 2px solid var(--color-whitelist-border);
}

.type-toggle button {
  position: relative;
  min-width: 0;
  padding: 0.7rem 0.5rem;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-disabled-fg);
  font: inherit;
  font-size: 0.8rem;
  letter-spacing: 0.06em;
  cursor: pointer;
}

.type-toggle button.active {
  color: var(--color-fg);
}

.type-toggle button.active::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  background: var(--color-primary-border);
  content: "";
}

.wl-input-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: stretch;
  gap: 0.65rem;
  min-width: 0;
}

.wl-help {
  margin: 0;
  color: var(--color-disabled-fg);
  font-size: 0.75rem;
  line-height: 1.5;
  text-align: center;
  text-transform: uppercase;
}
</style>