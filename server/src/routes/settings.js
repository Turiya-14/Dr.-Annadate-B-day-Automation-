// /api/settings — shows how the app is set up (never shows the secret values themselves)
import { Router } from 'express';
import { config, turiyaConfigured } from '../config.js';
import { TZ } from '../lib/dates.js';
import { nextRun } from '../scheduler.js';
import { checkConnection } from '../services/turiya.js';

const router = Router();

// Read-only check: does the API key work, and is our template there? Sends NO message.
router.post('/turiya-check', async (req, res) => {
  res.json(await checkConnection());
});

function maskEnd(value, visible = 4) {
  if (!value) return null;
  return value.length <= visible ? '•'.repeat(value.length) : '•'.repeat(Math.min(6, value.length - visible)) + value.slice(-visible);
}

router.get('/settings', (req, res) => {
  const t = config.turiya;
  res.json({
    dryRun: config.dryRun,
    timezone: TZ,
    sendTime: config.sendTime.label,
    nextRun: nextRun(),
    schedulerEnabled: config.enableScheduler,
    template: { name: t.templateName, language: t.templateLang },
    turiya: {
      configured: turiyaConfigured(),
      baseUrl: t.baseUrl || null,
      apiKeySet: Boolean(t.apiKey), // only yes/no — the key itself never leaves the server
      wabaNumber: maskEnd(t.wabaNumber),
    },
    serverTime: new Date().toISOString(),
  });
});

export default router;
