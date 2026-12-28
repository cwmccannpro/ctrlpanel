# CTRLpanel context network

**Proposed first release · Local Claude Code and Codex on Windows**

Open a channel folder in Claude Code and it knows who the channel is for. Change the channel's standing editorial rule there. Open the same folder in Codex tomorrow and it has the new rule, its source and the shared production standards. The rest of the conversation stays out of CTRLpanel.

## What belongs in the network

The unit of memory is a fact about a workspace. A session is a temporary way to read or contribute facts. No chat archive, session timeline, conversation summaries or transcript indexing. No need to run Obsidian.

| Workspace | What a new session should know | Scope |
| --- | --- | --- |
| Content Factory | Purpose, production steps, shared quality rules, available engines and a directory of channels with a one-line description each | Shared across its linked channels only |
| Channel | What it's about, audience and promise, recurring topics, tone, hooks, visual identity, formats, exclusions, platforms, cadence and lasting decisions | This channel plus allowed shared rules |
| Business | Services, ideal customer, positioning, service area, differentiation, voice, operating rules, approved pricing policy and goals | This business only. Exclude contact records, conversations, deals and credentials |
| Other project | Purpose, current objective, architecture, constraints, conventions and reasons for durable decisions | This project and its mapped worktrees |

Use the existing project name, goal, description, charter and saved channel settings where available. Missing fields stay unknown. Never present UI defaults as confirmed facts. Tasks, schedules and metrics already in CTRLpanel can be queried separately when relevant. Avoid copying them into permanent prose.

### Example of a single change

Suppose a fictional channel called Field Notes covers everyday wildlife. The owner tells Claude Code, “From now on, open with the animal's behavior before you name it.” 

1. The local integration resolves the active channel. It proposes one field change to **Hook rule** with a source type, date and previous version.
2. If the rule is in the designated source file, the watcher updates that field automatically. If it exists only in conversation, the agent submits the normalized rule for review. The original message stays out of storage.
3. Once accepted, the next Codex session receives the rule. A second channel still gets its own hook rule. Content Factory's directory still describes both channels.
4. “Try a spooky opening for this one” only affects the current video. “What if we did horror?” changes nothing. An assistant's suggestion alone is never a standing rule.

## How it should feel in CTRLpanel

Open **Context** on a project or **Notes** on a business. Keep custom tab names. The first view is a short editable profile with linked sources, inherited rules, and a small list of pending changes only when needed. Each field can show where it came from, when it changed, and whether its source is missing. Offer **Lock**, **Correct**, **Undo** and **Ignore suggestion**. Locked values always win. One rejected suggestion stays dismissed until its evidence changes.

On Content Factory, show the channel directory with each channel's premise and a link to its profile. A channel shows exactly which rules come from Content Factory. Changing a shared rule updates every inheriting channel without rewriting each note. Allow an explicit local override for editorial defaults. Keep mandatory shared restrictions separate and flag conflicts.

In the global graph, show the workspace, child channels, linked guides and lasting decisions first. Expand a node to see its sources. Use relationships such as **belongs to**, **inherits from** and **documented by**. No node per chat or per message. Add a **Preview assistant context** action so the owner can inspect exactly what leaves the workspace for a new session.

## How to connect the pieces

### 1. Bind folders once

- Keep CTRLpanel's existing project UUID as the identity for projects, channels and businesses. Store each device's local paths privately on that device. Give the bridge revocable access to selected workspaces only.
- Register the Content Factory root and bind active `Channels/<slug>` subfolders to channel IDs. Use the saved slug to suggest an unambiguous match during setup. Pin the ID after confirmation. Detect new active channel folders and offer a preview for unrecognized channels. Never auto-create from a template, sample, archive or backup.
- Use the most specific registered folder after canonicalizing paths and checking boundaries. Resolve approved Git worktrees using the shared Git directory plus any registered subpath. A folder moved, a duplicate slug or an ambiguous match should produce a visible unlinked state. Never use fuzzy name matching to choose a business.
- At the Content Factory root, load shared rules and the compact directory. When the owner names one unique channel, resolve it within that directory and retrieve its profile. An explicit channel selection or a validated file path can narrow the scope. Ask which channel if ambiguous. For multi-channel work, keep changes separate and require a specific target per update. Never promote a channel rule to the parent implicitly.
- For a business without a repository, bind a normal folder. For several businesses under one agency directory, bind separate subfolders. The parent gets no client details by default. Do not switch clients mid-thread. Start a fresh scoped session to prevent prior context carrying over.

