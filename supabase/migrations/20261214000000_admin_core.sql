-- QORGAU Admin Core Schema (Step 2 — Reversible; see supabase/migrations_down/20261214000000_admin_core.down.sql)
-- Adds:
--   1. public.admin_role enum & public.admin_roles (strict RBAC, never in user_metadata)
--   2. public.admin_role_of(uuid) (service_role ONLY), public.is_admin(), public.is_content_editor()
--   3. profiles moderation fields (blocked_at, blocked_reason, blocked_by) + anti-escalation trigger
--   4. public.admin_audit_log (append-only: REVOKE UPDATE/DELETE/TRUNCATE + BEFORE triggers)
--   5. public.admin_rate_limits (strict per-admin bucket rate limiting)
--   6. attempts.attempt_number, attempts.duration_ms (1s..2h), public.attempt_answers + trigger & backfill
--   7. Additive RLS policies for admin/staff without breaking existing user isolation

-- ============================================================================
-- 1. Admin roles table (NEVER stored in auth.users.raw_user_meta_data)
-- ============================================================================
create type public.admin_role as enum ('super_admin', 'admin', 'moderator');

create table public.admin_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.admin_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index admin_roles_role_idx on public.admin_roles (role);

create trigger admin_roles_set_updated_at
  before update on public.admin_roles
  for each row execute function public.set_updated_at();

alter table public.admin_roles enable row level security;

-- Lock down direct mutations from any client role; mutations happen strictly via service_role API.
revoke insert, update, delete, truncate on public.admin_roles from public, anon, authenticated;
grant select on public.admin_roles to authenticated;
grant select, insert, update, delete on public.admin_roles to service_role;

create policy "admin_roles_select_own" on public.admin_roles
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 2. Profiles blocking fields & anti-privilege-escalation guard
-- ============================================================================
alter table public.profiles
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_reason text check (blocked_reason is null or char_length(blocked_reason) <= 300),
  add column if not exists blocked_by uuid references auth.users (id) on delete set null;

create index if not exists profiles_blocked_at_idx on public.profiles (blocked_at) where blocked_at is not null;

-- Prevent authenticated users from altering moderation columns via PostgREST PATCH /profiles.
create or replace function public.protect_profile_admin_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('postgres', 'supabase_admin', 'service_role')
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
  then
    if new.blocked_at is distinct from old.blocked_at
       or new.blocked_reason is distinct from old.blocked_reason
       or new.blocked_by is distinct from old.blocked_by
       or new.id is distinct from old.id
    then
      raise exception 'Forbidden: cannot modify protected profile fields'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_protect_admin_fields
  before update on public.profiles
  for each row execute function public.protect_profile_admin_fields();

-- Harden existing own-profile update policy so blocked users cannot edit their profile.
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id and blocked_at is null)
  with check ((select auth.uid()) = id and blocked_at is null);

-- ============================================================================
-- 3. SECURITY DEFINER role helpers (strict EXECUTE grants)
-- ============================================================================

-- Server-only lookup by arbitrary user_id. NEVER callable via PostgREST by anon/authenticated.
create or replace function public.admin_role_of(target_user_id uuid)
returns public.admin_role
language sql
stable
security definer
set search_path = ''
as $$
  select ar.role
  from public.admin_roles ar
  left join public.profiles p on p.id = ar.user_id
  where ar.user_id = target_user_id
    and p.blocked_at is null
  limit 1;
$$;

revoke all on function public.admin_role_of(uuid) from public, anon, authenticated;
grant execute on function public.admin_role_of(uuid) to service_role;

-- Zero-argument RLS helper: checks ONLY the caller's own auth.uid() (super_admin or admin, unblocked).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_roles ar
    left join public.profiles p on p.id = ar.user_id
    where ar.user_id = (select auth.uid())
      and ar.role in ('super_admin', 'admin')
      and p.blocked_at is null
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Zero-argument RLS helper for content visibility (super_admin, admin, or moderator, unblocked).
create or replace function public.is_content_editor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_roles ar
    left join public.profiles p on p.id = ar.user_id
    where ar.user_id = (select auth.uid())
      and ar.role in ('super_admin', 'admin', 'moderator')
      and p.blocked_at is null
  );
$$;

revoke all on function public.is_content_editor() from public, anon;
grant execute on function public.is_content_editor() to authenticated, service_role;

-- Allow admins (not moderators) to read admin_roles for role inspection if querying via RLS.
create policy "admin_roles_select_admin" on public.admin_roles
  for select to authenticated
  using (public.is_admin());

