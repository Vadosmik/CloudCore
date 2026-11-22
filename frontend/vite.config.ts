import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// lokalnie: nginx na localhost; w dockerze: API_PROXY_TARGET=http://nginx
const apiTarget = process.env.API_PROXY_TARGET ?? "http://localhost";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": { target: apiTarget, changeOrigin: true },
      "/account": { target: apiTarget, changeOrigin: true },
    },
  },
});
