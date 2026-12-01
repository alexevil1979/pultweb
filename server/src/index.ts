import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { initDatabase } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { coreRouter } from './routes/core.js';
import { crmRouter } from './routes/crm.js';
import { growthRouter } from './routes/growth.js';
import { agentRouter } from './routes/agent.js';
import { embedRouter, siteSettingsRouter } from './routes/siteSettings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(dbPath?: string): express.Express {
  const db = initDatabase(dbPath);
  seedDatabase(db);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', coreRouter);
  app.use('/api', crmRouter);
  app.use('/api', growthRouter);
  app.use('/api', siteSettingsRouter);
  app.use('/api/agent', agentRouter);
  app.use('/embed', embedRouter);

  // Serve built client if present (production / preview mode)
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '127.0.0.1';
  const app = createApp();
  app.listen(port, host, () => {
    console.log(`[ПУЛЬТ PRO API] Listening on http://${host}:${port}`);
  });
}
