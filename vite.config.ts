import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueDevTools from "vite-plugin-vue-devtools";
import { cloudflare } from "@cloudflare/vite-plugin";

const root = fileURLToPath(new URL("./", import.meta.url));
const frontendRoot = fileURLToPath(new URL("./frontend", import.meta.url));

export default defineConfig({
  root: frontendRoot,

  envDir: root,

  plugins: [
    vue(),
    vueDevTools(),
    cloudflare({
      configPath: fileURLToPath(new URL("./wrangler.jsonc", import.meta.url)),
    }),
  ],

  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./frontend/src", import.meta.url)),
    },
  },
});