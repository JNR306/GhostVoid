<script setup lang="ts">
import { computed, ref, watch } from "vue";

const props = defineProps<{
  status: string;
  running: boolean;
  ready: boolean;
  playerCount: number | null;
  maxPlayers: number | null;
  players: string[] | null;
}>();

const expanded = ref(false);

const canExpand = computed(
  () => props.ready && props.players !== null
);

const starting = computed(
  () => props.running && !props.ready && props.status === "STARTET..."
);

function togglePlayers() {
  if (canExpand.value) {
    expanded.value = !expanded.value;
  }
}

watch(canExpand, (available) => {
  if (!available) expanded.value = false;
});
</script>

<template>
  <div class="box" :class="{ on: running }">
    <button
      class="status-header"
      type="button"
      :disabled="!canExpand"
      :aria-expanded="canExpand && expanded"
      aria-controls="server-player-list"
      @click="togglePlayers"
    >
      <span class="status-label">{{ status }}</span>

      <span v-if="ready" class="status-right">
        <span class="player-count">
          {{ playerCount === null ? "–" : playerCount }}/{{ maxPlayers === null ? "–" : maxPlayers }}
        </span>

        <svg
          v-if="canExpand"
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
      v-if="starting"
      class="startup-progress"
      role="progressbar"
      aria-label="Minecraft-Server wird gestartet"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <span class="startup-progress-fill"></span>
    </div>

    <div
      v-if="canExpand && expanded"
      id="server-player-list"
      class="player-list"
    >
      <p v-if="players?.length === 0" class="empty">
        Keine Spieler online
      </p>

      <ul v-else>
        <li
          v-for="player in (players ?? [])"
          :key="player"
        >
          {{ player }}
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.box {
  width: 100%;
  overflow: hidden;
  border: 2px solid var(--color-status-border);
  background: var(--color-bg);
  color: var(--color-fg);
}

.box.on {
  border-color: var(--color-primary-border);
  background: var(--color-primary-bg);
  color: var(--color-primary-fg);
}

.status-header {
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
}

.status-header:disabled {
  opacity: 1;
  cursor: default;
}

.status-header:not(:disabled) {
  cursor: pointer;
}

.status-label {
  grid-column: 2;
  justify-self: center;
}

.status-right {
  grid-column: 3;
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.startup-progress {
  position: relative;
  height: 8px;
  margin: 0 0.9rem 0.9rem;
  overflow: hidden;
  border: 2px solid var(--color-primary-border);
  background: var(--color-disabled-bg);
}

.startup-progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: 34%;
  background: var(--color-primary-bg);
  animation: startup-progress 1.6s ease-in-out infinite;
  will-change: transform;
}

@keyframes startup-progress {
  from {
    transform: translateX(-110%);
  }

  to {
    transform: translateX(320%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .startup-progress-fill {
    animation: none;
    transform: translateX(95%);
  }
}

.chevron {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 160ms ease;
}

.chevron.expanded {
  transform: rotate(180deg);
}

.player-list {
  border-top: 2px solid var(--color-primary-border);
  padding: 0.25rem 0.9rem 0.4rem;
}

.player-list ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.player-list li {
  padding: 0.55rem 0;
  font-size: 0.85rem;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.player-list li + li {
  border-top: 2px solid var(--color-primary-border);
}

.empty {
  margin: 0;
  padding: 0.55rem 0;
  font-size: 0.85rem;
  text-align: left;
}
</style>