import { build } from "vite";
import { resolve } from "node:path";

await build({
  configFile: false,
  build: {
    target: "es2022",
    minify: false,
    outDir: resolve(import.meta.dirname, "../../integrations/gnome/dist"),
    lib: {
      entry: resolve(import.meta.dirname, "src/gnome/ink.ts"),
      formats: ["es"],
      fileName: () => "ink.js",
    },
  },
});
