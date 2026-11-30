// ---------------------------------------------------------------------------
// app.js — wires everything together into one Express web server:
//   /api/...   → the backend (login required, except /api/auth/login + /api/health)
//   everything else → the React app (client/dist), so ONE server does it all
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { config } from './config.js';
import { requireAuth } from './auth.js';
import authRoutes from './routes/auth.js';
import peopleRoutes from './routes/people.js';
import importRoutes from './routes/import.js';
import messageRoutes from './routes/messages.js';
import birthdayRoutes from './routes/birthdays.js';
import settingsRoutes from './routes/settings.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // nginx runs on the same machine and forwards requests — trust it for the real visitor IP.
  app.set('trust proxy', 'loopback');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // nginx + certbot handle HTTPS; don't force it here (keeps local/LAN testing working)
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // ---- public API ----
  app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);

  // ---- everything below needs a login ----
  app.use('/api', requireAuth);
  app.use('/api/people', peopleRoutes);
  app.use('/api/import', importRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api', birthdayRoutes);
  app.use('/api', settingsRoutes);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // ---- the React app (after `npm run build`) ----
  const indexHtml = path.join(config.clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(
      express.static(config.clientDist, {
        index: false,
        setHeaders(res, filePath) {
          // Files in /assets have a fingerprint in their name → cache for a year.
          // Everything else (index.html, sw.js, manifest) must always be fresh.
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    // Any other page (/people, /upload …) → index.html, React decides what to show.
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (req, res) =>
      res.type('text').send('The API is running. Build the app first:  npm run build  (in the project folder)'),
    );
  }

  // ---- errors ----
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too big (max 10 MB)' : `Upload problem: ${err.message}`;
      return res.status(400).json({ error: message });
    }
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too big' });
    console.error('[server] unexpected error:', err);
    res.status(500).json({ error: 'Something went wrong on the server. Check the server logs.' });
  });

  return app;
}
