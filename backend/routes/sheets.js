// ============================================================
// Google Sheets-backed CRM (Express dev). The Worker (worker/index.js) calls the
// same dispatcher, so the two route tables cannot drift apart.
//
// Verify the bearer session here. The shared dispatcher checks owner identity.
// ============================================================
import { Router } from 'express';
import { verifyUserToken } from '../google.js';
import { handleSheetsRequest } from '../sheets.js';

const router = Router();

router.all('/:action', async (req, res) => {
  const header = req.headers.authorization || '';
  const user = await verifyUserToken(header.startsWith('Bearer ') ? header.slice(7) : '');
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  const result = await handleSheetsRequest(req.method, req.params.action, req.query, req.body || {}, { user });
  if (!result) return res.status(404).json({ error: 'Not found' });
  res.status(result.status).json(result.json);
});

export default router;
