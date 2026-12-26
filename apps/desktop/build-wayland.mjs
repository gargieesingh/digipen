import { build } from "vite";
import { resolve } from "node:path";
import { platform } from "node:process";

if (platform === "linux") {
  await build({
    configFile: false,
    build: {
      target: "es2022",
      emptyOutDir: false,
      lib: {
        entry: resolve(import.meta.dirname, "src/wayland/canvas.ts"),
        formats: ["iife"],
        name: "DigiPenCanvas",
        fileName: () => "wayland.js",
      },
    },
  });
}
