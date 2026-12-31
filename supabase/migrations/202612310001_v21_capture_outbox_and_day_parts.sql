-- August V2.1 additive migration:
-- 1. Optional client_id uniqueness per account on notes for idempotent outbox retries
-- 2. Broad day-part timing columns on reminder_schedules (kept strictly separate from exact clock slots)
begin;

alter table public.notes
  add column if not exists client_id text;

create unique index if not exists idx_notes_user_client_id
  on public.notes (user_id, client_id)
  where client_id is not null;

alter table public.reminder_schedules
  add column if not exists day_parts text[] not null default '{}',
  add column if not exists day_part_date text,
  add column if not exists skipped_day_parts jsonb not null default '{}'::jsonb;

commit;
