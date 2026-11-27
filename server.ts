import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'smart-ai-trader-shell',
      mode: 'frontend-sample-architecture',
      capabilities: {
        postgresqlConnected: false,
        authenticationConnected: false,
        hermesAgentConnected: false,
        n8nConnected: false,
      },
      message:
        'Frontend shell active with labeled sample data. Backend persistence and live integrations are not yet implemented.',
    });
  });

  app.all('/api/v1/*', (req: Request, res: Response) => {
    res.status(501).json({
      error: 'NOT_IMPLEMENTED',
      endpoint: req.originalUrl,
      message:
        'Backend REST API endpoint is architectural scaffolding only. Database persistence and live integrations are not implemented yet.',
    });
  });

  return app;
}

async function start() {
  const PORT = Number(process.env.PORT) || 3000;
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart AI Trader shell listening on http://0.0.0.0:${PORT}`);
  });
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  start().catch((err) => {
    console.error('Failed to start Smart AI Trader server:', err);
    process.exit(1);
  });
}
