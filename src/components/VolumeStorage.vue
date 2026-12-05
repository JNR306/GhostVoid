<script setup lang="ts">
import { computed } from "vue";

interface VolumeStorageData {
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  percentUsed: number;
}

const props = defineProps<{
  storage: VolumeStorageData | null;
  loading: boolean;
  error: string;
}>();

const percent = computed(() =>
  Math.min(100, Math.max(0, props.storage?.percentUsed ?? 0))
);

const label = computed(() => {
  if (!props.storage) {
    return props.loading
      ? "SPEICHER WIRD GELADEN"
      : "SPEICHERSTATUS NICHT VERFÜGBAR";
  }

  return `${formatSize(props.storage.usedBytes)} / ${formatSize(props.storage.totalBytes)}`;
});

const storageStyle = computed(() => ({
  "--volume-progress": `${percent.value}%`,
  background: props.storage
    ? `linear-gradient(
        90deg,
        var(--color-primary-bg) 0%,
        var(--color-primary-bg) ${percent.value}%,
        var(--color-disabled-bg) ${percent.value}%,
        var(--color-disabled-bg) 100%
      )`
    : "var(--color-bg)",
}));

function formatSize(bytes: number) {
  return `${(bytes / 1_000_000_000).toLocaleString("de-DE", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} GB`;
}
</script>

<template>
  <div
    class="volume-storage"
    :style="storageStyle"
    :role="storage ? 'meter' : 'status'"
    :aria-valuemin="storage ? 0 : undefined"
    :aria-valuemax="storage ? 100 : undefined"
    :aria-valuenow="storage ? percent : undefined"
    :aria-valuetext="storage ? `${percent.toFixed(1)} % belegt` : undefined"
    :title="error || (storage ? `${percent.toFixed(1)} % belegt` : undefined)"
    aria-live="polite"
  >
    <span class="volume-storage-text">
      {{ label }}
    </span>

    <span class="volume-storage-text-filled" aria-hidden="true">
      {{ label }}
    </span>
  </div>
</template>

<style scoped>
.volume-storage {
  position: relative;
  width: 100%;
  box-sizing: border-box;
  padding: 0.9rem;
  border: 2px solid var(--color-primary-border);
  color: var(--color-fg);
  font: inherit;
  text-align: center;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}

.volume-storage-text-filled {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  padding: 0.9rem;
  color: var(--color-primary-fg);
  clip-path: inset(0 calc(100% - var(--volume-progress)) 0 0);
  pointer-events: none;
}
</style>