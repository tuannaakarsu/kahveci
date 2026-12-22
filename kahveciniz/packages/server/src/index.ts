import http from "node:http";
import cors from "cors";
import express from "express";
import colyseus from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { CafeRoom } from "./rooms/CafeRoom.js";
import { saveSystem } from "./systems/SaveSystem.js";

const { Server } = colyseus;

const PORT = Number(process.env.PORT ?? 2567);

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, game: "kahveciniz" });
});

app.get("/save-info", (_req, res) => {
  res.json(saveSystem.getSaveSummary());
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
  }),
});

gameServer.define("cafe", CafeRoom);

httpServer.listen(PORT, () => {
  console.log(`[Kahveciniz Server] http://localhost:${PORT} (ws://localhost:${PORT})`);
});

