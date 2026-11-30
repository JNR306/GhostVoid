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
  border: 2px solid #000;
  font: inherit;
  text-align: center;
}
.on {
  background: #000;
  color: #fff;
}
</style>
