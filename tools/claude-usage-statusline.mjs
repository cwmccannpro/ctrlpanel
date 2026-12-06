import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { claudeWindows } from '../src/lib/agentUsage.js';
import { claudeUsagePath } from './agent-usage-desktop.mjs';

try {
  const input = JSON.parse(await buffer(process.stdin));
  const windows = claudeWindows(input);
  if (windows.length) {
    await mkdir(dirname(claudeUsagePath), { recursive: true });
    const temporary = `${claudeUsagePath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify({ windows, sampledAt: Date.now() }), { mode: 0o600 });
      await rename(temporary, claudeUsagePath);
    } finally {
      await rm(temporary, { force: true });
    }
    process.stdout.write(windows.map(({ label, used }) => `${label} ${Math.round(used)}% used`).join(' · '));
  }
} catch {
  // Status-line errors should never expose the provider payload.
  process.exitCode = 1;
}
