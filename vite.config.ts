import { execSync } from "node:child_process";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

/**
 * The app version shown in problem reports: the commit Cloudflare Workers
 * Builds is building (plus the branch, for previews), else the local commit.
 */
function appVersion(): string {
  const sha = process.env.WORKERS_CI_COMMIT_SHA;
  const branch = process.env.WORKERS_CI_BRANCH;
  if (sha) return branch && branch !== "main" ? `${sha.slice(0, 7)} (${branch})` : sha.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "dev";
  }
}

export default defineConfig(({ command, isPreview }) => ({
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 8081,
    strictPort: true,
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    ...(command === "build" || isPreview
      ? [
          nitro({
            // Cloudflare Workers (Workers Builds runs `wrangler` against
            // .output). NITRO_PRESET overrides it for a one-off local build.
            preset: process.env.NITRO_PRESET ?? "cloudflare_module",
          }),
        ]
      : []),
    viteReact(),
  ],
}));
