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

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  worker: { format: "es", plugins: () => [voiceRuntimeUrls()] },
  optimizeDeps: { exclude: ["@huggingface/transformers", "transformers-voice"] },
});
