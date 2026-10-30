import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Tauri expects a fixed dev-server port and serves the built files from `dist`.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        overlay: resolve(import.meta.dirname, "overlay.html"),
        toolbar: resolve(import.meta.dirname, "toolbar.html"),
      },
    },
  },
});
