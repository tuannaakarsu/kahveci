import http from "node:http";
import cors from "cors";
import express from "express";
import colyseus from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { CafeRoom } from "./rooms/CafeRoom.js";
import { saveSystem } from "./systems/SaveSystem.js";

const { Server } = colyseus;

const PORT = Number(process.env.PORT ?? 2567);

const DEFAULT_DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];
const normalizeOrigin = (url: string): string => url.trim().replace(/\/+$/, "");
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map(normalizeOrigin)
  .filter((s) => s.length > 0);
const effectiveOrigins = allowedOrigins.length > 0 ? allowedOrigins : DEFAULT_DEV_ORIGINS;

const app = express();
app.disable("x-powered-by");

// Temel güvenlik başlıkları
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      // Sunucu içi/aynı-origin veya izinli origin kontrolü
      if (!origin || effectiveOrigins.includes(normalizeOrigin(origin))) {
        callback(null, true);
        return;
      }
      callback(new Error("CORS: İzin verilmeyen origin"));
    },
  }),
);
app.use(express.json({ limit: "32kb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, status: "ok", game: "kahveciniz" });
});

app.get("/save-info", (req, res) => {
  const slot = typeof req.query.slot === "string" ? req.query.slot : undefined;
  res.json(saveSystem.getSaveSummary(slot));
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
    maxPayload: 64 * 1024,
  }),
});

gameServer.define("cafe", CafeRoom);

httpServer.listen(PORT, () => {
  console.log(`[Kahveciniz Server] http://localhost:${PORT} (ws://localhost:${PORT})`);
});

