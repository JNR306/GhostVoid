<template>
  <RouterView />
</template>

<style>
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
body {
  background: var(--color-bg);
  color: var(--color-fg);
}
#app {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  font: 700 0.95rem ui-monospace, monospace;
}
</style>
