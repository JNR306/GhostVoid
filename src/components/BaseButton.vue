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
  border: 2px solid var(--color-border);
  font: inherit;
  text-align: center;
  letter-spacing: 0.1em;
  cursor: pointer;
}

.btn:disabled {
  background: var(--color-disabled-bg);
  border-color: var(--color-disabled-border);
  color: var(--color-disabled-fg);
  cursor: not-allowed;
}

.btn--primary {
  background: var(--color-primary-bg);
  color: var(--color-primary-fg);
}

.btn--secondary {
  background: var(--color-secondary-bg);
  color: var(--color-secondary-fg);
}

.btn--danger {
  background: var(--color-danger-bg);
  color: var(--color-danger-fg);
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
  color: var(--color-fg);
  text-decoration: underline;
  font-size: 0.75rem;
  letter-spacing: normal;
}
</style>
