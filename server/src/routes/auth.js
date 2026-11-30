// /api/auth — login, "who am I", change password
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { login, changePassword, requireAuth } from '../auth.js';

const router = Router();

// Max 10 wrong passwords per 15 minutes from one internet address.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
});

router.post('/login', loginLimiter, (req, res) => {
  const { username, password } = req.body || {};
  const result = login(username, password);
  if (!result) return res.status(401).json({ error: 'Wrong username or password' });
  res.json(result);
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ username: req.user.username });
});

router.post('/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const result = changePassword(currentPassword, newPassword);
  if (!result.ok) return res.status(400).json({ error: result.error });
  res.json({ token: result.token, username: result.username });
});

export default router;
