begin;

-- Durable user reminder schedules (independent of Google Calendar)
create table if not exists public.reminder_schedules (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  activity_id text not null,
  activity_name text not null,
  status text not null default 'active' check (status in ('unconfigured', 'active', 'paused', 'paused_today', 'stopped')),
  times_per_day int,
  frequency_label text,
  slots text[] not null default '{}',
  timezone text not null default 'UTC',
  channel text not null default 'in_app_only' check (channel in ('web_push', 'in_app_only')),
  lock_screen_detail text not null default 'minimal' check (lock_screen_detail in ('minimal', 'detailed')),
  quiet_hours jsonb,
  paused_on_day text,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_reminder_schedules_active on public.reminder_schedules (status, updated_at) where status = 'active';
create index if not exists idx_reminder_schedules_activity on public.reminder_schedules (user_id, activity_id);

-- Account-scoped Web Push subscriptions (one per browser/device)
create table if not exists public.push_subscriptions (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  device_label text not null default 'Browser',
  platform text not null default 'web',
  revoked_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, endpoint)
);
create index if not exists idx_push_subscriptions_active on public.push_subscriptions (user_id) where revoked_at is null;

-- Idempotent scheduled occurrences with lease-based worker claims
create table if not exists public.reminder_occurrences (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  occurrence_key text not null,
  schedule_id text not null,
  activity_id text not null,
  date_key text not null,
  slot text not null,
  scheduled_at timestamptz not null,
  effective_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'due', 'snoozed', 'completed', 'skipped', 'expired', 'superseded', 'cancelled')),
  delivery_status text not null default 'none' check (delivery_status in ('none', 'queued', 'accepted_by_push_service', 'displayed', 'opened', 'acted', 'failed', 'in_app_only')),
  claim_token uuid,
  claimed_until timestamptz,
  retry_count int not null default 0,
  next_retry_at timestamptz,
  snooze_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, occurrence_key)
);
create index if not exists idx_reminder_occurrences_due on public.reminder_occurrences (effective_at) where status in ('scheduled', 'due', 'snoozed');

-- Per-device delivery ledger for honest receipt tracking & idempotency
create table if not exists public.reminder_deliveries (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  occurrence_key text not null,
  subscription_id text not null,
  status text not null default 'queued' check (status in ('queued', 'accepted_by_push_service', 'displayed', 'opened', 'acted', 'failed')),
  provider_status int,
  attempts int not null default 0,
  last_attempt_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, occurrence_key, subscription_id)
);

-- Enforce strict per-account RLS on every table
do $$ declare t text; begin
  foreach t in array array['reminder_schedules', 'push_subscriptions', 'reminder_occurrences', 'reminder_deliveries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists owner on public.%I', t);
    execute format('create policy owner on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Atomic lease claim so competing workers never duplicate sends
create or replace function public.claim_due_reminder_occurrences(batch_limit int default 50)
returns setof public.reminder_occurrences
language plpgsql
set search_path = ''
as $$
begin
  return query
  with due_rows as (
    select user_id, occurrence_key
    from public.reminder_occurrences
    where status in ('scheduled', 'due', 'snoozed')
      and effective_at <= now()
      and (claimed_until is null or claimed_until <= now())
      and (next_retry_at is null or next_retry_at <= now())
      and retry_count < 4
    order by effective_at asc
    limit greatest(1, least(batch_limit, 200))
    for update skip locked
  )
  update public.reminder_occurrences o
  set claim_token = gen_random_uuid(),
      claimed_until = now() + interval '2 minutes',
      updated_at = now()
  from due_rows d
  where o.user_id = d.user_id
    and o.occurrence_key = d.occurrence_key
  returning o.*;
end $$;

revoke execute on function public.claim_due_reminder_occurrences(int) from public, anon, authenticated;

do $$ begin
  if exists (select from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_due_reminder_occurrences(int) to service_role;
    grant select, insert, update, delete on public.reminder_schedules, public.push_subscriptions, public.reminder_occurrences, public.reminder_deliveries to service_role;
  end if;
end $$;

commit;
