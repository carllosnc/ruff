import { createLogger, defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const logger = createLogger();
const originalError = logger.error.bind(logger);
logger.error = (msg, options) => {
  const code = (options?.error as NodeJS.ErrnoException | undefined)?.code;
  if (
    typeof msg === "string" &&
    msg.includes("ws proxy socket error:") &&
    (code === "ECONNABORTED" || code === "ECONNRESET")
  ) {
    return;
  }
  originalError(msg, options);
};

export default defineConfig({
  customLogger: logger,
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("react-dom") || id.includes(`${"/react/"}`) || id.includes("\\react\\")) {
            return "react-vendor";
          }
          if (id.includes("motion") || id.includes("framer-motion")) {
            return "motion-vendor";
          }
          if (id.includes("@phosphor-icons")) {
            return "icons-vendor";
          }
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:8787",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
