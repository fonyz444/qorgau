-- Reversible additive migration for immediate session revocation on role change / block.
-- See supabase/migrations_down/20261214000050_session_revocation.down.sql

alter table public.profiles
  add column if not exists session_revoked_after timestamptz;

-- Extend anti-escalation trigger to also protect session_revoked_after from client edits.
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
       or new.session_revoked_after is distinct from old.session_revoked_after
       or new.id is distinct from old.id
    then
      raise exception 'Forbidden: cannot modify protected profile fields'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Server-only RPC to revoke all active Supabase sessions & refresh tokens for a user.
-- Strictly restricted to service_role (NEVER callable via PostgREST by anon/authenticated).
create or replace function public.revoke_user_sessions(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set session_revoked_after = now()
  where id = target_user_id;

  delete from auth.refresh_tokens
  where user_id = target_user_id::text;

  delete from auth.sessions
  where user_id = target_user_id;
end $$;

revoke all on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
