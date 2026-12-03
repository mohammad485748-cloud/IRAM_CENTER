// RP MASTER multiplayer server — Express + Socket.IO
// Render: Build Command = npm install | Start Command = npm start
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling']
});
const PORT = process.env.PORT || 8080;
const MAX_PLAYERS = 50;
const players = new Map();

app.get('/health', (_req, res) => res.json({ ok: true, server: 'RP MASTER', players: players.size }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

io.on('connection', socket => {
  socket.on('join', data => {
    if (players.has(socket.id)) return;
    if (players.size >= MAX_PLAYERS) {
      socket.emit('server-full');
      return;
    }
    const p = {
      id: socket.id,
      name: String(data?.name || 'بازیکن').trim().slice(0, 16) || 'بازیکن',
      x: 0, z: 0, r: 0
    };
    players.set(socket.id, p);
    socket.emit('joined', { id: socket.id, name: p.name });
    socket.emit('players', [...players.values()].filter(x => x.id !== socket.id));
    socket.broadcast.emit('player-moved', p);
  });

  socket.on('move', data => {
    const p = players.get(socket.id);
    if (!p || !data || typeof data !== 'object') return;
    const x = Number(data.x), z = Number(data.z), r = Number(data.r);
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(r)) return;
    p.x = Math.max(-2000, Math.min(2000, x));
    p.z = Math.max(-2000, Math.min(2000, z));
    p.r = r;
    socket.broadcast.emit('player-moved', p);
  });

  socket.on('chat', text => {
    const p = players.get(socket.id);
    if (!p) return;
    const message = String(text || '').trim().slice(0, 200);
    if (message) io.emit('chat', { id: socket.id, name: p.name, text: message });
  });

  socket.on('disconnect', () => {
    if (players.delete(socket.id)) io.emit('player-left', socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`RP MASTER listening on ${PORT}`));
