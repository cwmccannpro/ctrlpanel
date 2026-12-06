import { Router } from 'express';
import { handleCalendarRequest } from '../calendar.js';

const router = Router();
router.all('/*', async (req, res) => {
  const request = new Request(new URL(req.originalUrl, `${req.protocol}://${req.get('host')}`), {
    method: req.method,
    headers: {
      authorization: req.get('authorization') || '',
      cookie: req.get('cookie') || '',
      'if-match': req.get('if-match') || '',
      'content-type': 'application/json',
    },
    ...(['POST', 'PATCH'].includes(req.method) ? { body: JSON.stringify(req.body || {}) } : {}),
  });
  const response = await handleCalendarRequest(request, { frontend: process.env.FRONTEND_URL || 'http://localhost:5173' });
  res.status(response.status);
  response.headers.forEach((value, key) => res.set(key, value));
  res.send(await response.text());
});
export default router;
