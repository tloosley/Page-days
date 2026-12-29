import { execFileSync } from "node:child_process";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

/**
 * On GitHub Actions, GITHUB_REPOSITORY is "<user>/<repo>" and the site lives at
 * https://<user>.github.io/<repo>/. A repository called "<user>.github.io" is
 * served from the root instead. Everywhere else the base is "/".
 */
function basePath(): string {
  const repo = process.env.GITHUB_REPOSITORY?.split("/")[1];
  if (!repo || repo.toLowerCase().endsWith(".github.io")) return "/";
  return `/${repo}/`;
}

const base = basePath();

/** The date and short ID of the commit being built, so that it changes with every release. */
function appVersion(): string {
  try {
    const args = ["log", "-1", "--date=format:%Y.%m.%d", "--format=%cd (%h)"];
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "unknown"; // Built from a copy without its Git history.
  }
}

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      // Registration lives in src/pwa.ts so that the app decides when to reload.
      injectRegister: false,
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        id: base,
        name: "Page Days",
        short_name: "Page Days",
        description: "A calm reading tracker with one square for every day you read.",
        lang: "en-GB",
        start_url: base,
        scope: base,
        display: "standalone",
        background_color: "#faf7f2",
        theme_color: "#faf7f2",
        categories: ["books", "lifestyle"],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html}"],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    // The date rules are about UK clock changes, so tests always run in UK time.
    env: { TZ: "Europe/London" },
  },
});
