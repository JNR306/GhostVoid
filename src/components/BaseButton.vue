<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "danger" | "link";
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    compact?: boolean;
  }>(),
  {
    variant: "primary",
    type: "button",
    disabled: false,
    compact: false,
  }
);
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    :class="['btn', `btn--${variant}`, { 'btn--compact': compact }]"
  >
    <slot />
  </button>
</template>

<style scoped>
.btn {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid #000;
  font: inherit;
  text-align: center;
  letter-spacing: 0.1em;
  cursor: pointer;
}

.btn:disabled {
  background: #e5e5e5;
  border-color: #999;
  color: #777;
  cursor: not-allowed;
}

.btn--primary {
  background: #000;
  color: #fff;
}

.btn--secondary,
.btn--danger {
  background: #fff;
  color: #000;
}

.btn--compact {
  width: auto;
  height: 100%;
  aspect-ratio: 1;
  padding: 0;
  letter-spacing: 0;
  display: grid;
  place-items: center;
}

.btn--link {
  width: auto;
  padding: 0;
  border: none;
  background: none;
  color: #000;
  text-decoration: underline;
  font-size: 0.75rem;
  letter-spacing: normal;
}
</style>
