<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api, parseError } from "../api/client";
import BaseButton from "./BaseButton.vue";
import BaseInput from "./BaseInput.vue";

type Tab = "java" | "bedrock";

const expanded = ref(false);
const activeTab = ref<Tab>("java");

const javaMotd = ref("");
const bedrockServerName = ref("");
const bedrockMotd = ref("");
const serverIcon = ref<string | null>(null);

const loading = ref(false);
const saving = ref(false);
const iconUploading = ref(false);
const loaded = ref(false);

const error = ref("");
const message = ref("");

const iconInput = ref<HTMLInputElement | null>(null);

const serverIconUrl = () =>
  serverIcon.value
    ? `data:image/png;base64,${serverIcon.value}`
    : null;

async function loadSettings() {
  loading.value = true;
  error.value = "";
  message.value = "";

  try {
    const res = await api["server-presentation"].$get({
      header: {},
    });

    if (!res.ok) {
      error.value = await parseError(
        res,
        "Serverdarstellung konnte nicht geladen werden",
      );
      return;
    }

    const data = await res.json();

    javaMotd.value = data.javaMotd;
    bedrockServerName.value = data.bedrockServerName;
    bedrockMotd.value = data.bedrockMotd;
    serverIcon.value = data.iconBase64;

    loaded.value = true;
  } catch {
    error.value = "Serverdarstellung konnte nicht geladen werden.";
  } finally {
    loading.value = false;
  }
}

async function saveSettings() {
  if (!loaded.value || saving.value || iconUploading.value) return;

  saving.value = true;
  error.value = "";
  message.value = "";

  try {
    const res = await api["server-presentation"].$post({
      header: {},
      json: {
        javaMotd: javaMotd.value,
        bedrockServerName: bedrockServerName.value,
        bedrockMotd: bedrockMotd.value,
      },
    });

    if (!res.ok) {
      error.value = await parseError(
        res,
        "Serverdarstellung konnte nicht gespeichert werden",
      );
      return;
    }

    message.value =
      "ÄNDERUNGEN GESPEICHERT. SICHTBAR BEIM NÄCHSTEN SERVERSTART.";
  } catch {
    error.value = "Serverdarstellung konnte nicht gespeichert werden.";
  } finally {
    saving.value = false;
  }
}

function chooseIcon() {
  iconInput.value?.click();
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Datei konnte nicht gelesen werden."));
        return;
      }

      resolve(reader.result);
    };

    reader.onerror = () => {
      reject(new Error("Datei konnte nicht gelesen werden."));
    };

    reader.readAsDataURL(file);
  });
}

async function handleIconChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];

  input.value = "";

  if (!file) return;

  error.value = "";
  message.value = "";

  if (file.type !== "image/png") {
    error.value = "Bitte eine PNG-Datei auswählen.";
    return;
  }

  if (file.size > 256 * 1024) {
    error.value = "Das Server-Icon darf maximal 256 KB groß sein.";
    return;
  }

  iconUploading.value = true;

  try {
    const dataUrl = await readFileAsDataUrl(file);
    const prefix = "data:image/png;base64,";

    if (!dataUrl.startsWith(prefix)) {
      error.value = "Die ausgewählte Datei ist keine gültige PNG-Datei.";
      return;
    }

    const imageBase64 = dataUrl.slice(prefix.length);

    const res = await api["server-presentation"].icon.$post({
      header: {},
      json: { imageBase64 },
    });

    if (!res.ok) {
      error.value = await parseError(
        res,
        "Server-Icon konnte nicht gespeichert werden",
      );
      return;
    }

    serverIcon.value = imageBase64;
    message.value =
      "SERVER-ICON GESPEICHERT. SICHTBAR BEIM NÄCHSTEN SERVERSTART.";
  } catch {
    error.value = "Server-Icon konnte nicht gespeichert werden.";
  } finally {
    iconUploading.value = false;
  }
}

onMounted(() => {
  void loadSettings();
});
</script>

