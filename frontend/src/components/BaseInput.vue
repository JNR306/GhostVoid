<script setup lang="ts">
import { ref } from "vue";

withDefaults(
  defineProps<{
    variant?: "default" | "pin";
    type?: string;
    placeholder?: string;
    maxlength?: number | string;
    inputmode?: "text" | "numeric" | "tel" | "search" | "email" | "url" | "decimal" | "none";
    disabled?: boolean;
    required?: boolean;
    autofocus?: boolean;
  }>(),
  {
    variant: "default",
    type: "text",
    disabled: false,
    required: false,
    autofocus: false,
  }
);

const model = defineModel<string>({ default: "" });
const inputEl = ref<HTMLInputElement | null>(null);

defineExpose({
  focus: () => inputEl.value?.focus(),
});
</script>

<template>
  <input
    ref="inputEl"
    v-model="model"
    :type="type"
    :placeholder="placeholder"
    :maxlength="maxlength"
    :inputmode="inputmode"
    :disabled="disabled"
    :required="required"
    :autofocus="autofocus"
    :class="['input', `input--${variant}`]"
  />
</template>

<style scoped>
.input {
  width: 100%;
  padding: 0.9rem;
  border: 2px solid var(--color-input-border);
  font: inherit;
  text-align: center;
  letter-spacing: 0.05em;
  outline: none;
  background: var(--color-bg);
  color: var(--color-fg);
}

.input--pin {
  letter-spacing: 0.25em;
}

.input:disabled {
  background: var(--color-disabled-bg);
  border-color: var(--color-disabled-border);
  color: var(--color-disabled-fg);
  cursor: not-allowed;
}
</style>