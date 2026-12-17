import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { federation } from "@module-federation/vite";
import { shared } from "./federation.shared";

const rootDir = path.resolve(import.meta.dirname, "..");

export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom", "react-router", "@tanstack/react-query"],
    alias: {
      "@theme-config": path.resolve(rootDir, "theme.config.ts"),
      "@": path.resolve(rootDir, "sdk/ui/src"),
    },
  },
  plugins: [
    tailwindcss(),
    react(),
    federation({
      name: "shell",
      remotes: {},
      shared,
    }),
  ],
  server: {
    host: true,
    fs: {
      allow: [rootDir],
    },
    proxy: {
      "/graphql": "http://localhost:8080",
      "/modules": "http://localhost:8080",
      "/files": "http://localhost:8080",
      "/reports": "http://localhost:8080",
    },
  },
  optimizeDeps: {
    entries: ["index.html", "src/**/*.{ts,tsx}"],
    exclude: [
      "@tailwindcss/vite",
      "@tailwindcss/node",
      "@tailwindcss/oxide",
      "@tailwindcss/oxide-darwin-arm64",
      "@tailwindcss/oxide-wasm32-wasi",
      "fsevents",
      "vite",
    ],
    esbuildOptions: {
      target: "esnext",
    },
  },
  build: {
    target: "esnext",
    outDir: "../host/web/dist",
    emptyOutDir: true,
  },
});