### 2. Keep the sources current

| Source | Owner of the value | Behavior |
| --- | --- | --- |
| CTRLpanel fields | Existing project, business and channel editors | Read allowed fields directly on change. Never duplicate operational settings as editable AI facts. |
| Approved files | Designated live files, e.g. `CHANNEL.md`, `STYLE.md`, `DECISIONS.md` | Extract allowed sections locally. Sync changed fields with a section reference and content digest. Skip secrets and unrelated sections. |
| Explicit profile edits | Owner | Save immediately, preserve versions and support locks. Show discrepancies with source files. |
| New information from an assistant | Owner-reviewed suggestion | Save just the proposed field, value and source label. Allow optional auto-accept for low-risk, previously empty fields after testing. |

Start with one writer per field. File-backed edits in the profile can be explicit overrides. Do not write into project files automatically in the pilot. Leave existing opt-in two-way files alone. Missing files mark facts stale and excluded from automatic context until resolved. Never silently delete or replace a reviewed value. Conflicts show old and proposed values side by side.

Run a Windows bridge at sign-in. Watch approved files with a short debounce and reconcile at startup, on reconnect and periodically for missed events. Watch CTRLpanel revisions too. Keep a small per-workspace cache and an encrypted retry queue of normalized changes only. Show folder, last success, pending count, last error and a test button. Never show a successful sync merely because the process is running.

### 3. Give both agents the same view

| Moment | Local action |
| --- | --- |
| Start or resume | A trusted `SessionStart` hook resolves the folder and supplies a compact current profile as reference data. Aim for 500–1,000 tokens. If unavailable, continue without it and surface the reason. |
| More detail needed | A scoped MCP read retrieves a field or an approved source section from that workspace. No full-library search. |
| A durable fact changes | A shared agent instruction asks Claude Code or Codex to call a scoped MCP proposal tool with the field, normalized value, scope and expected revision. The tool validates the allowed fields and records only a minimal change. |
| Turn ends | A `Stop` hook signals the bridge to reconcile approved changed files. Ignore assistant text and transcript paths. No extra model call on every turn. |
| Other assistant is already open | Refresh on a later prompt when the profile revision changed, or on the next explicit read. Never interrupt a running turn. |

**Capture limit.** File changes can be detected deterministically. A preference mentioned only in conversation depends on the assistant making the structured tool call. Provide “Remember this for this channel” as a fallback, with visible confirmation. A stop hook by itself cannot reliably decide what the owner meant to keep.

The local hook must discard unneeded input without logging it. Do not retain prompts, assistant replies, transcripts, tool output, raw paths in cloud storage, or session IDs in the graph. If a temporary binding needs a session ID, keep it local and expire it. Keep untrusted note text separate from instructions. Never let a note authorize commands or change permissions.

### 4. Extend the current code

