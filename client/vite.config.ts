import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function pwaBuildStampPlugin(): Plugin {
  let outDir = "dist";
  return {
    name: "pwa-build-stamp",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = path.join(outDir, "sw.js");
      if (!fs.existsSync(swPath)) return;
      const buildId = Date.now().toString(36);
      const content = fs.readFileSync(swPath, "utf8");
      fs.writeFileSync(swPath, content.replaceAll("__SW_BUILD_ID__", buildId), "utf8");
    },
  };
}

// Vite runs our React frontend on port 5173.
// API requests beginning with /api go to Express on port 5000.
// nik
export default defineConfig({
  plugins: [react(), pwaBuildStampPlugin()],

  build: {
    chunkSizeWarningLimit: 1000,
  },

  server: {
    host: true,
    port: 5173,
    allowedHosts: true,

    proxy: {
      "/api": {
        target: "http://127.0.0.1:5000",
        changeOrigin: true,
        timeout: 30000,
        proxyTimeout: 30000,
        configure: (proxy) => {
          proxy.on("error", (_err, _req, res) => {
            if (res && "writeHead" in res && !res.headersSent) {
              res.writeHead(502, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  success: false,
                  message: "Backend API server is unreachable (port 5000).",
                }),
              );
            }
          });
        },
      },
      "/r": {
        target: "http://127.0.0.1:5000",
        changeOrigin: true,
      },
    },
  },
});
