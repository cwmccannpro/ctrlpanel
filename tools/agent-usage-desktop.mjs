import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { codexWindows } from '../src/lib/agentUsage.js';
import { readClaudeUsage } from './claude-usage-api.mjs';

export const claudeUsagePath = process.env.CLAUDE_USAGE_PATH || join(homedir(), '.ctrlpanel', 'claude-usage.json');

export function readCodexUsage(executable = process.env.CODEX_USAGE_EXECUTABLE || 'codex') {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['app-server', '--listen', 'stdio://'], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    const lines = createInterface({ input: child.stdout });
    const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
    let closed = false;
    const close = (error, windows) => {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      lines.close();
      child.stdin.destroy();
      child.kill();
      if (error) reject(error);
      else resolve({ windows, sampledAt: Date.now() });
    };
    const timeout = setTimeout(() => close(new Error('Codex usage timed out.')), 10_000);
    child.once('error', close);
    child.once('exit', () => close(new Error('Codex app server stopped.')));
    child.stdin.on('error', close);
    lines.on('line', (line) => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.error && (message.id === 1 || message.id === 2)) {
        close(new Error('Codex did not return account limits.'));
      } else if (message.id === 1) {
        send({ method: 'initialized' });
        send({ id: 2, method: 'account/rateLimits/read' });
      } else if (message.id === 2) {
        close(null, codexWindows(message.result));
      }
    });
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'ctrlpanel', version: '0.1.0' } } });
  });
}

let codexSample;
let fetchCodex;
let attemptedAt = 0;
let claudeApiSample;
let fetchClaude;
let claudeAttemptedAt = 0;

const isSample = (sample) => Array.isArray(sample?.windows) && sample.windows.length > 0 && Number.isFinite(sample.sampledAt);

export async function readDesktopAgentUsage({ readClaudeApi = readClaudeUsage } = {}) {
  if (!fetchCodex && Date.now() - attemptedAt >= 5 * 60_000) {
    attemptedAt = Date.now();
    fetchCodex = readCodexUsage().then((sample) => {
      codexSample = sample.windows.length ? sample : { status: 'No limits reported' };
    }).catch(() => {
      codexSample = { ...codexSample, stale: true, status: 'Codex sync unavailable' };
    }).finally(() => { fetchCodex = null; });
  }
  if (!fetchClaude && Date.now() - claudeAttemptedAt >= 5 * 60_000) {
    claudeAttemptedAt = Date.now();
    fetchClaude = readClaudeApi().then((sample) => {
      if (isSample(sample)) claudeApiSample = sample;
    }).catch(() => {}).finally(() => { fetchClaude = null; });
  }

  const statusLine = await readFile(claudeUsagePath, 'utf8').then(JSON.parse).catch(() => null);
  await Promise.all([fetchCodex, fetchClaude]);
  // Prefer whichever source saw Claude most recently: the usage API or a terminal status line.
  const claude = [claudeApiSample, statusLine].filter(isSample).sort((a, b) => b.sampledAt - a.sampledAt)[0];
  return {
    codex: codexSample,
    claude: claude ? {
      windows: claude.windows,
      sampledAt: claude.sampledAt,
      stale: Date.now() - claude.sampledAt > 15 * 60_000 || claude.windows.some(window => window.resetAt && window.resetAt <= Date.now()),
    } : { status: 'Awaiting Claude Code' },
  };
}
