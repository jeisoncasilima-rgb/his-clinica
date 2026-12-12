import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // Escucha en la red local: permite abrir la pantalla de sala desde el TV
    proxy: {
      // Redirige las llamadas /api al backend en desarrollo
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
});
