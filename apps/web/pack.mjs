// Produce a single file testers can open without running a web server.
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync("dist" + path, "utf8");
const page = read("/index.html")
  // The hosted page loads films on demand. The offline copy needs the bytes embedded.
  .replace(
    /src="(\/assets\/[^"]+\.webp)"/g,
    (_, src) => `src="data:image/webp;base64,${readFileSync("dist" + src, "base64")}"`,
  )
  .replace(
    /<script [^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/,
    (_, src) => `<script type="module">${read(src).replaceAll("</script", "<\\/script")}</script>`,
  )
  .replace(
    /<link [^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/,
    (_, href) => `<style>${read(href).replace(/@import[^}]*?\);/g, "")}</style>`,
  );
if (page.includes('"/assets/')) throw new Error("Unbundled assets in standalone page");
writeFileSync("dist/DigiPen.html", page);
