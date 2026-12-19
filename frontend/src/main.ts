import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import "./theme.css";

const themeOverrides: Record<string, string | undefined> = {
  "--color-bg": import.meta.env.VITE_THEME_BG,
  "--color-fg": import.meta.env.VITE_THEME_FG,

  "--color-primary-bg": import.meta.env.VITE_THEME_PRIMARY_BG,
  "--color-primary-fg": import.meta.env.VITE_THEME_PRIMARY_FG,

  "--color-secondary-bg": import.meta.env.VITE_THEME_SECONDARY_BG,
  "--color-secondary-fg": import.meta.env.VITE_THEME_SECONDARY_FG,

  "--color-danger-bg": import.meta.env.VITE_THEME_DANGER_BG,
  "--color-danger-fg": import.meta.env.VITE_THEME_DANGER_FG,

  "--color-disabled-bg": import.meta.env.VITE_THEME_DISABLED_BG,
  "--color-disabled-fg": import.meta.env.VITE_THEME_DISABLED_FG,

  "--color-input-border": import.meta.env.VITE_THEME_INPUT_BORDER,
  "--color-primary-border": import.meta.env.VITE_THEME_PRIMARY_BORDER,
  "--color-secondary-border": import.meta.env.VITE_THEME_SECONDARY_BORDER,
  "--color-danger-border": import.meta.env.VITE_THEME_DANGER_BORDER,
  "--color-status-border": import.meta.env.VITE_THEME_STATUS_BORDER,
  "--color-whitelist-border": import.meta.env.VITE_THEME_WHITELIST_BORDER,
  "--color-divider-border": import.meta.env.VITE_THEME_DIVIDER_BORDER,
  "--color-disabled-border": import.meta.env.VITE_THEME_DISABLED_BORDER,
};

for (const [property, value] of Object.entries(themeOverrides)) {
  if (value) {
    document.documentElement.style.setProperty(property, value);
  }
}

const app = createApp(App);
app.use(router);
app.mount("#app");