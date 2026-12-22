
<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";

type StartupStep = "preparation" | "setup" | "server";

type OnlinePlayer = {
  name: string;
  uuid?: string;
};

const props = defineProps<{
  status: string;
  running: boolean;
  ready: boolean;
  playerCount: number | null;
  maxPlayers: number | null;
  players: OnlinePlayer[] | null;
  startupProgress: number;
  startupStep: StartupStep;
}>();

const expanded = ref(false);
const unavailablePlayerHeads = ref<Set<string>>(new Set());

const canExpand = computed(
  () => props.ready && props.players !== null,
);

const starting = computed(
  () => props.running && !props.ready && props.status === "STARTET...",
);

const progressValue = computed(() =>
  Math.min(100, Math.max(0, props.startupProgress)),
);

const simulatedProgress = ref(progressValue.value);

const phaseCeilings: Record<StartupStep, number> = {
  preparation: 57,
  setup: 65,
  server: 98,
};

const phaseRates: Record<StartupStep, number> = {
  preparation: 0.65,
  setup: 1.5,
  server: 0.37,
};

let progressTimer: ReturnType<typeof setInterval> | undefined;
let lastAnimationAt = 0;

const progressLabel = computed(() => {
  switch (props.startupStep) {
    case "setup":
      return "EINRICHTUNG";
    case "server":
      return "SERVERSTART";
    default:
      return "VORBEREITUNG";
  }
});

const displayedProgress = computed(() =>
  Math.min(100, Math.max(0, simulatedProgress.value)),
);

const progressStyle = computed(() => ({
  "--startup-progress": `${displayedProgress.value}%`,
}));

function animateProgress() {
  const now = Date.now();

  if (!lastAnimationAt) {
    lastAnimationAt = now;
  }

  const elapsed = Math.min((now - lastAnimationAt) / 1000, 0.5);
  lastAnimationAt = now;

  if (!starting.value) return;

  const reportedProgress = progressValue.value;

  if (simulatedProgress.value < reportedProgress) {
    simulatedProgress.value = Math.min(
      reportedProgress,
      simulatedProgress.value + elapsed * 8,
    );

    return;
  }

  const ceiling = Math.max(
    reportedProgress,
    phaseCeilings[props.startupStep],
  );

  if (simulatedProgress.value < ceiling) {
    simulatedProgress.value = Math.min(
      ceiling,
      simulatedProgress.value + elapsed * phaseRates[props.startupStep],
    );
  }
}

function togglePlayers() {
  if (canExpand.value) {
    expanded.value = !expanded.value;
  }
}

function playerHeadIdentifier(player: OnlinePlayer) {
  return player.uuid || player.name;
}

function playerHeadUrl(player: OnlinePlayer) {
  return `https://mc-heads.net/avatar/${encodeURIComponent(playerHeadIdentifier(player))}/32`;
}

function markPlayerHeadUnavailable(player: OnlinePlayer) {
  const identifier = playerHeadIdentifier(player);

  if (unavailablePlayerHeads.value.has(identifier)) return;

  unavailablePlayerHeads.value = new Set([
    ...unavailablePlayerHeads.value,
    identifier,
  ]);
}

function playerInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || "?";
}

watch(
  starting,
  (isStarting) => {
    simulatedProgress.value = progressValue.value;
    lastAnimationAt = Date.now();

    if (!isStarting) {
      simulatedProgress.value = progressValue.value;
    }
  },
  { immediate: true },
);

watch(progressValue, (value, previous) => {
  if (!starting.value) {
    simulatedProgress.value = value;
    return;
  }

  if (value + 20 < previous) {
    simulatedProgress.value = value;
  }
});

watch(canExpand, (available) => {
  if (!available) expanded.value = false;
});

watch(
  () => (props.players ?? []).map(playerHeadIdentifier).join(","),
  () => {
    unavailablePlayerHeads.value = new Set();
  },
);

onMounted(() => {
  progressTimer = setInterval(animateProgress, 100);
});

onBeforeUnmount(() => {
  if (progressTimer !== undefined) {
    clearInterval(progressTimer);
  }
});
</script>

