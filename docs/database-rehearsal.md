# Database baseline and recovery rehearsal

Checked on 2026-12-27 against the schema in 807a0ef. Production migrations remain on hold until a recovery point and a separate copy of the Storage file contents have been verified. No new tables or row backfills are needed for this baseline.

## Repeat the isolated check

From the repository root with Node 22 or newer, run these commands.

    npm --prefix tools/schema-check ci --ignore-scripts
    npm --prefix tools/schema-check test

The pinned PGlite dependency is confined to the tool. It runs PostgreSQL 17.5 in memory. Tests provision two synthetic identities and minimal Auth, Storage, permissions and Realtime fixtures. There are no provider clients, database URLs, credentials or network bridges. The snapshot comparison includes every row in the fixture's public, auth and storage schemas.

The rehearsal installs the canonical schema, verifies owner isolation on selected tables, checks reading-file paths and employee/calendar preferences, and compares saved rows after a second application. It applies and rolls back the accent and schedule migrations in separate transactions. Finally, it loads a synthetic archive into a new database and checks that polling cannot replay a claimed command. The legacy schedule case models the older columns. It does not import the deployed relay implementation or exercise hardware, hosted Auth, or real Storage bytes.

## Production comparison

Read the catalog through the connected project matching the application URL. Compare by object and behavior, since the repository and hosted ledger both have 29 entries with different names and history.

| Area | Evidence | Decision |
| --- | --- | --- |
| Tables and columns | All 56 expected tables were present. Definitions of constraints, indexes, 16 triggers and SELECT, INSERT, UPDATE, DELETE grants for anon, authenticated and service_role matched the clean fixture on those tables. | Keep existing rows, keys and relationships. Review future mismatches by object before replaying any SQL. |
| Retired features | Six additional tables remain. These are board_shares, reports, report_sources, nutrition_friends, nutrition_challenges and nutrition_challenge_members. | Retain all six. Do not replay retired Gmail, sharing or agent migrations. The schema contains historical DROP statements. |
| Access | RLS was enabled on all 62 public tables. The 11 Business tables had the expected owner checks and private token access. Anonymous execution is granted for merge_ui_preferences and set_nutrition_target. Both check for an authenticated identity and use invoker privileges. | Keep the sign-in checks. If hardening grants, explicitly scope anon separately from PUBLIC and verify the authenticated RPCs on a restored copy. |
| Functions | All 23 expected names existed. Nineteen bodies matched after line-ending normalization and trimming. Three differed in spacing or comments. The deployed room_relay contains additional preset and schedule logic. | Preserve the live function definition, its privileges and dependencies before evaluating a replacement. Text comparisons alone do not establish equivalent behavior. |
| Room history | Additional room_controllers columns are schedule_enabled, schedule_slot and pending_preset. Additional room_commands columns are preset and source. The extra helpers are room_preset_steps and room_schedule_slot. No controllers required legacy schedule retirement and no legacy schedule commands were queued or sending during the check. | Preserve both histories. Do not replay the entire schema or the schedule cleanup on live hardware. A replay can cancel queued legacy work. Keep bridge polling disconnected during restore and never reissue uncertain commands. |
| Settings | The hosted accent default is #e11d48. The schema and 20261214-obsidian.sql use #f52229. | Only new accounts are affected. The migration was tested twice and rolled back locally. Leave saved preferences intact. |
| Business workspaces | The hosted Business migration exists. No missing project-owner matches and no linked project rows needing the kind backfill were found. | No repair needed. Keep outbound workflows paused and never automatically re-enable them on restore. |
| File recovery | The metadata inventory showed 57 objects in two buckets. A hosted backup timestamp and a second copy of the actual files have yet to be verified. | Inventory bucket IDs, path, size and content checksums in private recovery storage. Compare the recovered files with that manifest. |

## Recovery gate

1. Record the project, region, server version, recovery timestamp, retention and verified Storage copy in private operational records. Keep the database dump, file contents and credentials outside Git. Recheck the live version before release.
2. Restore into a separate environment without public routes, scheduled jobs, email/SMS providers, OAuth callbacks or paired device bridges. Verify user IDs, counts, key relationships and storage paths against the same recovery point. Check the contents of recovered files.
3. Export the affected definitions and grants, then apply only the reviewed change inside a transaction. Run owner and service-role checks, compare rows before and after, roll back, and repeat on that isolated copy. Verify that no waiting deliveries or claimed commands can be replayed.
4. Before a production change, capture a current recovery point and account for writes since rehearsal. Stop on a mismatch. Roll back uncommitted work in the same session. After commit, use the reviewed inverse migration for metadata-only changes. For data discrepancies, recover to a separate copy and reconcile newer writes before cutover.
5. Leave outbound delivery and hardware triggers disconnected until their queues and operating state are reviewed. A successful synthetic test cannot certify a production recovery point.
