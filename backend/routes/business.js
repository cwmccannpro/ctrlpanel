import { Router } from 'express';
import { handleBusinessRequest } from '../business.js';

// Thin adapter: the shared dispatcher in backend/business.js serves Express and the Worker.
const router = Router();
router.use(async (req, res) => {
  try {
    const headers = new Headers();
    for (const key of ['authorization', 'cookie', 'content-type']) if (req.headers[key]) headers.set(key, req.headers[key]);
    const response = await handleBusinessRequest(new Request(`${req.protocol}://${req.get('host')}${req.originalUrl}`, {
      method: req.method, headers, redirect: 'manual',
      ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: JSON.stringify(req.body || {}) }),
    }));
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.status(response.status).send(await response.text());
  } catch { res.status(500).json({ error: 'Something went wrong. Try again.' }); }
});
export default router;
