-- Rollback for 20261214000050_session_revocation.sql

begin;

drop function if exists public.revoke_user_sessions(uuid);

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

alter table public.profiles
  drop column if exists session_revoked_after;

commit;
