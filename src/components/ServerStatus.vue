<script setup lang="ts">
defineProps<{
  status: string;
  running: boolean;
}>();
</script>

<template>
  <div class="box" :class="{ on: running }">{{ status }}</div>
</template>

<style scoped>
.box {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid var(--color-status-border);
  background: var(--color-bg);
  color: var(--color-fg);
  font: inherit;
  text-align: center;
}

.on {
  background: var(--color-primary-bg);
  border-color: var(--color-primary-border);
  color: var(--color-primary-fg);
}
</style>