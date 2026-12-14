# Coding agent usage

CTRLpanel polls the signed-in user's usage snapshot every five minutes while visible. Codex provides subscription windows through its App Server. Claude usage is read every five minutes from the same endpoint as Claude Code's `/usage`, using the Claude Code sign-in in `%USERPROFILE%\.claude\.credentials.json`. When that sign-in has expired, the publisher renews it and saves it back to the same file (never over a newer one Claude Code saved meanwhile); tokens never leave the PC. The Claude Code status line is still read as a fallback, and whichever sample is newer wins. Old values display as last reported until a new sample arrives.

## Windows desktop setup

1. Apply the `agent_usage_desktops` migration and deploy the Worker.
2. Run `powershell -File tools/agent-usage-install.ps1 -Prepare` as the desktop user. It stores a DPAPI-encrypted key under `%USERPROFILE%\.ctrlpanel` and prints its SHA-256 hash for provisioning.
3. In the Supabase SQL editor, insert a row in `public.agent_usage_desktops` with the owner's Auth UUID as `user_id` and the printed hash as `key_hash`. To revoke the desktop, remove that row or replace its hash.
4. Sign in to terminal `claude` once so `.credentials.json` exists. Optionally, in Claude Code's user settings, use `node <absolute-project-path>/tools/claude-usage-statusline.mjs` as the `statusLine.command`. If you already have a status line, have it forward the same JSON input to the collector. The collector writes only usage percentages and reset times.
5. Run `powershell -File tools/agent-usage-install.ps1`. This starts a hidden Windows task at sign-in that publishes every five minutes. `node tools/agent-usage-publish.mjs --once` checks the setup without printing percentages or credentials.

The desktop key can publish only to its paired account. The browser uses its CTRLpanel session to read that account's latest snapshot. For local development, `AGENT_USAGE_OWNER_ID` lets Express read the desktop directly.