- [Context workspace](../src/pages/KnowledgeBase.jsx) and [folder catalog](../src/lib/contextFolders.js) already scope notes by project. Reuse them, [workspace routes](../src/lib/projectRoutes.js) and [channel settings](../src/lib/projectKinds.js). New workspaces get a profile view from existing records without seeding empty notes.
- [Knowledge links](../src/lib/knowledge.js) already support ID-based wiki links. Render a profile as a derived view. Add workspace relationships to the graph by stable ID. A link alone never grants read access. Postgres is enough for this version.
- [File sync](../tools/ctrlpanel-file-sync.mjs) and [file selection](../tools/contentContext.mjs) supply useful conflict and filtering patterns. Add a field-only extraction path before any upload. Do not send entire documents through the existing full-note writer for this feature.
- [Local MCP](../tools/ctrlpanel-mcp.mjs) currently exposes manually requested note reads and saves. Add a separate limited mode for `read_profile`, `read_profile_section` and `propose_profile_change`. Bind reads and writes to a trusted local scope. Never let a model-supplied UUID or arbitrary path expand access. Keep the existing whole-library key out of automatic hooks.
- Add an owner-authenticated pairing flow and a dedicated, revocable device credential with project grants. Keep it protected locally using the existing Windows bridge pattern. Validate grants and ownership server-side in a shared Express/Worker dispatcher alongside [Knowledge](../backend/knowledge.js). Refuse access on revoked, unknown or mismatched bindings. Expire offline grants and clear disconnected caches.
- Add a migration and update [the schema](../supabase-schema.sql) together. Suggested rows are workspace links, field revisions with source and approval state, and device grants. Keep one current accepted value per workspace and field with compare-and-swap updates. Deduplicate retries by source, field and revision. Use owner RLS, same-owner link checks and service-only credential storage. Do not add a sessions table.
- Keep Business outbound disabled. Context sync must never start automations, send messages, post replies, schedule publishing or change operational settings. No server AI spend is required for the pilot.

## Pilot and release order

| Step | Deliverable | Proof before expanding |
| --- | --- | --- |
| 1. Check connections | Read-only folder mapping and source preview | Show missing paths and archived sources. Confirm one live or isolated sample channel and a second channel for isolation. No existing two-way writes. |
| 2. Read across tools | Content Factory directory, profiles, shared rules, file watcher and both startup hooks | Change one allowed source section. A fresh Claude Code and Codex session each know the change without a copy/paste. Turning off the bridge leaves both usable. |
| 3. Learn selected changes | Scoped proposals, review and rollback | A rule approved from Claude Code appears in Codex and vice versa. A one-off request, duplicate event and conflicting update leave the current rule intact. |
| 4. Verify isolation | One business, a second dummy business and a Git worktree | A unique test fact never leaks to a sibling, parent directory or unrelated business. Verify requests, logs, queue and database contain no raw chats. Revocation blocks further access. |
| 5. Expand the graph | Workspace links, stale-source checks and more folder bindings | Renames preserve IDs. Moving a folder into an archive pauses its sync. An offline edit retries once without overwriting a newer correction. |

**Local preflight.** From this checkout, `node tools/ctrlpanel-file-sync.mjs --offline` reported missing roots for all four configured channel mappings. Corresponding channel guides were found under Content Factory's archive. The scheduled Context Sync task described in [the setup notes](context-sync.md) was not visible, and no running file or vault watcher was found. Do not point the watcher at the archive or reactivate older two-way mappings as a shortcut. Verify the current active folder layout first. Live database and deployed sync state were not checked.

## What to borrow

[claude-obsidian](https://github.com/AgriciDaniel/claude-obsidian) demonstrates linked pages, source references, selective capture, stale-link checks and safe writes. Its [hook adapter](https://github.com/AgriciDaniel/claude-obsidian/blob/main/claude_obsidian/hook_adapter.py) provides startup context and status checks. Its [Windows guide](https://github.com/AgriciDaniel/claude-obsidian/blob/main/docs/windows-wsl.md) calls for WSL for vault writes. Keep Obsidian optional and reuse the existing [vault sync](context-sync.md) only for deliberately selected Markdown.

Use the documented [Claude Code hooks](https://code.claude.com/docs/en/hooks) and [Codex hooks](https://developers.openai.com/codex/hooks/) for local lifecycle events. Test each actual client with a harmless sample profile and complete its hook trust flow before enabling any real workspace. Local CLI availability alone does not prove a particular desktop thread invokes hooks.