-- ============================================================================
-- 4. Append-only admin_audit_log (tamper-resistant: REVOKE + UPDATE/DELETE/TRUNCATE triggers)
-- ============================================================================
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  actor_role public.admin_role not null,
  action text not null check (char_length(action) between 1 and 80),
  target_type text not null check (char_length(target_type) between 1 and 60),
  target_id text check (target_id is null or char_length(target_id) <= 128),
  diff jsonb not null default '{}'::jsonb,
  ip text check (ip is null or char_length(ip) <= 64),
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  request_id text check (request_id is null or char_length(request_id) <= 128),
  created_at timestamptz not null default now()
);

create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index admin_audit_log_actor_idx on public.admin_audit_log (actor_id, created_at desc);
create index admin_audit_log_action_idx on public.admin_audit_log (action, created_at desc);
create index admin_audit_log_target_idx on public.admin_audit_log (target_type, target_id);

alter table public.admin_audit_log enable row level security;

-- Strictly append-only privileges across ALL roles including service_role.
revoke update, delete, truncate on public.admin_audit_log from public, anon, authenticated, service_role;
revoke insert on public.admin_audit_log from public, anon, authenticated;
grant select on public.admin_audit_log to authenticated;
grant select, insert on public.admin_audit_log to service_role;
grant usage, select on sequence public.admin_audit_log_id_seq to service_role;

create policy "admin_audit_log_select_admin" on public.admin_audit_log
  for select to authenticated
  using (public.is_admin());

create policy "admin_audit_log_insert_service" on public.admin_audit_log
  for insert to service_role
  with check (true);

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'admin_audit_log is append-only (% is forbidden)', tg_op
    using errcode = '42501';
end $$;

create trigger admin_audit_log_no_update
  before update on public.admin_audit_log
  for each row execute function public.prevent_audit_log_mutation();

create trigger admin_audit_log_no_delete
  before delete on public.admin_audit_log
  for each row execute function public.prevent_audit_log_mutation();

create trigger admin_audit_log_no_truncate
  before truncate on public.admin_audit_log
  for each statement execute function public.prevent_audit_log_mutation();

-- ============================================================================
-- 5. Dedicated admin_rate_limits table (keeps ai_usage telemetry unpolluted)
-- ============================================================================
create table public.admin_rate_limits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null check (bucket in ('admin_read', 'admin_write', 'admin_danger', 'admin_stats', 'admin_export')),
  created_at timestamptz not null default now()
);

create index admin_rate_limits_lookup_idx on public.admin_rate_limits (user_id, bucket, created_at desc);

alter table public.admin_rate_limits enable row level security;
revoke all on public.admin_rate_limits from public, anon, authenticated;
grant select, insert, delete on public.admin_rate_limits to service_role;
grant usage, select on sequence public.admin_rate_limits_id_seq to service_role;

-- ============================================================================
-- 6. Extend attempts (attempt_number, duration_ms) + normalized attempt_answers
-- ============================================================================
alter table public.attempts
  add column if not exists attempt_number int check (attempt_number is null or attempt_number >= 1),
  add column if not exists duration_ms int check (duration_ms is null or (duration_ms between 1000 and 7200000));

-- Backfill attempt_number strictly for live attempts so legacy guest_import rows do not skew counts.
with ranked as (
  select
    id,
    row_number() over (
      partition by user_id, simulation_id
      order by completed_at asc, id asc
    ) as seq
  from public.attempts
  where source = 'live'
)
update public.attempts a
set attempt_number = r.seq
from ranked r
where a.id = r.id
  and a.attempt_number is null;

create index if not exists attempts_source_completed_idx
  on public.attempts (source, completed_at desc);

create index if not exists attempts_live_user_sim_num_idx
  on public.attempts (user_id, simulation_id, attempt_number)
  where source = 'live';

create or replace function public.assign_attempt_number()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.source = 'live' and new.attempt_number is null then
    select coalesce(max(a.attempt_number), 0) + 1
    into new.attempt_number
    from public.attempts a
    where a.user_id = new.user_id
      and a.simulation_id = new.simulation_id
      and a.source = 'live';
  end if;
  return new;
end $$;

create trigger attempts_assign_attempt_number
  before insert on public.attempts
  for each row execute function public.assign_attempt_number();

