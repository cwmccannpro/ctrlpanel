// Operator-only configuration check. Prints names/callback URLs, never credentials.
import 'dotenv/config';
import { MAIL_PROVIDERS, providerClient } from '../backend/inboxProviders.js';
import { META_PROVIDERS } from '../backend/inboxMessaging.js';
import { inboxRedirect } from '../backend/inbox.js';

const missingBackend = [];
if (!(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)) missingBackend.push('SUPABASE_URL');
if (!(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY)) missingBackend.push('SUPABASE_ANON_KEY');
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missingBackend.push('SUPABASE_SERVICE_ROLE_KEY');
if (!process.env.FRONTEND_URL) missingBackend.push('FRONTEND_URL');
const providers = Object.entries({ ...MAIL_PROVIDERS, ...META_PROVIDERS }).map(([id, provider]) => {
  const client = providerClient(provider);
  const missing = [!client.id && provider.client, !client.secret && provider.secret].filter(Boolean);
  const callback = inboxRedirect(id);
  if (!callback) missing.push(provider.redirect);
  return { id, callback, ready: !missing.length && !missingBackend.length, missing };
});
console.log(JSON.stringify({ backend: { ready: !missingBackend.length, missing: missingBackend }, providers,
  next: 'Register the callback URLs and permissions once in the provider developer consoles. Apply the Inbox migration. Then verify a real sign-in for each enabled provider.' }, null, 2));
if (missingBackend.length || providers.some(provider => !provider.ready)) process.exitCode = 1;
