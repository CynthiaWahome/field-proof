# Archived migrations

Files here are **not run** by the Supabase CLI — it only reads `*.sql` directly
inside `supabase/migrations/`. They are kept for history, not for execution.

## `00000000000000_master_schema.sql` — archived 2026-09-24

A legacy artifact from before the `refactor(core): consolidate migrations` commit.
Archived because it is **not runnable and never was**:

1. **It is duplicated against itself.** Lines 2–529 are a dump of the finished
   schema (`000_temp_dump.sql`). Lines 530–1128 are the individual migrations that
   *produced* that dump, replayed in sequence. It builds the database, then tries to
   build it again. Every table appears exactly twice. `db reset` died at line 719:

       ERROR: relation "companies" already exists (SQLSTATE 42P07)

2. **It is the previous schema generation.** It creates table names the app no
   longer uses — `companies` (now `organizations`) and `fraud_flags` (now
   `report_flags`) — and is missing `budget_entries`, `regions` and
   `submission_audit` entirely.

The canonical schema is the `20240325000001`–`20240325000007` series in
`supabase/migrations/`, which is what `src/` actually queries.

**If the remote project has this recorded as applied**, `supabase db push` will
report a migration-history mismatch. Fix with:

    npx supabase@latest migration repair --status reverted 00000000000000
