import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { MultiplayerManager } from './MultiplayerManager';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

export interface ServerOptions {
  dev?: boolean;
  rootDir?: string;
  countdownStepMs?: number;
}

export interface RunningMultiplayerServer {
  app: express.Express;
  httpServer: http.Server;
  wss: WebSocketServer;
  manager: MultiplayerManager;
  close: () => Promise<void>;
}

export async function createMultiplayerHttpServer(
  opts: ServerOptions = {}
): Promise<RunningMultiplayerServer> {
  const rootDir = opts.rootDir ?? ROOT_DIR;
  const distDir = path.join(rootDir, 'dist');
  const isDev =
    opts.dev ??
    (process.env.NODE_ENV !== 'production' && process.env.npm_lifecycle_event !== 'start');

  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const manager = new MultiplayerManager({ countdownStepMs: opts.countdownStepMs });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ...manager.getStats() });
  });

  app.get('/api/multiplayer/rooms', (_req, res) => {
    res.json({
      rooms: manager.getPublicRooms(),
      stats: manager.getStats(),
    });
  });

  let viteServer: { middlewares: express.RequestHandler; close: () => Promise<void> } | null = null;
  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    viteServer = await createViteServer({
      root: rootDir,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('*', (_req, res) => {
      res.status(503).send('Build missing. Run npm run build first.');
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 16384,
  });

  const aliveSockets = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    const clientId = manager.registerClient({
      send: (payload: string) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(payload);
        }
      },
      close: () => {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      },
    });

    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      manager.handleMessage(clientId, data.toString());
    });

    ws.on('close', () => {
      manager.unregisterClient(clientId);
    });

    ws.on('error', () => {
      manager.unregisterClient(clientId);
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!aliveSockets.get(ws)) {
        ws.terminate();
        continue;
      }
      aliveSockets.set(ws, false);
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 20000);

  const close = async (): Promise<void> => {
    clearInterval(heartbeat);
    for (const ws of wss.clients) {
      ws.terminate();
    }
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    manager.dispose();
    if (viteServer) {
      await viteServer.close();
    }
    await new Promise<void>((resolve) => {
      if (!httpServer.listening) {
        resolve();
        return;
      }
      httpServer.close(() => resolve());
    });
  };

  return { app, httpServer, wss, manager, close };
}

export async function startServer(): Promise<RunningMultiplayerServer> {
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = '0.0.0.0';
  const srv = await createMultiplayerHttpServer();

  await new Promise<void>((resolve) => {
    srv.httpServer.listen(PORT, HOST, () => {
      console.log(`Anime Clash server listening on http://${HOST}:${PORT}`);
      resolve();
    });
  });

  const shutdown = () => {
    void srv.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  return srv;
}
