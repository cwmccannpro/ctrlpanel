import { Router } from 'express';
import { handleAgentUsage } from '../agentUsage.js';
import { readDesktopAgentUsage } from '../../tools/agent-usage-desktop.mjs';

const router = Router();

router.all('/', async (req, res, next) => {
  try {
    const response = await handleAgentUsage(new Request('http://localhost/api/agent-usage', {
      method: req.method,
      headers: { authorization: req.get('authorization') || '' },
      ...(req.method === 'POST' ? { body: JSON.stringify(req.body ?? null) } : {}),
    }), { readDesktop: readDesktopAgentUsage });
    res.status(response.status);
    response.headers.forEach((value, key) => res.set(key, value));
    res.send(await response.text());
  } catch (error) {
    next(error);
  }
});

export default router;
