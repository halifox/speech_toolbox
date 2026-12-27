import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The voice runtime resolves these files from its pinned CDN release. Avoid
// emitting an unused copy that exceeds the Workers Static Assets size limit.
function voiceRuntimeUrls(): Plugin {
  return {
    name: "voice-runtime-urls",
    enforce: "pre",
    transform(code, id) {
      const version = id.match(/[/]onnxruntime-web@(1\.31\.[^/]+)[/]node_modules[/]onnxruntime-web[/]/)?.[1];
      if (!version) return;
      const replaced = code.replace(/new URL\(["'](?:\.\/)?(ort-wasm-simd-threaded\.asyncify\.wasm)["']\s*,\s*import\.meta\.url\)/g,
        (_, file: string) => `new URL("https://cdn.jsdelivr.net/npm/onnxruntime-web@${version}/dist/${file}")`);
      if (replaced !== code) return { code: replaced, map: null };
    },
  };
}

const r2Assets = {
  target: "https://pub-bd0f1fa491bb48399486b84a5b01f2a2.r2.dev",
  changeOrigin: true,
};
const proxy = { "/models/": r2Assets, "/licenses/": r2Assets };
const packageJson = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig({
  publicDir: false,
  server: { host: "localhost", port: 5173, strictPort: true, proxy },
  preview: { proxy },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "app-version",
      transformIndexHtml: () => [{
        tag: "meta",
        attrs: { name: "version", content: process.env.RELEASE_VERSION ?? packageJson.version },
        injectTo: "head",
      }],
    },
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  worker: { format: "es", plugins: () => [voiceRuntimeUrls()] },
  optimizeDeps: { exclude: ["@huggingface/transformers", "transformers-voice"] },
});
