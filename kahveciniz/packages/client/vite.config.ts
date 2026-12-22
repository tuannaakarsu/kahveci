import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages gibi alt-dizin yayınları için VITE_BASE_PATH="/repo-adi/" verilebilir.
  base: process.env.VITE_BASE_PATH || "/",
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
});
