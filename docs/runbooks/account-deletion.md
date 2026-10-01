# Runbook — account deletion request

How to act on a deletion request from `/delete-account`.

This exists because the page makes a commitment to users and to Google Play, and
a commitment with no written procedure behind it gets improvised at 11pm against
production. Nothing here is automated yet — see the linked issue.

**Deletion is irreversible.** Submissions are protected by
`guard_submission_delete()` (`supabase/migrations/20240325000007_submission_immutability.sql`),
which refuses every delete except from `service_role`, and records a
`DELETE_ATTEMPT` row in `submission_audit` first. That trigger is the last thing
standing between a mistake and permanent evidence loss. Do not disable it.

---

## 1. Verify the requester

The request must come from the email address on the account. If it does not,
reply asking the account holder to send it themselves. Do not act on a
third-party request, including from an organisation administrator about one of
their workers — they do not own that person's account.

Record the verified request (sender, timestamp, account email) wherever support
correspondence is kept, before touching anything.

---

## 2. Decide which case this is

This is the step that determines what gets deleted, and it is the one worth
slowing down for.

```sql
-- Is this worker's work linked to an organisation?
select
  s.id,
  s.field_worker_project_id,
  fwp.name as project_name,
  p.organization_id
from public.submissions s
left join public.field_worker_projects fwp on fwp.id = s.field_worker_project_id
left join public.projects p on p.id = fwp.project_id
where s.field_worker_id = '<USER_ID>';
```

**Any row with a non-null `organization_id`** → *affiliated*. Synced submissions
stay, dissociated from the personal profile. This is what `/delete-account`
describes under "What is kept, and why".

**No rows, or every `organization_id` is null** → *independent*. Everything goes,
submissions included.

If it is mixed — some work for an organisation, some independent — treat the
organisation-linked rows as affiliated and the rest as independent. Say so in
the reply, so the person knows what was kept and why.

---

## 3. Affiliated worker — dissociate, do not delete

```sql
-- Personal profile only. Submissions are left in place.
delete from public.profiles      where id = '<USER_ID>';
delete from public.user_roles    where user_id = '<USER_ID>';
delete from public.allocations   where field_worker_id = '<USER_ID>';
```

Then delete the auth user through the Supabase dashboard
(**Authentication → Users → … → Delete user**), or the Admin API.

`submissions.field_worker_id` becomes an orphaned UUID pointing at a user that
no longer exists, which is the intent: the evidence survives, the person is no
longer named against it.

---

## 4. Independent worker — full deletion

Order matters. Storage first, because once the rows are gone there is nothing
left to tell you which objects belonged to this user.

### 4a. List the photo objects

```sql
select name
from storage.objects
where bucket_id = 'photos'
  and name like '<USER_ID>/%';
```

Photos are stored as `photos/<user_id>/<hash>_before.jpg` and `_after.jpg`
(see `uploadPhoto` in `src/lib/sync.ts`).

**Sanity check:** the count should be roughly twice the submission count from
step 2. A wildly different number means the prefix is wrong — stop and work out
why before deleting anything.

### 4b. Delete the objects

```sql
delete from storage.objects
where bucket_id = 'photos'
  and name like '<USER_ID>/%';
```

### 4c. Delete the rows

Run as `service_role`, in one transaction, so a failure part-way leaves nothing
half-deleted:

```sql
begin;

delete from public.report_flags
  where weekly_report_id in (
    select id from public.weekly_reports where field_worker_id = '<USER_ID>'
  );
delete from public.weekly_reports    where field_worker_id = '<USER_ID>';
delete from public.submission_audit
  where submission_id in (
    select id from public.submissions where field_worker_id = '<USER_ID>'
  );
delete from public.submissions       where field_worker_id = '<USER_ID>';
delete from public.budget_entries    where field_worker_project_id in (
    select id from public.field_worker_projects where field_worker_id = '<USER_ID>'
  );
delete from public.field_worker_projects where field_worker_id = '<USER_ID>';
delete from public.allocations       where field_worker_id = '<USER_ID>';
delete from public.client_events     where user_id = '<USER_ID>';
delete from public.user_roles        where user_id = '<USER_ID>';
delete from public.profiles          where id = '<USER_ID>';

commit;
```

> Confirm this list against the current schema before running it. Tables get
> added, and a table missed here is personal data left behind after we told
> someone it was gone. `\d+ public.<table>` or the dashboard's schema view will
> show what references `auth.users`.

`audit_log` is deliberately **not** in the list. It records who did what to the
system, not the user's own content, and erasing an audit trail on request
defeats the reason it exists. If a specific entry is genuinely personal data,
handle it individually.

### 4d. Delete the auth user

Supabase dashboard → **Authentication → Users** → delete. This is what actually
releases the email address for reuse.

---

## 5. Confirm, and reply

```sql
-- Every one of these should return zero.
select count(*) from public.submissions where field_worker_id = '<USER_ID>';
select count(*) from public.profiles    where id = '<USER_ID>';
select count(*) from storage.objects
  where bucket_id = 'photos' and name like '<USER_ID>/%';
```

Then email the requester confirming it is done, and state which case applied —
whether any work records were retained for an organisation, or whether
everything was removed.

**Timing:** `/delete-account` commits to completion within 30 days of a verified
request, and says backups age out within 30 days *of the deletion being carried
out*. Both numbers are on the page; keep this runbook and that page in step if
either changes.

---

## Known gaps

- **Manual.** Every step above is run by hand. Fine at current volume, not fine
  at a hundred users. Tracked for automation.
- **No dry-run.** There is no "show me what this would delete" mode, so step 2
  and the 4a sanity check are the only things standing between a typo in a UUID
  and deleting the wrong person's evidence. Copy the UUID, never type it.
- **Backups.** Deleting rows does not purge Supabase's point-in-time backups.
  They age out on their own retention schedule, which is what the page describes.
