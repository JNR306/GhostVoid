<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import BaseButton from "./BaseButton.vue";

type ServerType =
  | "cx23"
  | "cax11"
  | "cx33"
  | "cax21"
  | "cx43"
  | "cpx22"
  | "cax31"
  | "cpx32"
  | "cpx42";

interface ServerTypeOption {
  type: ServerType;
  cores: number;
  memory: number;
  architecture: "x86" | "arm64";
  available: boolean | null;
  price24h: number | null;
}

const props = withDefaults(
  defineProps<{
    modelValue: ServerType;
    options: ServerTypeOption[];
    currency: string | null;
    loading?: boolean;
    disabled?: boolean;
  }>(),
  {
    loading: false,
    disabled: false,
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: ServerType];
  open: [];
}>();

const root = ref<HTMLElement | null>(null);
const isOpen = ref(false);

function toggleMenu() {
  if (props.disabled) return;

  isOpen.value = !isOpen.value;

  if (isOpen.value) {
    emit("open");
  }
}

function selectServerType(option: ServerTypeOption) {
  emit("update:modelValue", option.type);
  isOpen.value = false;
}

function formatPrice(price: number) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: props.currency ?? "EUR",
  }).format(price);
}

function handleOutsideClick(event: PointerEvent) {
  if (
    root.value &&
    event.target instanceof Node &&
    !root.value.contains(event.target)
  ) {
    isOpen.value = false;
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    isOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener("pointerdown", handleOutsideClick);
  document.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener("pointerdown", handleOutsideClick);
  document.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <div ref="root" class="server-type-select">
    <BaseButton
      type="button"
      :disabled="props.disabled"
      :aria-expanded="isOpen"
      aria-haspopup="listbox"
      @click="toggleMenu"
    >
      <span class="server-type-trigger">
        {{ props.modelValue.toUpperCase() }}

        <svg
          class="server-type-chevron"
          :class="{ open: isOpen }"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
    </BaseButton>

    <div
      v-if="isOpen"
      class="server-type-menu"
      role="listbox"
    >
      <BaseButton
        v-for="option in props.options"
        :key="option.type"
        type="button"
        class="server-type-option"
        :class="{
          'is-selected': option.type === props.modelValue,
          'is-available': option.available === true,
          'is-unavailable': option.available === false,
          'is-unknown': option.available === null,
        }"
        role="option"
        :aria-selected="option.type === props.modelValue"
        @click="selectServerType(option)"
      >
        <span class="server-type-option-heading">
          <strong>{{ option.type.toUpperCase() }}</strong>

          <span class="server-type-price">
            {{
              option.price24h === null
                ? "Preis unbekannt"
                : `${formatPrice(option.price24h)} / 24 h`
            }}
          </span>
        </span>

        <span class="server-type-details">
          {{ option.memory }} GB RAM, {{ option.cores }} vCPU,
          {{ option.architecture }}
        </span>

        <span class="server-type-availability">
          <span aria-hidden="true">
            {{
              option.available === null
                ? "?"
                : option.available
                  ? "✓"
                  : "×"
            }}
          </span>

          {{
            option.available === null
              ? "Verfügbarkeit unbekannt"
              : option.available
                ? "Verfügbar"
                : "Nicht verfügbar"
          }}
        </span>
      </BaseButton>

      <p v-if="!props.options.length" class="server-type-empty">
        {{ props.loading ? "Lade Servertypen..." : "Keine Servertypen verfügbar" }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.server-type-select {
  position: relative;
  width: 100%;
  min-width: 0;
}

.server-type-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.server-type-chevron {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
  transition: transform 0.15s ease;
}

.server-type-chevron.open {
  transform: rotate(180deg);
}

.server-type-menu {
  position: absolute;
  z-index: 20;
  top: calc(100% + 0.5rem);
  left: 0;
  width: calc(200% + var(--start-controls-gap, 0.5rem));
  max-width: calc(100vw - 32px);
  max-height: min(55vh, 360px);
  overflow-y: auto;
  display: grid;
  gap: 0.5rem;
  padding: 0.5rem;
  box-sizing: border-box;
  border: 2px solid var(--color-status-border);
  background: var(--color-bg);
}

.server-type-select :deep(.btn.server-type-option) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.4rem;
  text-align: left;
  border: 2px solid var(--color-status-border);
  background: var(--color-bg);
  color: var(--color-fg);
}

.server-type-select :deep(.btn.server-type-option.is-available:not(.is-selected)) {
  background: var(--color-bg);
  border-color: var(--color-status-border);
  color: var(--color-fg);
}

.server-type-select :deep(.btn.server-type-option.is-unavailable:not(.is-selected)) {
  background: var(--color-disabled-bg);
  border-color: var(--color-disabled-border);
  color: var(--color-disabled-fg);
}

.server-type-select :deep(.btn.server-type-option.is-unknown:not(.is-selected)) {
  background: var(--color-bg);
  border-color: var(--color-input-border);
  color: var(--color-fg);
}

.server-type-select :deep(.btn.server-type-option.is-selected) {
  background: var(--color-primary-bg);
  border-color: var(--color-primary-border);
  color: var(--color-primary-fg);
}

.server-type-select :deep(.btn.server-type-option:hover:not(:disabled)) {
  filter: brightness(1.08);
}

.server-type-select :deep(.btn.server-type-option:focus-visible) {
  outline: 2px solid var(--color-fg);
  outline-offset: 2px;
}

.server-type-option-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.server-type-price,
.server-type-details,
.server-type-availability {
  font-size: 0.8rem;
  font-weight: 400;
  letter-spacing: normal;
}

.server-type-availability {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.server-type-availability > span {
  font-size: 1rem;
  font-weight: 700;
}

.server-type-empty {
  padding: 0.5rem;
  font-size: 0.8rem;
  font-weight: 400;
  text-align: center;
}
</style>