<template>
  <div
    class="box"
    :class="{ on: running, starting }"
    :style="starting ? progressStyle : undefined"
    :aria-busy="starting"
  >
    <span
      v-if="starting"
      class="startup-progress"
      role="progressbar"
      :aria-valuenow="Math.round(displayedProgress)"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuetext="`${progressLabel}, ${Math.round(displayedProgress)} %`"
    >
      <span class="startup-progress-fill"></span>
    </span>

    <button
      class="status-header"
      type="button"
      :disabled="!canExpand"
      :aria-expanded="canExpand && expanded"
      aria-controls="server-player-list"
      @click="togglePlayers"
    >
      <span
        v-if="ready && !expanded && players?.length"
        class="players-preview"
        aria-hidden="true"
      >
        <template
          v-for="(player, index) in players.slice(0, 3)"
          :key="player.uuid ?? player.name"
        >
          <img
            v-if="!unavailablePlayerHeads.has(playerHeadIdentifier(player))"
            class="player-preview-head"
            :src="playerHeadUrl(player)"
            alt=""
            decoding="async"
            :style="{ zIndex: index + 1 }"
            @error="markPlayerHeadUnavailable(player)"
          />
          <span
            v-else
            class="player-preview-head player-preview-fallback"
            :style="{ zIndex: index + 1 }"
          >
            {{ playerInitial(player.name) }}
          </span>
        </template>
      </span>

      <span class="status-label">
        <span class="status-label-content">
          {{ starting ? progressLabel : status }}

          <span
            v-if="starting"
            class="status-ellipsis"
            aria-hidden="true"
          >
            <span class="ellipsis-dot">.</span>
            <span class="ellipsis-dot">.</span>
            <span class="ellipsis-dot">.</span>
          </span>
        </span>
      </span>

      <span
        v-if="starting"
        class="status-label-filled"
        aria-hidden="true"
      >
        <span class="status-label-content">
          {{ progressLabel }}

          <span class="status-ellipsis">
            <span class="ellipsis-dot">.</span>
            <span class="ellipsis-dot">.</span>
            <span class="ellipsis-dot">.</span>
          </span>
        </span>
      </span>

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
          :key="player.uuid ?? player.name"
          class="player-entry"
        >
          <img
            v-if="!unavailablePlayerHeads.has(playerHeadIdentifier(player))"
            class="player-head"
            :src="playerHeadUrl(player)"
            alt=""
            loading="lazy"
            decoding="async"
            @error="markPlayerHeadUnavailable(player)"
          />
          <span v-else class="player-head-fallback" aria-hidden="true">
            {{ playerInitial(player.name) }}
          </span>
          <span class="player-name">{{ player.name }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.box {
  position: relative;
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

.box.starting {
  border-color: var(--color-primary-border);
  background: var(--color-disabled-bg);
  color: var(--color-fg);
}

.startup-progress {
  position: absolute;
  inset: 0;
  background: var(--color-disabled-bg);
  pointer-events: none;
}

.startup-progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--startup-progress);
  background: var(--color-primary-bg);
  transition: width 180ms linear;
}

.status-header {
  position: relative;
  z-index: 1;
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

.players-preview {
  position: absolute;
  top: 50%;
  left: 0.9rem;
  display: flex;
  align-items: center;
  transform: translateY(-50%);
  pointer-events: none;
}

.player-preview-head {
  position: relative;
  display: block;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  box-sizing: border-box;
  border: 2px solid var(--color-primary-border);
  background: var(--color-primary-bg);
  object-fit: cover;
  image-rendering: pixelated;
}

.players-preview > * + * {
  margin-left: -9px;
}

.player-preview-fallback {
  display: grid;
  place-items: center;
  font-size: 0.8rem;
  font-weight: 600;
}

.status-label {
  grid-column: 2;
  justify-self: center;
}

.status-label-content {
  display: inline-flex;
  align-items: baseline;
  white-space: nowrap;
}

.status-ellipsis {
  display: inline-flex;
  align-items: baseline;
  column-gap: 0.08em;
  white-space: nowrap;
}

.ellipsis-dot {
  display: inline-block;
  width: 0.32em;
  flex: 0 0 0.32em;
  text-align: center;
  opacity: 0.25;
  animation: ellipsis-pulse 1.2s infinite;
}

.ellipsis-dot:nth-child(2) {
  animation-delay: 0.2s;
}

.ellipsis-dot:nth-child(3) {
  animation-delay: 0.4s;
}

.status-label-filled {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  color: var(--color-primary-fg);
  clip-path: inset(0 calc(100% - var(--startup-progress)) 0 0);
  pointer-events: none;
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
  position: relative;
  z-index: 1;
  border-top: 2px solid var(--color-primary-border);
  padding: 0.25rem 0.9rem 0.4rem;
}

.player-list ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.player-list li {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  padding: 0.55rem 0;
  font-size: 0.85rem;
  line-height: 1.3;
}

.player-list li + li {
  border-top: 2px solid var(--color-primary-border);
}

.player-head,
.player-head-fallback {
  display: block;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  box-sizing: border-box;
  border: 2px solid var(--color-primary-border);
  background: var(--color-disabled-bg);
}

.player-head {
  object-fit: cover;
  image-rendering: pixelated;
}

.player-head-fallback {
  display: grid;
  place-items: center;
  font-size: 0.8rem;
  font-weight: 600;
}

.player-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.empty {
  margin: 0;
  padding: 0.55rem 0;
  font-size: 0.85rem;
  text-align: left;
}

@keyframes ellipsis-pulse {
  0%, 60%, 100% {
    opacity: 0.25;
  }

  30% {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .startup-progress-fill,
  .ellipsis-dot {
    animation: none;
    transition: none;
    opacity: 1;
  }
}
</style>
