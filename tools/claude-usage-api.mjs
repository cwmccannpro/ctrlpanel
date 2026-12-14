import { exec } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { claudeApiWindows } from '../src/lib/agentUsage.js';

// Reads the signed-in Claude subscription's usage windows the same way Claude Code's /usage does,
// so the toolbar stays current even when only the desktop app is in use. Tokens never leave this PC.
const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
const TOKEN_URL = 'https://platform.claude.com/v1/oauth/token';
const CLIENT_ID = '9d1c250a-e61b-44d9-88ed-5944d1962f5e';
const REFRESH_MARGIN_MS = 5 * 60_000;

export const claudeCredentialsPath = process.env.CLAUDE_CREDENTIALS_PATH ||
  join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), '.credentials.json');

let userAgent;
async function claudeUserAgent() {
  if (!userAgent) {
    // A fixed command string: on Windows the npm-installed claude is a .cmd shim that needs a shell.
    const { stdout } = await promisify(exec)('claude --version', { windowsHide: true, timeout: 10_000 })
      .catch(() => ({ stdout: '' }));
    const version = /\d+\.\d+\.\d+/.exec(stdout)?.[0];
    userAgent = version ? `claude-code/${version}` : 'claude-code';
  }
  return userAgent;
}

async function readCredentials(path) {
  const file = JSON.parse(await readFile(path, 'utf8'));
  if (!file?.claudeAiOauth?.accessToken) throw new Error('Claude Code is not signed in.');
  return file;
}

async function writeCredentials(path, file) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(file), { mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function refresh(path, stale, fetchImpl, now) {
  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: stale.claudeAiOauth.refreshToken, client_id: CLIENT_ID }),
  });
  if (!response.ok) throw new Error(`Claude sign-in renewal returned HTTP ${response.status}.`);
  const token = await response.json();
  if (typeof token?.access_token !== 'string' || !token.access_token) throw new Error('Claude sign-in renewal failed.');
  // Claude Code may have renewed the sign-in while we were waiting; never overwrite a newer one.
  const latest = await readCredentials(path);
  if (latest.claudeAiOauth.refreshToken !== stale.claudeAiOauth.refreshToken) return latest.claudeAiOauth.accessToken;
  latest.claudeAiOauth = {
    ...latest.claudeAiOauth,
    accessToken: token.access_token,
    refreshToken: token.refresh_token || latest.claudeAiOauth.refreshToken,
    expiresAt: now() + (Number.isFinite(token.expires_in) ? token.expires_in * 1000 : 3_600_000),
  };
  await writeCredentials(path, latest);
  return token.access_token;
}

export async function readClaudeUsage({ path = claudeCredentialsPath, fetchImpl = fetch, now = Date.now } = {}) {
  const credentials = await readCredentials(path);
  const { accessToken, refreshToken, expiresAt } = credentials.claudeAiOauth;
  const expired = Number.isFinite(expiresAt) && expiresAt - REFRESH_MARGIN_MS <= now();
  const token = expired && refreshToken ? await refresh(path, credentials, fetchImpl, now) : accessToken;
  const response = await fetchImpl(USAGE_URL, {
    redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: {
      authorization: `Bearer ${token}`,
      'anthropic-beta': 'oauth-2025-04-20',
      'user-agent': await claudeUserAgent(),
    },
  });
  if (!response.ok) throw new Error(`Claude usage returned HTTP ${response.status}.`);
  return { windows: claudeApiWindows(await response.json()), sampledAt: now() };
}