<template>
  <div class="box">
    <button
      class="presentation-header"
      type="button"
      :aria-expanded="expanded"
      aria-controls="server-presentation-content"
      @click="expanded = !expanded"
    >
      <span class="presentation-label">SERVERDARSTELLUNG</span>

      <span class="presentation-right">
        <svg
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
      v-if="expanded"
      id="server-presentation-content"
      class="presentation-content"
    >
      <div class="type-toggle" role="tablist" aria-label="Edition">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'java'"
          :class="{ active: activeTab === 'java' }"
          @click="activeTab = 'java'"
        >
          JAVA
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'bedrock'"
          :class="{ active: activeTab === 'bedrock' }"
          @click="activeTab = 'bedrock'"
        >
          BEDROCK
        </button>
      </div>

      <template v-if="activeTab === 'java'">
        <div class="settings-group">
          <label for="java-motd">MOTD</label>

          <BaseInput
            id="java-motd"
            v-model="javaMotd"
            maxlength="256"
            placeholder="SERVER MOTD"
            :disabled="loading || !loaded || saving"
          />
        </div>

        <div class="settings-group">
          <label>SERVER-ICON</label>

          <div class="icon-row">
            <img
              v-if="serverIconUrl()"
              :src="serverIconUrl()!"
              alt="Aktuelles Server-Icon"
              class="server-icon"
            />

            <div v-else class="server-icon server-icon-empty">
              —
            </div>

            <div class="icon-action">
              <BaseButton
                type="button"
                :disabled="loading || !loaded || iconUploading"
                @click="chooseIcon"
              >
                {{ iconUploading ? "BITTE WARTEN..." : "ICON ÄNDERN" }}
              </BaseButton>

              <input
                ref="iconInput"
                type="file"
                accept="image/png"
                hidden
                @change="handleIconChange"
              />
            </div>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="settings-group">
          <label for="bedrock-server-name">SERVERNAME</label>

          <BaseInput
            id="bedrock-server-name"
            v-model="bedrockServerName"
            maxlength="256"
            placeholder="SERVERNAME"
            :disabled="loading || !loaded || saving"
          />
        </div>

        <div class="settings-group">
          <label for="bedrock-motd">MOTD</label>

          <BaseInput
            id="bedrock-motd"
            v-model="bedrockMotd"
            maxlength="256"
            placeholder="SERVER MOTD"
            :disabled="loading || !loaded || saving"
          />
        </div>
      </template>

      <BaseButton
        type="button"
        :disabled="loading || !loaded || saving || iconUploading"
        @click="saveSettings"
      >
        {{ saving ? "BITTE WARTEN..." : "SPEICHERN" }}
      </BaseButton>

      <p v-if="loading" class="info">
        EINSTELLUNGEN WERDEN GELADEN...
      </p>

      <p v-if="message" class="info">
        {{ message }}
      </p>

      <p v-if="error" class="error">
        {{ error }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.box {
  width: 100%;
  min-width: 0;
  overflow: hidden;
  border: 2px solid var(--color-whitelist-border);
  background: var(--color-bg);
  color: var(--color-fg);
}

.presentation-header {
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
  cursor: pointer;
}

.presentation-label {
  grid-column: 2;
  justify-self: center;
}

.presentation-right {
  grid-column: 3;
  justify-self: end;
  display: flex;
  align-items: center;
}

.chevron {
  display: block;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  transform-origin: center;
  transition: transform 160ms ease;
}

.chevron.expanded {
  transform: rotate(180deg);
}

.presentation-content {
  display: grid;
  gap: 1rem;
  min-width: 0;
  padding: 1rem;
  border-top: 2px solid var(--color-whitelist-border);
}

.type-toggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  width: 100%;
  border-bottom: 2px solid var(--color-whitelist-border);
}

.type-toggle button {
  position: relative;
  min-width: 0;
  padding: 0.7rem 0.5rem;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-disabled-fg);
  font: inherit;
  font-size: 0.8rem;
  letter-spacing: 0.06em;
  cursor: pointer;
}

.type-toggle button.active {
  color: var(--color-fg);
}

.type-toggle button.active::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  background: var(--color-primary-border);
  content: "";
}

.settings-group {
  display: grid;
  gap: 0.5rem;
  min-width: 0;
}

.settings-group label {
  font-size: 0.7rem;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-align: center;
}

.icon-row {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
}

.server-icon {
  display: block;
  width: 56px;
  height: 56px;
  box-sizing: border-box;
  border: 2px solid var(--color-input-border);
  object-fit: cover;
  image-rendering: pixelated;
}

.server-icon-empty {
  display: grid;
  place-items: center;
  font-size: 1rem;
}

.icon-action {
  display: flex;
  min-width: 0;
}

.icon-action :deep(button) {
  width: 100%;
  height: 56px;
  min-height: 56px;
  box-sizing: border-box;
}

.info,
.error {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.5;
  text-align: center;
  text-transform: uppercase;
}

.info {
  color: var(--color-disabled-fg);
}

.error {
  color: var(--color-danger-fg);
}
</style>
