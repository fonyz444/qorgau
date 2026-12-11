-- QORGAU Week 1 Core Schema: profiles, simulations, scenarios, attempts, user_progress + RLS

create type public.locale as enum ('kk', 'ru', 'en');

-- 1. User profiles (auto-created via trigger on auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  locale public.locale not null default 'kk',
  progress_reset_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Simulation catalog
create table public.simulations (
  id text primary key,
  icon text not null,
  enabled boolean not null default true,
  sort_order int not null default 0
);

-- 3. Scenarios (localized JSONB payload keyed by locale: { en, ru, kk })
create table public.scenarios (
  id text primary key,
  simulation_id text not null references public.simulations (id) on delete cascade,
  source text not null default 'curated' check (source in ('curated', 'ai_generated')),
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  content jsonb not null check (content ? 'en'),
  sort_order int not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index scenarios_sim_status_idx on public.scenarios (simulation_id, status, sort_order);

-- 4. Attempt history (written strictly by server API after server-side grading)
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  simulation_id text not null references public.simulations (id) on delete cascade,
  score int not null check (score >= 0),
  max_score int not null check (max_score > 0 and score <= max_score),
  results jsonb not null,
  locale public.locale not null default 'en',
  source text not null default 'live' check (source in ('live', 'guest_import')),
  completed_at timestamptz not null default now()
);

create index attempts_user_sim_idx on public.attempts (user_id, simulation_id, completed_at desc);

-- 5. Auto-provision profile on user signup
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  initial_name text;
begin
  initial_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'User'
  );

  insert into public.profiles (id, display_name)
  values (new.id, left(initial_name, 40))
  on conflict (id) do nothing;

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6. Latest progress per simulation after optional progress_reset_at
create view public.user_progress with (security_invoker = true) as
select distinct on (a.user_id, a.simulation_id)
  a.user_id,
  a.simulation_id,
  a.score,
  a.max_score,
  a.completed_at
from public.attempts a
join public.profiles p on p.id = a.user_id
where p.progress_reset_at is null or a.completed_at > p.progress_reset_at
order by a.user_id, a.simulation_id, a.completed_at desc;

-- 7. Row Level Security
alter table public.profiles enable row level security;
alter table public.simulations enable row level security;
alter table public.scenarios enable row level security;
alter table public.attempts enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "simulations_public_read" on public.simulations
  for select to anon, authenticated
  using (true);

create policy "scenarios_read_published" on public.scenarios
  for select to anon, authenticated
  using (status = 'published');

create policy "attempts_select_own" on public.attempts
  for select to authenticated
  using ((select auth.uid()) = user_id);
-- Intentionally no INSERT / UPDATE / DELETE policies on attempts:
-- clients cannot forge scores directly via PostgREST.
