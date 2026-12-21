import { Router } from 'express';
import { handleInboxRequest } from '../inbox.js';
const router = Router();
router.use(async (req, res) => {
  try {
    const headers = new Headers();
    for (const key of ['authorization', 'cookie', 'content-type']) if (req.headers[key]) headers.set(key, req.headers[key]);
    const response = await handleInboxRequest(new Request(`${req.protocol}://${req.get('host')}${req.originalUrl}`, {
      method: req.method, headers,
      ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: JSON.stringify(req.body || {}) }),
    }));
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.status(response.status).send(await response.text());
  } catch { res.status(500).json({ error: 'Could not load the Inbox. Try again.' }); }
});
export default router;
