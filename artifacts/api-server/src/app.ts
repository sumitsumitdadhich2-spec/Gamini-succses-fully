import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "path";
import { existsSync } from "fs";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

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
  // In development, proxy all non-API requests to the Vite frontend dev server
  const VITE_PORT = process.env.VITE_PORT || "3000";
  const VITE_URL = `http://localhost:${VITE_PORT}`;
  app.get("*", async (req, res) => {
    try {
      const url = `${VITE_URL}${req.originalUrl}`;
      const response = await fetch(url, {
        headers: { host: `localhost:${VITE_PORT}` },
      });
      const contentType = response.headers.get("content-type") || "";
      res.status(response.status);
      res.set("content-type", contentType);
      const buffer = Buffer.from(await response.arrayBuffer());
      res.send(buffer);
    } catch {
      // Vite not running yet — show a friendly message
      res
        .status(503)
        .send(
          "<html><body><h2>Starting dev server...</h2><p>The Vite frontend is starting up. Please refresh in a moment.</p><script>setTimeout(()=>location.reload(),2000)</script></body></html>",
        );
    }
  });
}

export default app;
