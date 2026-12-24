import express from 'express';
import cors from 'cors';
import { ZodError } from 'zod';
import { config } from './config.js';
import { prisma } from './db.js';
import { getGeminiStatus } from './engine/geminiDistiller.js';
import optimizeRoutes from './routes/optimize.js';
import runsRoutes from './routes/runs.js';
import promptsRoutes from './routes/prompts.js';
import dashboardRoutes from './routes/dashboard.js';
import exportRoutes from './routes/export.js';

const app = express();

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow configured origin, local dev ports, or non-browser tools
      if (
        !origin ||
        origin === config.CLIENT_ORIGIN ||
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
      ) {
        cb(null, true);
        return;
      }
      cb(null, false);
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', async (_req, res) => {
  let dbConnected = false;
  let dbError: string | undefined;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : 'Database connection failed';
  }

  res.json({
    ok: true,
    service: 'ilovetokens-server',
    nodeVersion: process.version,
    database: {
      connected: dbConnected,
      error: dbError,
    },
    gemini: getGeminiStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', optimizeRoutes);
app.use('/api/runs', runsRoutes);
app.use('/api/prompts', promptsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api', exportRoutes);

// Global error handler
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err instanceof ZodError) {
      res.status(400).json({
        error: 'Validation error',
        details: err.flatten(),
      });
      return;
    }

    const prismaErr = err as { code?: string; message?: string };
    if (prismaErr?.code === 'P2025') {
      res.status(404).json({ error: 'Record not found' });
      return;
    }

    console.error('API Error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  },
);

const server = app.listen(config.PORT, () => {
  const gemini = getGeminiStatus();
  console.log(
    `[ILoveTokens] API listening on http://localhost:${config.PORT} (Gemini key: ${gemini.configured ? 'configured' : 'not set — deterministic mode active'})`,
  );
});

process.on('SIGTERM', () => {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});
