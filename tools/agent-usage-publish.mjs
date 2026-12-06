import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';
import { readDesktopAgentUsage } from './agent-usage-desktop.mjs';

const EVERY_FIVE_MINUTES = 5 * 60_000;
const ENDPOINT = 'https://ctrlpanel.cwmccann.pro/api/agent-usage';
const credentialFile = join(homedir(), '.ctrlpanel', 'agent-usage-credential.dpapi');
const once = process.argv.includes('--once');

async function loadKey() {
  const command = `$ErrorActionPreference = 'Stop';
    Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1');
    $secure = (Get-Content -LiteralPath $env:CTRLPANEL_USAGE_CREDENTIAL -Raw).Trim() | ConvertTo-SecureString;
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure);
    try { [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }`;
  const { stdout } = await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    env: { ...process.env, CTRLPANEL_USAGE_CREDENTIAL: credentialFile }, windowsHide: true, timeout: 10_000,
  }).catch(() => { throw new Error('Could not access the Windows usage credential.'); });
  const key = stdout.trim();
  if (!/^ctpu_[a-f0-9]{64}$/.test(key)) throw new Error('Invalid desktop usage credential.');
  return key;
}

try {
  const key = await loadKey();
  do {
    try {
      const readings = await readDesktopAgentUsage();
      const body = Object.fromEntries(Object.entries(readings)
        .filter(([, sample]) => sample?.windows?.length)
        .map(([provider, { windows, sampledAt }]) => [provider, { windows, sampledAt }]));
      const response = await fetch(ENDPOINT, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`Usage sync returned HTTP ${response.status}.`);
      if (once) console.log(`Usage sync succeeded. Providers reporting: ${Object.keys(body).join(', ') || 'none yet'}.`);
    } catch (error) {
      if (once) throw error;
    }
    if (!once) await setTimeout(EVERY_FIVE_MINUTES);
  } while (!once);
} catch (error) {
  console.error(`CTRLpanel usage publisher stopped. ${error.message}`);
  process.exitCode = 1;
}
