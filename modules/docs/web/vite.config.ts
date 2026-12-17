import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { federation } from "@module-federation/vite";
import { shared } from "../../../web/federation.shared";

const rootDir = path.resolve(import.meta.dirname, "../../..");

export default defineConfig({
  base: "/modules/docs/",
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "sdk/ui/src"),
    },
  },
  plugins: [
    tailwindcss(),
    react(),
    federation({
      name: "docs",
      filename: "remoteEntry.js",
      exposes: {
        "./module": "./src/index.ts",
      },
      shared,
    }),
  ],
  build: {
    target: "esnext",
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, "src/index.ts"),
    },
  },
});
