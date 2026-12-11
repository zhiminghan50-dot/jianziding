import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import QRCode from 'qrcode';
import { RoomManager } from './roomManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT || 3000);

function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

const app = express();
app.use(express.json());

// Allow cross-origin access for Capacitor iOS/Android apps & dev client
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, status: 'healthy' });
});

function isPrivateOrLocalHost(host: string): boolean {
  const clean = host.split(':')[0].toLowerCase();
  return (
    clean === 'localhost' ||
    clean === '127.0.0.1' ||
    clean === '::1' ||
    clean.startsWith('192.168.') ||
    clean.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(clean)
  );
}

app.get('/api/server-info', async (req, res) => {
  const lanIps = getLanAddresses();
  const lanUrls = lanIps.map((ip) => `http://${ip}:${PORT}`);
  const room = typeof req.query.room === 'string' ? req.query.room : '';
  const querySuffix = room ? `/?room=${encodeURIComponent(room)}` : '';

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const reqHost = forwardedHost || req.headers.host || '';
  const proto = forwardedProto || (req.secure ? 'https' : 'http');

  let baseUrl = '';
  if (reqHost && !isPrivateOrLocalHost(reqHost)) {
    // Public cloud deployment domain (Zeabur / Render / Railway / Custom domain)
    baseUrl = `${proto}://${reqHost}`;
  } else if (lanUrls[0]) {
    baseUrl = lanUrls[0];
  } else {
    baseUrl = `http://localhost:${PORT}`;
  }

  const targetUrl = `${baseUrl}${querySuffix}`;

  let qrDataUrl = '';
  try {
    qrDataUrl = await QRCode.toDataURL(targetUrl, {
      margin: 1,
      width: 220,
      color: { dark: '#0b2d1f', light: '#fffdf7' },
    });
  } catch {
    qrDataUrl = '';
  }

  res.json({
    port: PORT,
    isPublic: Boolean(reqHost && !isPrivateOrLocalHost(reqHost)),
    lanUrls,
    primaryUrl: targetUrl,
    qrDataUrl,
  });
});

if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      setHeaders: (res, filePath) => {
        if (
          filePath.endsWith('index.html') ||
          filePath.endsWith('manifest.webmanifest')
        ) {
          res.setHeader(
            'Cache-Control',
            'no-store, no-cache, must-revalidate, proxy-revalidate'
          );
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
      next();
      return;
    }
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    );
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 2 * 1024 * 1024,
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const roomManager = new RoomManager(io);

io.on('connection', (socket) => {
  socket.on('room:create', (payload, cb) => {
    const res = roomManager.createRoom(socket, payload);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:join', (payload, cb) => {
    const res = roomManager.joinRoom(socket, payload);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:updateConfig', (payload, cb) => {
    const res = roomManager.updateConfig(socket, payload);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:toggleAI', (payload: { seatIndex: number }, cb) => {
    const res = roomManager.toggleAISeat(socket, payload.seatIndex);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:fillAI', (_payload, cb) => {
    const res = roomManager.fillAllAI(socket);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:ready', (_payload, cb) => {
    const res = roomManager.toggleReady(socket);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:start', (payload: { autoFillAI?: boolean } | undefined, cb) => {
    const res = roomManager.startGame(socket, Boolean(payload?.autoFillAI));
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:bid', (payload: { want: boolean }, cb) => {
    const res = roomManager.handleBid(socket, Boolean(payload?.want));
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:callFriend', (payload: { cardId: string | null }, cb) => {
    const res = roomManager.handleCallFriend(socket, payload?.cardId ?? null);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:play', (payload: { cardIds: string[] }, cb) => {
    const res = roomManager.handlePlay(socket, payload?.cardIds ?? []);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('game:pass', (_payload, cb) => {
    const res = roomManager.handlePass(socket);
    if (typeof cb === 'function') cb(res);
  });

  socket.on('room:chat', (payload: { text: string }) => {
    roomManager.handleChat(socket, payload?.text ?? '');
  });

  socket.on(
    'room:voice',
    (
      payload: {
        audioBase64?: string;
        audio?: Buffer | Uint8Array | ArrayBuffer;
        durationMs: number;
      },
      cb
    ) => {
      const res = roomManager.handleVoice(socket, payload);
      if (typeof cb === 'function') cb(res);
    }
  );

  socket.on('room:leave', () => {
    roomManager.leaveCurrentRoom(socket);
  });

  socket.on('disconnect', () => {
    roomManager.handleDisconnect(socket);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLanAddresses();
  console.log('\n🎴 黄骅尖子顶（打娘娘）联机服务器已启动！');
  console.log(`   本机访问：http://localhost:${PORT}`);
  if (ips.length > 0) {
    for (const ip of ips) {
      console.log(`   手机同WiFi访问：http://${ip}:${PORT}`);
    }
  }
  console.log('');
});
