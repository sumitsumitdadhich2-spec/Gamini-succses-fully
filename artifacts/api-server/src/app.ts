import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "path";
import { existsSync } from "fs";
import { createProxyMiddleware, type RequestHandler } from "http-proxy-middleware";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

// Holds the Vite dev proxy in development so the HTTP server can forward
// HMR websocket upgrades to it (see index.ts).
export let viteProxy: RequestHandler | null = null;

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

// In production, serve the built React frontend from the API server
if (process.env.NODE_ENV === "production") {
  const frontendDist = path.resolve(
    import.meta.dirname,
    "../../gemini-studio/dist/public",
  );
  if (existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(frontendDist, "index.html"));
    });
  }
} else {
  // In development, proxy all non-API requests to the Vite dev server.
  // The v0 preview hits the api-server port, so we forward the frontend
  // (and Vite's HMR websocket) to Vite running on port 3000.
  const VITE_TARGET = `http://localhost:${process.env.VITE_PORT || "3000"}`;
  viteProxy = createProxyMiddleware({
    target: VITE_TARGET,
    changeOrigin: true,
    ws: true,
  });
  app.use(viteProxy);
}

export default app;
