const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  transports: ["websocket", "polling"]
});

const PORT = process.env.PORT || 10000;
const players = new Map();

app.use(express.static(__dirname));
app.get("/health", (_req, res) => {
  res.json({ ok: true, server: "RP MASTER", players: players.size });
});

function cleanName(value) {
  return String(value || "بازیکن").replace(/[<>]/g, "").trim().slice(0, 16) || "بازیکن";
}
function publicPlayers() {
  return [...players.entries()].map(([id, p]) => ({ id, n: p.n, x: p.x, z: p.z, r: p.r }));
}

io.on("connection", (socket) => {
  socket.on("join", (data = {}) => {
    const n = cleanName(data.name);
    socket.data.name = n;
    players.set(socket.id, { n, x: 0, z: 4, r: 0, lastMove: 0, lastChat: 0 });
    socket.emit("joined", { ok: true, name: n });
    socket.emit("players", publicPlayers());
    socket.broadcast.emit("players", publicPlayers());
  });

  socket.on("move", (data = {}) => {
    const p = players.get(socket.id);
    if (!p) return;
    const now = Date.now();
    if (now - p.lastMove < 70) return;
    p.lastMove = now;
    const x = Number(data.x), z = Number(data.z), r = Number(data.r);
    if (![x, z, r].every(Number.isFinite)) return;
    p.x = Math.max(-240, Math.min(240, x));
    p.z = Math.max(-240, Math.min(240, z));
    p.r = Math.max(-Math.PI * 4, Math.min(Math.PI * 4, r));
    socket.broadcast.emit("player-moved", { id: socket.id, n: p.n, x: p.x, z: p.z, r: p.r });
  });

  socket.on("chat", (value) => {
    const p = players.get(socket.id);
    if (!p) return;
    const now = Date.now();
    if (now - p.lastChat < 700) return;
    p.lastChat = now;
    const text = String(value || "").replace(/[<>]/g, "").trim().slice(0, 200);
    if (!text) return;
    socket.broadcast.emit("chat", { id: socket.id, name: p.n, text });
  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    socket.broadcast.emit("player-left", socket.id);
    io.emit("players", publicPlayers());
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`RP MASTER server listening on ${PORT}`);
});
