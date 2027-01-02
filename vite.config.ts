import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
export default defineConfig(({ mode }) => ({
  base: "./",
  build: { rollupOptions:{output:{manualChunks(id){
    if(id.includes("node_modules/") && /\/(react|react-dom|scheduler)\//.test(id))return "react";
    if(id.includes("node_modules/zod/"))return "validation";
    if(id.includes("node_modules/dexie"))return "storage";
  }}}, target: ["chrome105", "firefox110", "safari15.4"], chunkSizeWarningLimit: 600 },
  worker: { format: "es" },
  define: { __VERSION__: JSON.stringify(version) },
  // The Android app ships every file inside the APK, so it needs no offline cache.
  plugins: mode === "android" ? [] : [
    VitePWA({
      injectRegister: false,
      registerType: "prompt",
      manifest: {
        name: "UpGrade", short_name: "UpGrade", description: "Classes, research, exams and tuition in one place, offline.",
        id: "./", start_url: "./", scope: "./", display: "standalone", background_color: "#f6f6f4", theme_color: "#f6f6f4",
        icons: [192, 512].flatMap((n) => [{ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" }, { src: `icon-mask-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "maskable" }]),
      },
      workbox: { globPatterns: ["**/*.{html,js,css,png,woff2}"], navigateFallback: "index.html" },
    }),
  ],
}));
