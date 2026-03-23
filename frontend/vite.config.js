import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:80",
      "/storage": "http://localhost:80",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
