-- Rollback script for 20261214000000_admin_core.sql
-- Safely reverses all Step 2 objects without deleting pre-existing user/attempt/scenario data.

begin;

-- 1. Drop additive RLS policies on existing tables
drop policy if exists "scenarios_select_staff" on public.scenarios;
drop policy if exists "ai_usage_select_admin" on public.ai_usage;
drop policy if exists "ai_call_sessions_select_admin" on public.ai_call_sessions;
drop policy if exists "scam_checks_select_admin" on public.scam_checks;
drop policy if exists "attempts_select_admin" on public.attempts;
drop policy if exists "profiles_select_admin" on public.profiles;

-- 2. Drop attempts triggers, helper functions, attempt_answers table, and added columns
drop trigger if exists attempts_sync_answers on public.attempts;
drop trigger if exists attempts_assign_attempt_number on public.attempts;
drop function if exists public.sync_attempt_answers_trigger();
drop function if exists public.extract_attempt_answers(uuid, uuid, text, public.locale, int, int, timestamptz, jsonb);
drop function if exists public.classify_red_flag_sign(text, text);
drop function if exists public.assign_attempt_number();
drop table if exists public.attempt_answers;
drop index if exists public.attempts_live_user_sim_num_idx;
drop index if exists public.attempts_source_completed_idx;
alter table public.attempts
  drop column if exists duration_ms,
  drop column if exists attempt_number;

-- 3. Drop admin_rate_limits
drop table if exists public.admin_rate_limits;

-- 4. Drop admin_audit_log triggers & table
drop trigger if exists admin_audit_log_no_truncate on public.admin_audit_log;
drop trigger if exists admin_audit_log_no_delete on public.admin_audit_log;
drop trigger if exists admin_audit_log_no_update on public.admin_audit_log;
drop function if exists public.prevent_audit_log_mutation();
drop table if exists public.admin_audit_log;

-- 5. Restore original profiles_update_own policy and drop moderation fields/trigger
drop trigger if exists profiles_protect_admin_fields on public.profiles;
drop function if exists public.protect_profile_admin_fields();
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop index if exists public.profiles_blocked_at_idx;
alter table public.profiles
  drop column if exists blocked_by,
  drop column if exists blocked_reason,
  drop column if exists blocked_at;

-- 6. Drop role helpers, admin_roles table, and admin_role enum
drop policy if exists "admin_roles_select_admin" on public.admin_roles;
drop policy if exists "admin_roles_select_own" on public.admin_roles;
drop function if exists public.is_content_editor();
drop function if exists public.is_admin();
drop function if exists public.admin_role_of(uuid);
drop table if exists public.admin_roles;
drop type if exists public.admin_role;

commit;
