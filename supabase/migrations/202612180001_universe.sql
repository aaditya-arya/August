begin;
create unique index if not exists notes_owner_identity on public.notes(user_id,id);
create table public.universe_jobs(
 user_id uuid not null default auth.uid(), note uuid not null, primary key(user_id,note),
 foreign key(user_id,note) references public.notes(user_id,id) on delete cascade,
 queued timestamptz default now(), due timestamptz default now(), lease uuid,
 attempts int not null default 0, version int not null default 1, state text not null default 'queued' check(state in ('queued','running','failed','done'))
);
create index universe_due on public.universe_jobs(due) where state in ('queued','running');
create table public.universe_facts(
 user_id uuid not null default auth.uid(), note uuid not null, id text not null, subject text not null,
 at timestamptz not null, fact jsonb not null, primary key(user_id,id),
 foreign key(user_id,note) references public.universe_jobs(user_id,note) on delete cascade
);
create index universe_history on public.universe_facts(user_id,subject,at);
create index universe_sources on public.universe_facts(user_id,note);
create index universe_recent on public.universe_facts(user_id,at);
create table public.universe_changes(
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 id uuid default gen_random_uuid(), primary key(user_id,id), created timestamptz default clock_timestamp(),
 action text not null, target text not null, value text not null, note uuid,
 foreign key(user_id,note) references public.notes(user_id,id) on delete cascade
);
create table public.universe_research(
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null, evidence jsonb not null, created timestamptz default now(),primary key(user_id,title)
);
do $$ declare t text; begin
 foreach t in array array['universe_jobs','universe_facts','universe_changes','universe_research'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('create policy owner on public.%I for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()))',t);
 end loop;
end $$;
create function public.queue_universe() returns trigger language plpgsql set search_path='' as $$
begin
 if new.user_id is not null then
 insert into public.universe_jobs(user_id,note) values(new.user_id,new.note_id) on conflict do nothing;
 end if;
 return new;
end $$;
create trigger queue_universe after insert on public.extracted_items for each row execute function public.queue_universe();

create function public.universe_pending_count() returns integer language sql stable set search_path='' as $$
 select count(*)::integer from public.universe_facts f
 where f.user_id=auth.uid() and jsonb_array_length(f.fact->'options')>0
 and not exists(select from public.universe_changes c where c.user_id=f.user_id and c.action='answer' and c.target=f.id)
$$;
revoke execute on function public.universe_pending_count() from public,anon;
grant execute on function public.universe_pending_count() to authenticated;
create index universe_decisions on public.universe_changes(user_id,target,action);
create function public.universe_history_batch() returns int language plpgsql set search_path='' as $$
declare n int;
begin
 insert into public.universe_jobs(note,queued)
 select id,created_at from public.notes n where user_id=auth.uid()
 and exists(select from public.extracted_items i where i.note_id=n.id)
 and not exists(select from public.universe_jobs j where j.note=n.id)
 order by created_at,id limit 10 on conflict do nothing;
 get diagnostics n=row_count;return n;
end $$;

-- Limit the worker's context before data leaves Postgres. Recent, semantic,
-- lexical and explicitly corrected candidates share the same evidence rows.
create index universe_terms on public.universe_facts using gin
(to_tsvector('simple',coalesce(fact->>'name','')||' '||coalesce(fact->>'alias','')||' '||coalesce(fact->>'quote','')));
create function public.universe_context(account uuid, source_id uuid, neighbors uuid[])
returns setof public.universe_facts language sql stable set search_path='' as $$
 with input as (select plainto_tsquery('simple',left(content,2000)) q, lower(content) body from public.notes where user_id=account and id=source_id),
 ranked as (
 select f.id, f.at, case
 when exists(select from public.universe_changes c where c.user_id=account and c.target in (f.subject,f.id)) then 3
 when f.note=any(neighbors) then 2
 when strpos(input.body,lower(f.fact->>'name'))>0 or (length(f.fact->>'alias')>1 and strpos(input.body,lower(f.fact->>'alias'))>0) then 2
 when to_tsvector('simple',coalesce(f.fact->>'name','')||' '||coalesce(f.fact->>'alias','')||' '||coalesce(f.fact->>'quote','')) @@ input.q then 1 else 0 end score
 from public.universe_facts f cross join input where f.user_id=account and f.note<>source_id
 ), candidates as (
 (select id from ranked order by score desc,at desc limit 80) union
 (select id from ranked order by at desc limit 24)
 )
 select f.* from public.universe_facts f join candidates using(id) where f.user_id=account order by f.at,f.id
$$;
revoke execute on function public.universe_context(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.universe_context(uuid,uuid,uuid[]) to authenticated;
create function public.universe_claim(account uuid) returns setof public.universe_jobs language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(account::text,1));
 if exists(select from public.universe_jobs where user_id=account and state='running' and due>now()) then return;end if;
 update public.universe_jobs set state='failed' where user_id=account and attempts>=4 and state='running' and due<=now();
 return query update public.universe_jobs set state='running', lease=gen_random_uuid(),attempts=attempts+1,due=now()+interval '4 minutes'
 where user_id=account and note=(select note from public.universe_jobs where user_id=account and state in ('queued','running') and due<=now() order by queued,note limit 1 for update skip locked)
 returning *;
end $$;

create function public.universe_finish(account uuid, source_id uuid, token uuid, results jsonb) returns boolean language plpgsql set search_path='' as $$
declare src public.notes; f jsonb;
begin
 select * into strict src from public.notes where id=source_id and user_id=account for share;
 update public.universe_jobs set state='done',lease=null where user_id=account and note=source_id and lease=token and state='running';
 if not found then return false;end if;
 if jsonb_array_length(results)=0 then raise exception 'Empty extraction';end if;
 delete from public.universe_facts where user_id=account and note=source_id;
 for f in select jsonb_array_elements(results) loop
 if coalesce(length(trim(f->>'quote')),0)=0 or strpos(src.content,f->>'quote')=0 then raise exception 'Unsupported passage';end if;
 insert into public.universe_facts(user_id,note,id,subject,at,fact) values(account,source_id,f->>'id',f->>'subject',src.created_at,f-'note'-'at'-'original');
 end loop;return true;
end $$;
revoke execute on function public.universe_claim(uuid),public.universe_finish(uuid,uuid,uuid,jsonb),public.universe_history_batch() from public,anon;
grant execute on function public.universe_claim(uuid),public.universe_finish(uuid,uuid,uuid,jsonb),public.universe_history_batch() to authenticated;
-- Supabase's service role is optional in isolated installations.
do $$ begin
 if exists(select from pg_roles where rolname='service_role') then
 grant execute on function public.universe_context(uuid,uuid,uuid[]),public.universe_claim(uuid),public.universe_finish(uuid,uuid,uuid,jsonb) to service_role;
 grant select,update on public.universe_jobs to service_role;
 grant select,insert,delete on public.universe_facts to service_role;
 grant select on public.universe_changes to service_role;
 end if;
end $$;
commit;
