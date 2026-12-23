import { execFileSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueDevTools from "vite-plugin-vue-devtools";
import { cloudflare } from "@cloudflare/vite-plugin";

const root = fileURLToPath(new URL("./", import.meta.url));
const frontendRoot = fileURLToPath(new URL("./frontend", import.meta.url));

function gitValue(args: string[]): string {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

const fullCommit =
  process.env.WORKERS_CI_COMMIT_SHA?.trim() ||
  process.env.CF_PAGES_COMMIT_SHA?.trim() ||
  process.env.GITHUB_SHA?.trim() ||
  gitValue(["rev-parse", "HEAD"]);

const buildCommit = fullCommit ? fullCommit.slice(0, 7) : "unknown";
const buildDirty = Boolean(
  gitValue(["status", "--porcelain", "--untracked-files=all"]),
);

console.info(
  `[ghostvoid] Build commit: ${buildCommit}${buildDirty ? " (dirty)" : ""}`,
);

export default defineConfig({
  root: frontendRoot,
  envDir: root,
  define: {
    __BUILD_COMMIT__: JSON.stringify(buildCommit),
    __BUILD_DIRTY__: JSON.stringify(buildDirty),
  },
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