-- Canonical red-flag category mapper for missed signs on fake-website scenarios.
create or replace function public.classify_red_flag_sign(elem_id text, elem_label text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when lower(coalesce(elem_id, '')) like '%url%'
      or lower(coalesce(elem_id, '')) like '%domain%'
      or lower(coalesce(elem_label, '')) like '%address%'
      or lower(coalesce(elem_label, '')) like '%domain%' then 'domain'
    when lower(coalesce(elem_id, '')) like '%https%'
      or lower(coalesce(elem_id, '')) like '%ssl%'
      or lower(coalesce(elem_label, '')) like '%https%'
      or lower(coalesce(elem_label, '')) like '%security%' then 'https'
    when lower(coalesce(elem_id, '')) like '%urgent%'
      or lower(coalesce(elem_id, '')) like '%countdown%'
      or lower(coalesce(elem_id, '')) like '%timer%'
      or lower(coalesce(elem_label, '')) like '%urgent%'
      or lower(coalesce(elem_label, '')) like '%countdown%' then 'urgency'
    when lower(coalesce(elem_id, '')) like '%card%'
      or lower(coalesce(elem_id, '')) like '%cvv%'
      or lower(coalesce(elem_label, '')) like '%cvv%'
      or lower(coalesce(elem_label, '')) like '%card%'
      or lower(coalesce(elem_label, '')) like '%payment%' then 'cvv'
    when lower(coalesce(elem_id, '')) like '%spell%'
      or lower(coalesce(elem_id, '')) like '%typo%'
      or lower(coalesce(elem_id, '')) = 'button-claim'
      or lower(coalesce(elem_label, '')) like '%typo%'
      or lower(coalesce(elem_label, '')) like '%spell%' then 'typos'
    when lower(coalesce(elem_id, '')) like '%prize%'
      or lower(coalesce(elem_label, '')) like '%prize%' then 'prize'
    else 'other'
  end;
$$;

revoke all on function public.classify_red_flag_sign(text, text) from public, anon, authenticated;
grant execute on function public.classify_red_flag_sign(text, text) to service_role;

-- Normalized per-scenario answers table (synced from live attempts.results).
create table public.attempt_answers (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  simulation_id text not null references public.simulations (id) on delete cascade,
  scenario_id text not null,
  locale public.locale not null default 'kk',
  attempt_number int not null check (attempt_number >= 1),
  points int not null check (points >= 0 and points <= 10),
  is_correct boolean not null,
  selected_option_index int,
  flagged_ids text[] not null default '{}',
  missed_signs text[] not null default '{}',
  reply_path int[] not null default '{}',
  duration_ms int check (duration_ms is null or (duration_ms between 1000 and 7200000)),
  completed_at timestamptz not null default now()
);

create index attempt_answers_attempt_idx on public.attempt_answers (attempt_id);
create index attempt_answers_scenario_idx on public.attempt_answers (scenario_id, is_correct, completed_at desc);
create index attempt_answers_sim_locale_idx on public.attempt_answers (simulation_id, locale, completed_at desc);
create index attempt_answers_missed_signs_gin on public.attempt_answers using gin (missed_signs);

alter table public.attempt_answers enable row level security;
revoke insert, update, delete, truncate on public.attempt_answers from public, anon, authenticated;
grant select on public.attempt_answers to authenticated;
grant select, insert, delete on public.attempt_answers to service_role;
grant usage, select on sequence public.attempt_answers_id_seq to service_role;

create policy "attempt_answers_select_own" on public.attempt_answers
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "attempt_answers_select_admin" on public.attempt_answers
  for select to authenticated
  using (public.is_admin());

-- Extract per-scenario answer rows whenever a live attempt is inserted.
create or replace function public.extract_attempt_answers(
  p_attempt_id uuid,
  p_user_id uuid,
  p_simulation_id text,
  p_locale public.locale,
  p_attempt_number int,
  p_duration_ms int,
  p_completed_at timestamptz,
  p_results jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item jsonb;
  v_scenario_id text;
  v_points int;
  v_answer jsonb;
  v_opt_idx int;
  v_flagged text[];
  v_reply_path int[];
  v_missed text[];
  v_scenario_en jsonb;
begin
  if p_results is null or jsonb_typeof(p_results) <> 'array' or p_attempt_number is null then
    return;
  end if;

  for item in select value from jsonb_array_elements(p_results)
  loop
    v_scenario_id := item ->> 'scenarioId';
    if v_scenario_id is null or char_length(v_scenario_id) = 0 then
      continue;
    end if;

    v_points := greatest(0, least(10, coalesce((item ->> 'points')::int, 0)));
    v_answer := coalesce(item -> 'answer', '{}'::jsonb);

    v_opt_idx := case
      when jsonb_typeof(v_answer -> 'optionIndex') = 'number' then (v_answer ->> 'optionIndex')::int
      else null
    end;

    if jsonb_typeof(v_answer -> 'flaggedIds') = 'array' then
      select coalesce(array_agg(x), '{}')
      into v_flagged
      from jsonb_array_elements_text(v_answer -> 'flaggedIds') as t(x);
    else
      v_flagged := '{}';
    end if;

    if jsonb_typeof(v_answer -> 'replyPath') = 'array' then
      select coalesce(array_agg(x::int), '{}')
      into v_reply_path
      from jsonb_array_elements_text(v_answer -> 'replyPath') as t(x)
      where x ~ '^[0-9]+$';
    else
      v_reply_path := '{}';
    end if;

    v_missed := '{}';
    if p_simulation_id = 'fake-website' then
      select s.content -> 'en'
      into v_scenario_en
      from public.scenarios s
      where s.id = v_scenario_id
      limit 1;

      if v_scenario_en is not null and jsonb_typeof(v_scenario_en -> 'elements') = 'array' then
        select coalesce(array_agg(distinct public.classify_red_flag_sign(el ->> 'id', el ->> 'label')), '{}')
        into v_missed
        from jsonb_array_elements(v_scenario_en -> 'elements') as el
        where coalesce((el ->> 'isSuspicious')::boolean, false) = true
          and not ((el ->> 'id') = any(v_flagged));
      end if;
    end if;

    insert into public.attempt_answers (
      attempt_id,
      user_id,
      simulation_id,
      scenario_id,
      locale,
      attempt_number,
      points,
      is_correct,
      selected_option_index,
      flagged_ids,
      missed_signs,
      reply_path,
      duration_ms,
      completed_at
    ) values (
      p_attempt_id,
      p_user_id,
      p_simulation_id,
      v_scenario_id,
      p_locale,
      p_attempt_number,
      v_points,
      v_points >= 10,
      v_opt_idx,
      v_flagged,
      v_missed,
      v_reply_path,
      p_duration_ms,
      p_completed_at
    );
  end loop;
end $$;

revoke all on function public.extract_attempt_answers(uuid, uuid, text, public.locale, int, int, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.extract_attempt_answers(uuid, uuid, text, public.locale, int, int, timestamptz, jsonb)
  to service_role;

create or replace function public.sync_attempt_answers_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.source = 'live' then
    perform public.extract_attempt_answers(
      new.id,
      new.user_id,
      new.simulation_id,
      new.locale,
      new.attempt_number,
      new.duration_ms,
      new.completed_at,
      new.results
    );
  end if;
  return new;
end $$;

create trigger attempts_sync_answers
  after insert on public.attempts
  for each row execute function public.sync_attempt_answers_trigger();

-- Backfill attempt_answers for all existing live attempts safely (idempotent).
do $$
declare
  rec record;
begin
  for rec in
    select a.id, a.user_id, a.simulation_id, a.locale, a.attempt_number, a.duration_ms, a.completed_at, a.results
    from public.attempts a
    where a.source = 'live'
      and a.attempt_number is not null
      and not exists (
        select 1 from public.attempt_answers aa where aa.attempt_id = a.id
      )
  loop
    perform public.extract_attempt_answers(
      rec.id,
      rec.user_id,
      rec.simulation_id,
      rec.locale,
      rec.attempt_number,
      rec.duration_ms,
      rec.completed_at,
      rec.results
    );
  end loop;
end $$;

-- ============================================================================
-- 7. Additive RLS policies for existing tables (existing user policies intact)
-- ============================================================================
create policy "profiles_select_admin" on public.profiles
  for select to authenticated
  using (public.is_admin());

create policy "attempts_select_admin" on public.attempts
  for select to authenticated
  using (public.is_admin());

create policy "scam_checks_select_admin" on public.scam_checks
  for select to authenticated
  using (public.is_admin());

create policy "ai_call_sessions_select_admin" on public.ai_call_sessions
  for select to authenticated
  using (public.is_admin());

create policy "ai_usage_select_admin" on public.ai_usage
  for select to authenticated
  using (public.is_admin());

create policy "scenarios_select_staff" on public.scenarios
  for select to authenticated
  using (public.is_content_editor());
