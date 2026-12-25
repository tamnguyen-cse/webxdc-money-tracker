import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// Vite writes "./script.js"; the Snaptic packer takes only plain relative paths, never a "."
// segment.
const plainPaths: Plugin = {
  name: "plain-relative-paths",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (html) => html.replaceAll(/(src|href)="\.\//g, '$1="'),
  },
};

// The Snaptic bot packs this folder as it is and runs no build (snaptic AGENTS.md, invariants 1
// and 7), so the build makes the shape it accepts: index.html, one script.js, one style.css,
// every reference a plain relative path. `pnpm build` copies them from dist/ to the app root.
// The page source lives in src/. data/seed.js stays a classic script; the bot packs the real
// seed in its place.
export default defineConfig({
  root: "src",
  base: "",
  // data/ and icon.png, linked from the app root, for the dev server.
  publicDir: "../public",
  plugins: [react(), tailwindcss(), plainPaths],
  resolve: {
    alias: { "@": fileURLToPath(new URL("src", import.meta.url)) },
  },
  build: {
    target: "es2022",
    outDir: "../dist",
    emptyOutDir: true,
    modulePreload: false,
    // No asset files: the package carries only the root files plus js/ and css/.
    assetsInlineLimit: Number.POSITIVE_INFINITY,
    cssCodeSplit: false,
    // One bundle by design (React, UI SDK, the kit's WebGL engine): the .xdc loads from the
    // device, never over a network.
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        codeSplitting: false,
        entryFileNames: "script.js",
        assetFileNames: "style.css",
      },
    },
  },
});
