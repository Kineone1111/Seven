// Finger Trails server: serves the page and passes finger positions
// between the two phones in the same room.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;

// Only these files are public. Anything else gets the game page.
const FILES = {
  '/manifest.json': 'application/manifest+json',
  '/icon.svg': 'image/svg+xml',
  '/icon-192.png': 'image/png',
  '/icon-512.png': 'image/png',
  '/apple-touch-icon.png': 'image/png',
  '/solo-chords.html': 'text/html; charset=utf-8'
};

const server = http.createServer((req, res) => {
  const pathname = req.url.split('?')[0];
  const known = Object.hasOwn(FILES, pathname);
  const file = known ? pathname.slice(1) : 'index.html';
  const type = known ? FILES[pathname] : 'text/html; charset=utf-8';
  fs.readFile(path.join(__dirname, file), (err, data) => {
    if (err) {
      res.writeHead(500);
      return res.end('Could not load the page.');
    }
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const rooms = new Map(); // room code -> Set of connected phones

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const code = (url.searchParams.get('room') || '').slice(0, 32);
  if (!code) {
    ws.close();
    return;
  }

  let room = rooms.get(code);
  if (!room) {
    room = new Set();
    rooms.set(code, room);
  }

  // Only two people per room
  if (room.size >= 2) {
    ws.send(JSON.stringify({ type: 'full' }));
    ws.close();
    return;
  }

  room.add(ws);
  for (const s of room) {
    s.send(JSON.stringify({ type: 'joined', others: room.size - 1 }));
  }

  ws.on('message', msg => {
    let data;
    try {
      data = JSON.parse(msg);
    } catch {
      return;
    }
    if (!['down', 'move', 'up'].includes(data.type)) return;

    // Pass the finger position to the other phone only
    const out = JSON.stringify({
      type: data.type,
      id: Number(data.id) || 0,
      x: Number(data.x) || 0,
      y: Number(data.y) || 0
    });
    for (const s of room) {
      if (s !== ws && s.readyState === 1) s.send(out);
    }
  });

  ws.on('close', () => {
    room.delete(ws);
    if (room.size === 0) {
      rooms.delete(code);
    } else {
      for (const s of room) s.send(JSON.stringify({ type: 'left' }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`Finger Trails is running on port ${PORT}`);
});
