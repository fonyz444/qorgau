-- QORGAU Week 3 AI Schema: ai_usage (rate limiting), scam_checks, ai_call_sessions + RLS
-- All AI features require an authenticated Supabase user.

-- 1. Serverless AI usage ledger for per-user hourly rate limiting
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (feature in ('scam_call', 'check_scam', 'generate_scenario', 'tts')),
  created_at timestamptz not null default now()
);

create index ai_usage_user_feature_idx on public.ai_usage (user_id, feature, created_at desc);

-- 2. AI Threat Scanner history (/check)
create table public.scam_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  locale public.locale not null default 'kk',
  input_text text not null check (char_length(input_text) between 1 and 2500),
  verdict text not null check (verdict in ('safe', 'suspicious', 'scam')),
  risk_score int not null check (risk_score between 0 and 100),
  analysis jsonb not null,
  created_at timestamptz not null default now()
);

create index scam_checks_user_idx on public.scam_checks (user_id, created_at desc);

-- 3. Live AI Scam Call sessions (/ai-call)
create table public.ai_call_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  persona_id text not null,
  locale public.locale not null default 'kk',
  status text not null default 'ongoing' check (status in ('ongoing', 'safe', 'scammed')),
  score int check (score is null or (score between 0 and 30)),
  turns jsonb not null default '[]'::jsonb,
  debrief jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index ai_call_sessions_user_idx on public.ai_call_sessions (user_id, created_at desc);

-- 4. Row Level Security
alter table public.ai_usage enable row level security;
alter table public.scam_checks enable row level security;
alter table public.ai_call_sessions enable row level security;

-- ai_usage has no anon/authenticated policies: strictly server-managed via secret key.

create policy "scam_checks_select_own" on public.scam_checks
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_call_sessions_select_own" on public.ai_call_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);
