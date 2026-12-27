// ============================================================
// CTRLpanel — Express backend entry point (port 3001)
// Run from the project root: `npm run server`
// ============================================================
import 'dotenv/config';
import express from 'express';
import cors from 'cors';

import aiRoutes from './routes/ai.js';
import agentUsageRoutes from './routes/agentUsage.js';
import calendarRoutes from './routes/calendar.js';
import icalRoutes from './routes/ical.js';
import caldavRoutes from './routes/caldav.js';
import financeRoutes from './routes/finance.js';
import nutritionRoutes from './routes/nutrition.js';
import youtubeRoutes from './routes/youtube.js';
import instagramRoutes from './routes/instagram.js';
import socialRoutes from './routes/socials.js';
import sheetsRoutes from './routes/sheets.js';
import knowledgeRoutes from './routes/knowledge.js';
import roomRoutes from './routes/room.js';
import inboxRoutes from './routes/inbox.js';
import businessRoutes from './routes/business.js';
import widgetRoutes from './routes/widget.js';

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  })
);
app.use(express.json({ limit: '1mb' }));
app.use('/api/knowledge', knowledgeRoutes);
app.use('/api/room', roomRoutes);
app.use('/api/inbox', inboxRoutes);
app.use('/api/widget', widgetRoutes); // desktop + phone quick-capture widgets
app.use('/api/business', businessRoutes); // business workspaces (agency mode)
app.use('/api/public', businessRoutes); // public lead forms + review requests

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'ctrlpanel-backend',
    ts: Date.now(),
  });
});

app.use('/api/ai', aiRoutes);
app.use('/api/agent-usage', agentUsageRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/ical', icalRoutes); // read-only .ics feeds (iCloud public calendars etc.)
app.use('/api/caldav', caldavRoutes); // iCloud Calendar read + write (CalDAV, app-specific password)
app.use('/api/finance', financeRoutes);
app.use('/api/nutrition', nutritionRoutes); // external API-key logging
app.use('/api/youtube', youtubeRoutes); // YouTube channel analytics (per-user OAuth)
app.use('/api/instagram', instagramRoutes); // Instagram account analytics (per-user OAuth)
app.use('/api/x', socialRoutes); // X accounts + content analytics
app.use('/api/tiktok', socialRoutes);
app.use('/api/sheets', sheetsRoutes); // Google Sheets-backed CRM (service account)

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`CTRLpanel backend running on http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn('  ⚠ ANTHROPIC_API_KEY not set — Master Controller chat will return an error until it is added to .env');
  }
});
