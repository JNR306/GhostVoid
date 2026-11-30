<template>
  <svg class="spinner" viewBox="0 0 40 40" role="status" aria-label="Lädt...">
    <rect x="1" y="1" width="38" height="38" pathLength="100" />
  </svg>
</template>

<style scoped>
.spinner {
  width: 40px;
  height: 40px;
}
rect {
  fill: none;
  stroke: #000;
  stroke-width: 2;
  stroke-dasharray: 35 65;
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to { stroke-dashoffset: -100; }
}
</style>
