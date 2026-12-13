-- QORGAU Admin Analytics SQL Views & SECURITY DEFINER RPCs (Step 5 — Reversible)
-- Rollback: supabase/migrations_down/20261214000100_admin_analytics.down.sql
--
-- Security & Privacy guarantees:
--   1. ALL analytics views & RPCs have REVOKE ALL FROM public, anon, authenticated; GRANT TO service_role ONLY.
--   2. STRICTLY live data (attempts.source = 'live'). Zero email, display_name, or raw user text returned.
--   3. k-anonymity threshold (k >= 5) enforced inside SQL: any group with < 5 unique users returns
--      suppressed = true and n = null (never leaks exact counts < 5).

-- ============================================================================
-- Internal analytics views (service_role ONLY — not exposed to anon/authenticated)
-- ============================================================================
create or replace view public.v_admin_live_attempts as
select
  a.id,
  a.user_id,
  a.simulation_id,
  a.score,
  a.max_score,
  a.locale,
  a.attempt_number,
  a.duration_ms,
  a.completed_at
from public.attempts a
where a.source = 'live';

revoke all on public.v_admin_live_attempts from public, anon, authenticated;
grant select on public.v_admin_live_attempts to service_role;

create or replace view public.v_admin_user_activity as
select user_id, completed_at as activity_at from public.attempts where source = 'live'
union all
select user_id, created_at as activity_at from public.ai_call_sessions
union all
select user_id, created_at as activity_at from public.scam_checks;

revoke all on public.v_admin_user_activity from public, anon, authenticated;
grant select on public.v_admin_user_activity to service_role;

-- ============================================================================
-- 1. Funnel: registered -> first simulation -> 3+ attempts -> all simulations
-- ============================================================================
create or replace function public.admin_stats_funnel(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_locale text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min_k constant int := 5;
  v_active_sims int;
  v_registered int;
  v_first_sim int;
  v_three_plus int;
  v_all_sims int;
  v_locale text := nullif(nullif(trim(coalesce(p_locale, '')), ''), 'all');
begin
  select count(*) into v_active_sims from public.simulations where enabled = true;
  if v_active_sims < 1 then
    v_active_sims := 3;
  end if;

  with cohort as (
    select p.id as user_id
    from public.profiles p
    where (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
      and (v_locale is null or p.locale::text = v_locale)
  ),
  live_agg as (
    select
      a.user_id,
      count(*) as live_attempts,
      count(distinct a.simulation_id) as distinct_sims
    from public.attempts a
    join cohort c on c.user_id = a.user_id
    where a.source = 'live'
      and (p_from is null or a.completed_at >= p_from)
      and (p_to is null or a.completed_at <= p_to)
    group by a.user_id
  )
  select
    (select count(*) from cohort),
    coalesce((select count(*) from live_agg where live_attempts >= 1), 0),
    coalesce((select count(*) from live_agg where live_attempts >= 3), 0),
    coalesce((select count(*) from live_agg where distinct_sims >= v_active_sims), 0)
  into v_registered, v_first_sim, v_three_plus, v_all_sims;

  return jsonb_build_object(
    'sampleSize', case when v_registered >= v_min_k then v_registered else null end,
    'suppressed', v_registered < v_min_k,
    'minK', v_min_k,
    'activeSimulationsCount', v_active_sims,
    'stages', jsonb_build_array(
      jsonb_build_object(
        'stage', 'registered',
        'n', case when v_registered >= v_min_k then v_registered else null end,
        'rate', case when v_registered >= v_min_k then 100.0 else null end,
        'suppressed', v_registered < v_min_k
      ),
      jsonb_build_object(
        'stage', 'first_simulation',
        'n', case when v_first_sim >= v_min_k and v_registered >= v_min_k then v_first_sim else null end,
        'rate', case when v_first_sim >= v_min_k and v_registered >= v_min_k then round((v_first_sim::numeric * 100.0) / v_registered, 1) else null end,
        'suppressed', (v_first_sim < v_min_k or v_registered < v_min_k)
      ),
      jsonb_build_object(
        'stage', 'completed_3_plus',
        'n', case when v_three_plus >= v_min_k and v_registered >= v_min_k then v_three_plus else null end,
        'rate', case when v_three_plus >= v_min_k and v_registered >= v_min_k then round((v_three_plus::numeric * 100.0) / v_registered, 1) else null end,
        'suppressed', (v_three_plus < v_min_k or v_registered < v_min_k)
      ),
      jsonb_build_object(
        'stage', 'completed_all',
        'n', case when v_all_sims >= v_min_k and v_registered >= v_min_k then v_all_sims else null end,
        'rate', case when v_all_sims >= v_min_k and v_registered >= v_min_k then round((v_all_sims::numeric * 100.0) / v_registered, 1) else null end,
        'suppressed', (v_all_sims < v_min_k or v_registered < v_min_k)
      )
    )
  );
end $$;

revoke all on function public.admin_stats_funnel(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_stats_funnel(timestamptz, timestamptz, text) to service_role;

-- ============================================================================
-- 2. Average scores by type: phishing, fake-website, scam-call, ai-call (0-30)
-- ============================================================================
create or replace function public.admin_stats_scores(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_locale text default null,
  p_simulation_id text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min_k constant int := 5;
  v_locale text := nullif(nullif(trim(coalesce(p_locale, '')), ''), 'all');
  v_sim text := nullif(nullif(trim(coalesce(p_simulation_id, '')), ''), 'all');
  v_rows jsonb;
  v_total_users int;
begin
  with all_types(type) as (
    values ('phishing'), ('fake-website'), ('scam-call'), ('ai-call')
  ),
  sim_scores as (
    select
      a.simulation_id as type,
      a.user_id,
      a.score::numeric as score
    from public.attempts a
    where a.source = 'live'
      and (p_from is null or a.completed_at >= p_from)
      and (p_to is null or a.completed_at <= p_to)
      and (v_locale is null or a.locale::text = v_locale)
      and (v_sim is null or a.simulation_id = v_sim)
  ),
  ai_scores as (
    select
      'ai-call'::text as type,
      c.user_id,
      c.score::numeric as score
    from public.ai_call_sessions c
    where c.status in ('safe', 'scammed')
      and c.score is not null
      and (p_from is null or c.created_at >= p_from)
      and (p_to is null or c.created_at <= p_to)
      and (v_locale is null or c.locale::text = v_locale)
      and (v_sim is null or v_sim = 'scam-call')
  ),
  combined as (
    select * from sim_scores
    union all
    select * from ai_scores
  ),
  agg as (
    select
      t.type,
      count(c.score)::int as n,
      count(distinct c.user_id)::int as unique_users,
      round(avg(c.score), 1) as avg_score,
      round(percentile_cont(0.5) within group (order by c.score)::numeric, 1) as median_score
    from all_types t
    left join combined c on c.type = t.type
    group by t.type
  )
  select
    (select count(distinct user_id)::int from combined),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'type', a.type,
          'n', case when a.unique_users >= v_min_k then a.n else null end,
          'uniqueUsers', case when a.unique_users >= v_min_k then a.unique_users else null end,
          'avgScore', case when a.unique_users >= v_min_k then a.avg_score else null end,
          'medianScore', case when a.unique_users >= v_min_k then a.median_score else null end,
          'maxScore', 30,
          'suppressed', a.unique_users < v_min_k
        )
        order by array_position(array['phishing', 'fake-website', 'scam-call', 'ai-call'], a.type)
      ),
      '[]'::jsonb
    )
  into v_total_users, v_rows
  from agg a;

  return jsonb_build_object(
    'sampleSize', case when v_total_users >= v_min_k then v_total_users else null end,
    'suppressed', v_total_users < v_min_k,
    'minK', v_min_k,
    'byType', v_rows
  );
end $$;

revoke all on function public.admin_stats_scores(timestamptz, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.admin_stats_scores(timestamptz, timestamptz, text, text) to service_role;

-- ============================================================================
-- 3. Error rate by scenario & specific answer option (Top-10 most failed)
-- ============================================================================
create or replace function public.admin_stats_scenario_errors(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_locale text default null,
  p_simulation_id text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min_k constant int := 5;
  v_locale text := nullif(nullif(trim(coalesce(p_locale, '')), ''), 'all');
  v_sim text := nullif(nullif(trim(coalesce(p_simulation_id, '')), ''), 'all');
  v_total_users int;
  v_items jsonb;
begin
  with filtered as (
    select aa.*
    from public.attempt_answers aa
    where (p_from is null or aa.completed_at >= p_from)
      and (p_to is null or aa.completed_at <= p_to)
      and (v_locale is null or aa.locale::text = v_locale)
      and (v_sim is null or aa.simulation_id = v_sim)
  ),
  per_option as (
    select
      f.scenario_id,
      f.selected_option_index as option_index,
      count(*)::int as opt_n,
      count(distinct f.user_id)::int as opt_users
    from filtered f
    where f.selected_option_index is not null
    group by f.scenario_id, f.selected_option_index
  ),
  per_scenario as (
    select
      f.scenario_id,
      f.simulation_id,
      count(*)::int as n,
      count(distinct f.user_id)::int as unique_users,
      count(*) filter (where not f.is_correct)::int as error_count,
      round((count(*) filter (where not f.is_correct))::numeric * 100.0 / nullif(count(*), 0), 1) as error_rate
    from filtered f
    group by f.scenario_id, f.simulation_id
  ),
  ranked as (
    select
      ps.*,
      coalesce(s.content -> 'ru' ->> 'title', s.content -> 'en' ->> 'title', ps.scenario_id) as title_ru,
      coalesce(s.content -> 'kk' ->> 'title', s.content -> 'en' ->> 'title', ps.scenario_id) as title_kk,
      coalesce(s.content -> 'en' ->> 'title', ps.scenario_id) as title_en,
      s.content -> 'en' -> 'options' as en_options
    from per_scenario ps
    left join public.scenarios s on s.id = ps.scenario_id
    order by
      case when ps.unique_users >= v_min_k then 0 else 1 end asc,
      ps.error_rate desc nulls last,
      ps.n desc
    limit 10
  )
  select
    (select count(distinct user_id)::int from filtered),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'scenarioId', r.scenario_id,
          'simulationId', r.simulation_id,
          'title', jsonb_build_object('kk', r.title_kk, 'ru', r.title_ru, 'en', r.title_en),
          'n', case when r.unique_users >= v_min_k then r.n else null end,
          'uniqueUsers', case when r.unique_users >= v_min_k then r.unique_users else null end,
          'errorCount', case when r.unique_users >= v_min_k then r.error_count else null end,
          'errorRate', case when r.unique_users >= v_min_k then r.error_rate else null end,
          'suppressed', r.unique_users < v_min_k,
          'options', case
            when r.unique_users < v_min_k then '[]'::jsonb
            else coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object(
                    'optionIndex', po.option_index,
                    'label', coalesce(r.en_options -> po.option_index ->> 'text', 'Option #' || (po.option_index + 1)),
                    'isCorrect', coalesce((r.en_options -> po.option_index ->> 'isCorrect')::boolean, false),
                    'n', case when po.opt_users >= v_min_k then po.opt_n else null end,
                    'share', case when po.opt_users >= v_min_k then round((po.opt_n::numeric * 100.0) / nullif(r.n, 0), 1) else null end,
                    'suppressed', po.opt_users < v_min_k
                  )
                  order by po.option_index asc
                )
                from per_option po
                where po.scenario_id = r.scenario_id
              ),
              '[]'::jsonb
            )
          end
        )
      ),
      '[]'::jsonb
    )
  into v_total_users, v_items
  from ranked r;

  return jsonb_build_object(
    'sampleSize', case when v_total_users >= v_min_k then v_total_users else null end,
    'suppressed', v_total_users < v_min_k,
    'minK', v_min_k,
    'topFailed', v_items
  );
end $$;

revoke all on function public.admin_stats_scenario_errors(timestamptz, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.admin_stats_scenario_errors(timestamptz, timestamptz, text, text) to service_role;

-- ============================================================================
-- 4. Typical missed fake-site signs (domain, https, urgency, cvv, typos, prize)
-- ============================================================================
create or replace function public.admin_stats_missed_signs(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_locale text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min_k constant int := 5;
  v_locale text := nullif(nullif(trim(coalesce(p_locale, '')), ''), 'all');
  v_total_users int;
  v_total_runs int;
  v_signs jsonb;
begin
  with fw_runs as (
    select aa.user_id, aa.missed_signs
    from public.attempt_answers aa
    where aa.simulation_id = 'fake-website'
      and (p_from is null or aa.completed_at >= p_from)
      and (p_to is null or aa.completed_at <= p_to)
      and (v_locale is null or aa.locale::text = v_locale)
  ),
  known_signs(sign) as (
    values ('domain'), ('https'), ('urgency'), ('cvv'), ('typos'), ('prize')
  ),
  exploded as (
    select r.user_id, s.sign
    from fw_runs r
    cross join lateral unnest(r.missed_signs) as s(sign)
  ),
  agg as (
    select
      ks.sign,
      count(e.sign)::int as missed_count,
      count(distinct e.user_id)::int as unique_users
    from known_signs ks
    left join exploded e on e.sign = ks.sign
    group by ks.sign
  )
  select
    (select count(distinct user_id)::int from fw_runs),
    (select count(*)::int from fw_runs),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'sign', a.sign,
          'n', case when a.unique_users >= v_min_k then a.missed_count else null end,
          'uniqueUsers', case when a.unique_users >= v_min_k then a.unique_users else null end,
          'missRate', case
            when a.unique_users >= v_min_k and (select count(*) from fw_runs) > 0
              then round((a.missed_count::numeric * 100.0) / (select count(*) from fw_runs), 1)
            else null
          end,
          'suppressed', a.unique_users < v_min_k
        )
        order by a.missed_count desc, a.sign asc
      ),
      '[]'::jsonb
    )
  into v_total_users, v_total_runs, v_signs
  from agg a;

  return jsonb_build_object(
    'sampleSize', case when v_total_users >= v_min_k then v_total_users else null end,
    'totalRuns', case when v_total_users >= v_min_k then v_total_runs else null end,
    'suppressed', v_total_users < v_min_k,
    'minK', v_min_k,
    'signs', v_signs
  );
end $$;

revoke all on function public.admin_stats_missed_signs(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_stats_missed_signs(timestamptz, timestamptz, text) to service_role;

-- ============================================================================
-- 5. AI Scam Call analytics: failure share by persona + surrender turn & leak type
-- ============================================================================
create or replace function public.admin_stats_ai_calls(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_locale text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min_k constant int := 5;
  v_locale text := nullif(nullif(trim(coalesce(p_locale, '')), ''), 'all');
  v_total_users int;
  v_by_persona jsonb;
  v_by_turn jsonb;
  v_by_leak jsonb;
begin
  with completed as (
    select
      c.id,
      c.user_id,
      c.persona_id,
      c.status,
      c.score,
      c.turns,
      c.debrief,
      greatest(
        1,
        least(
          6,
          coalesce(
            (
              select count(*)::int
              from jsonb_array_elements(coalesce(c.turns, '[]'::jsonb)) as t
              where t ->> 'role' = 'user'
            ),
            1
          )
        )
      ) as user_turns_count
    from public.ai_call_sessions c
    where c.status in ('safe', 'scammed')
      and (p_from is null or c.created_at >= p_from)
      and (p_to is null or c.created_at <= p_to)
      and (v_locale is null or c.locale::text = v_locale)
  ),
  personas(persona_id) as (
    values ('bank-security'), ('telecom-sim'), ('courier-parcel'), ('police-investigator')
  ),
  persona_agg as (
    select
      p.persona_id,
      count(c.id)::int as n,
      count(distinct c.user_id)::int as unique_users,
      count(*) filter (where c.status = 'scammed')::int as scammed_n,
      count(*) filter (where c.status = 'safe')::int as safe_n,
      round(avg(c.score), 1) as avg_score
    from personas p
    left join completed c on c.persona_id = p.persona_id
    group by p.persona_id
  ),
  turn_slots(turn_num) as (
    select generate_series(1, 6)
  ),
  scammed_only as (
    select
      c.*,
      lower(
        coalesce(
          (
            select string_agg(
              coalesce(t ->> 'text', '') || ' ' || coalesce(t -> 'assessment' ->> 'tactic', ''),
              ' '
            )
            from jsonb_array_elements(coalesce(c.turns, '[]'::jsonb)) as t
            where t ->> 'role' = 'user'
          ),
          ''
        ) || ' ' || coalesce(c.debrief::text, '')
      ) as combined_signal
    from completed c
    where c.status = 'scammed'
  ),
  turn_agg as (
    select
      ts.turn_num,
      count(s.id)::int as n,
      count(distinct s.user_id)::int as unique_users
    from turn_slots ts
    left join scammed_only s on s.user_turns_count = ts.turn_num
    group by ts.turn_num
  ),
  leak_classified as (
    select
      s.user_id,
      case
        when s.combined_signal like '%redacted-card%'
          or s.combined_signal like '%cvv%'
          or s.combined_signal like '%карт%'
          or s.combined_signal like '%card%' then 'card_cvv'
        when s.combined_signal like '%redacted-iin%'
          or s.combined_signal like '%иин%'
          or s.combined_signal like '%жсн%'
          or s.combined_signal like '%iin%' then 'iin'
        when s.combined_signal like '%sms%'
          or s.combined_signal like '%смс%'
          or s.combined_signal like '%otp%'
          or s.combined_signal like '%код%'
          or s.combined_signal like '%code%' then 'sms_code'
        when s.combined_signal like '%резерв%'
          or s.combined_signal like '%безопасн%'
          or s.combined_signal like '%қауіпсіз%'
          or s.combined_signal like '%перевод%'
          or s.combined_signal like '%аудар%'
          or s.combined_signal like '%transfer%' then 'safe_account_transfer'
        else 'other'
      end as leak_type
    from scammed_only s
  ),
  leak_buckets(leak_type) as (
    values ('sms_code'), ('card_cvv'), ('iin'), ('safe_account_transfer'), ('other')
  ),
  leak_agg as (
    select
      lb.leak_type,
      count(lc.leak_type)::int as n,
      count(distinct lc.user_id)::int as unique_users
    from leak_buckets lb
    left join leak_classified lc on lc.leak_type = lb.leak_type
    group by lb.leak_type
  )
  select
    (select count(distinct user_id)::int from completed),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'personaId', pa.persona_id,
            'n', case when pa.unique_users >= v_min_k then pa.n else null end,
            'uniqueUsers', case when pa.unique_users >= v_min_k then pa.unique_users else null end,
            'failRate', case when pa.unique_users >= v_min_k and pa.n > 0 then round((pa.scammed_n::numeric * 100.0) / pa.n, 1) else null end,
            'safeRate', case when pa.unique_users >= v_min_k and pa.n > 0 then round((pa.safe_n::numeric * 100.0) / pa.n, 1) else null end,
            'avgScore', case when pa.unique_users >= v_min_k then pa.avg_score else null end,
            'suppressed', pa.unique_users < v_min_k
          )
          order by array_position(array['bank-security', 'telecom-sim', 'courier-parcel', 'police-investigator'], pa.persona_id)
        )
        from persona_agg pa
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'turn', ta.turn_num,
            'n', case when ta.unique_users >= v_min_k then ta.n else null end,
            'uniqueUsers', case when ta.unique_users >= v_min_k then ta.unique_users else null end,
            'suppressed', ta.unique_users < v_min_k
          )
          order by ta.turn_num asc
        )
        from turn_agg ta
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'leakType', la.leak_type,
            'n', case when la.unique_users >= v_min_k then la.n else null end,
            'uniqueUsers', case when la.unique_users >= v_min_k then la.unique_users else null end,
            'suppressed', la.unique_users < v_min_k
          )
          order by la.n desc, la.leak_type asc
        )
        from leak_agg la
      ),
      '[]'::jsonb
    )
  into v_total_users, v_by_persona, v_by_turn, v_by_leak;

  return jsonb_build_object(
    'sampleSize', case when v_total_users >= v_min_k then v_total_users else null end,
    'suppressed', v_total_users < v_min_k,
    'minK', v_min_k,
    'byPersona', v_by_persona,
    'bySurrenderTurn', v_by_turn,
    'byLeakType', v_by_leak
  );
end $$;

revoke all on function public.admin_stats_ai_calls(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_stats_ai_calls(timestamptz, timestamptz, text) to service_role;

-- ============================================================================
-- 6. Scanner (/check): risk_score distribution & canonical threat categories
-- ============================================================================
create or replace function public.admin_stats_scanner(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_locale text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min_k constant int := 5;
  v_locale text := nullif(nullif(trim(coalesce(p_locale, '')), ''), 'all');
  v_total_users int;
  v_total_checks int;
  v_risk_buckets jsonb;
  v_verdicts jsonb;
  v_threats jsonb;
begin
  with filtered as (
    select
      sc.id,
      sc.user_id,
      sc.verdict,
      sc.risk_score,
      sc.analysis,
      case
        when sc.risk_score <= 20 then '0-20'
        when sc.risk_score <= 40 then '21-40'
        when sc.risk_score <= 60 then '41-60'
        when sc.risk_score <= 80 then '61-80'
        else '81-100'
      end as risk_bucket
    from public.scam_checks sc
    where (p_from is null or sc.created_at >= p_from)
      and (p_to is null or sc.created_at <= p_to)
      and (v_locale is null or sc.locale::text = v_locale)
  ),
  buckets(bucket) as (
    values ('0-20'), ('21-40'), ('41-60'), ('61-80'), ('81-100')
  ),
  bucket_agg as (
    select
      b.bucket,
      count(f.id)::int as n,
      count(distinct f.user_id)::int as unique_users
    from buckets b
    left join filtered f on f.risk_bucket = b.bucket
    group by b.bucket
  ),
  verdicts(verdict) as (
    values ('safe'), ('suspicious'), ('scam')
  ),
  verdict_agg as (
    select
      v.verdict,
      count(f.id)::int as n,
      count(distinct f.user_id)::int as unique_users
    from verdicts v
    left join filtered f on f.verdict = v.verdict
    group by v.verdict
  ),
  threat_classified as (
    select
      f.user_id,
      case
        when lower(coalesce(f.analysis ->> 'impersonatedEntity', '') || ' ' || coalesce((f.analysis -> 'redFlags')::text, '')) ~ '(kaspi|halyk|bank|банк|каспи|халык)' then 'bank_impersonation'
        when lower(coalesce(f.analysis ->> 'impersonatedEntity', '') || ' ' || coalesce((f.analysis -> 'redFlags')::text, '')) ~ '(egov|1414|gov|пособи|жәрдемақы|салық|налог)' then 'egov_state'
        when lower(coalesce(f.analysis ->> 'impersonatedEntity', '') || ' ' || coalesce((f.analysis -> 'redFlags')::text, '')) ~ '(kazpost|посыл|курьер|сәлемдеме|қазпошта|delivery|parcel)' then 'delivery_parcel'
        when lower(coalesce((f.analysis -> 'redFlags')::text, '')) ~ '(sms|смс|otp|cvv|код|code|пароль|password)' then 'otp_code_theft'
        when lower(coalesce((f.analysis -> 'redFlags')::text, '')) ~ '(domain|домен|url|сілтеме|ссылк|link|фишинг|phish)' then 'fake_domain_link'
        when lower(coalesce((f.analysis -> 'redFlags')::text, '')) ~ '(приз|выигр|ұтыс|бонус|prize|lottery)' then 'prize_lottery'
        when lower(coalesce((f.analysis -> 'redFlags')::text, '')) ~ '(срочн|шұғыл|угроз|блок|urgent|deadline|block)' then 'urgency_pressure'
        else 'other'
      end as threat_type
    from filtered f
  ),
  threat_buckets(threat_type) as (
    values ('bank_impersonation'), ('egov_state'), ('delivery_parcel'), ('otp_code_theft'), ('fake_domain_link'), ('prize_lottery'), ('urgency_pressure'), ('other')
  ),
  threat_agg as (
    select
      tb.threat_type,
      count(tc.threat_type)::int as n,
      count(distinct tc.user_id)::int as unique_users
    from threat_buckets tb
    left join threat_classified tc on tc.threat_type = tb.threat_type
    group by tb.threat_type
  )
  select
    (select count(distinct user_id)::int from filtered),
    (select count(*)::int from filtered),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'bucket', ba.bucket,
            'n', case when ba.unique_users >= v_min_k then ba.n else null end,
            'uniqueUsers', case when ba.unique_users >= v_min_k then ba.unique_users else null end,
            'suppressed', ba.unique_users < v_min_k
          )
          order by array_position(array['0-20', '21-40', '41-60', '61-80', '81-100'], ba.bucket)
        )
        from bucket_agg ba
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'verdict', va.verdict,
            'n', case when va.unique_users >= v_min_k then va.n else null end,
            'uniqueUsers', case when va.unique_users >= v_min_k then va.unique_users else null end,
            'suppressed', va.unique_users < v_min_k
          )
          order by array_position(array['safe', 'suspicious', 'scam'], va.verdict)
        )
        from verdict_agg va
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'threatType', ta.threat_type,
            'n', case when ta.unique_users >= v_min_k then ta.n else null end,
            'uniqueUsers', case when ta.unique_users >= v_min_k then ta.unique_users else null end,
            'suppressed', ta.unique_users < v_min_k
          )
          order by ta.n desc, ta.threat_type asc
        )
        from threat_agg ta
      ),
      '[]'::jsonb
    )
  into v_total_users, v_total_checks, v_risk_buckets, v_verdicts, v_threats;

  return jsonb_build_object(
    'sampleSize', case when v_total_users >= v_min_k then v_total_users else null end,
    'totalChecks', case when v_total_users >= v_min_k then v_total_checks else null end,
    'suppressed', v_total_users < v_min_k,
    'minK', v_min_k,
    'riskDistribution', v_risk_buckets,
    'byVerdict', v_verdicts,
    'topThreatTypes', v_threats
  );
end $$;

revoke all on function public.admin_stats_scanner(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.admin_stats_scanner(timestamptz, timestamptz, text) to service_role;

-- ============================================================================
-- 7. Skill dynamics (1st vs 5th attempt) & Retention D1 / D7
-- ============================================================================
create or replace function public.admin_stats_skill_retention(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_locale text default null,
  p_simulation_id text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min_k constant int := 5;
  v_locale text := nullif(nullif(trim(coalesce(p_locale, '')), ''), 'all');
  v_sim text := nullif(nullif(trim(coalesce(p_simulation_id, '')), ''), 'all');
  v_skill_series jsonb;
  v_paired_users int;
  v_paired_first numeric;
  v_paired_fifth numeric;
  v_d1_cohort int;
  v_d1_retained int;
  v_d7_cohort int;
  v_d7_retained int;
begin
  with live as (
    select
      a.user_id,
      a.simulation_id,
      least(a.attempt_number, 5) as attempt_bucket,
      a.attempt_number,
      a.score::numeric as score
    from public.attempts a
    where a.source = 'live'
      and a.attempt_number is not null
      and (p_from is null or a.completed_at >= p_from)
      and (p_to is null or a.completed_at <= p_to)
      and (v_locale is null or a.locale::text = v_locale)
      and (v_sim is null or a.simulation_id = v_sim)
  ),
  slots(attempt_bucket) as (
    select generate_series(1, 5)
  ),
  series_agg as (
    select
      s.attempt_bucket,
      count(l.score)::int as n,
      count(distinct l.user_id)::int as unique_users,
      round(avg(l.score), 1) as avg_score
    from slots s
    left join live l on l.attempt_bucket = s.attempt_bucket
    group by s.attempt_bucket
  ),
  paired as (
    select
      a1.user_id,
      a1.simulation_id,
      a1.score as first_score,
      a5.score as fifth_score
    from live a1
    join live a5
      on a5.user_id = a1.user_id
     and a5.simulation_id = a1.simulation_id
     and a1.attempt_number = 1
     and a5.attempt_number = 5
  )
  select
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'attempt', sa.attempt_bucket,
            'label', case when sa.attempt_bucket = 5 then '5+' else sa.attempt_bucket::text end,
            'n', case when sa.unique_users >= v_min_k then sa.n else null end,
            'uniqueUsers', case when sa.unique_users >= v_min_k then sa.unique_users else null end,
            'avgScore', case when sa.unique_users >= v_min_k then sa.avg_score else null end,
            'suppressed', sa.unique_users < v_min_k
          )
          order by sa.attempt_bucket asc
        )
        from series_agg sa
      ),
      '[]'::jsonb
    ),
    (select count(distinct user_id)::int from paired),
    (select round(avg(first_score), 1) from paired),
    (select round(avg(fifth_score), 1) from paired)
  into v_skill_series, v_paired_users, v_paired_first, v_paired_fifth;

  -- Retention D1 ([1d, 2d)) and D7 ([6d, 8d)) on registered cohorts mature enough for each window.
  with d1_cohort as (
    select p.id as user_id, p.created_at
    from public.profiles p
    where p.created_at <= now() - interval '2 days'
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
      and (v_locale is null or p.locale::text = v_locale)
  ),
  d1_ret as (
    select distinct c.user_id
    from d1_cohort c
    join public.v_admin_user_activity act on act.user_id = c.user_id
    where act.activity_at >= c.created_at + interval '1 day'
      and act.activity_at < c.created_at + interval '2 days'
  ),
  d7_cohort as (
    select p.id as user_id, p.created_at
    from public.profiles p
    where p.created_at <= now() - interval '8 days'
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
      and (v_locale is null or p.locale::text = v_locale)
  ),
  d7_ret as (
    select distinct c.user_id
    from d7_cohort c
    join public.v_admin_user_activity act on act.user_id = c.user_id
    where act.activity_at >= c.created_at + interval '6 days'
      and act.activity_at < c.created_at + interval '8 days'
  )
  select
    (select count(*)::int from d1_cohort),
    (select count(*)::int from d1_ret),
    (select count(*)::int from d7_cohort),
    (select count(*)::int from d7_ret)
  into v_d1_cohort, v_d1_retained, v_d7_cohort, v_d7_retained;

  return jsonb_build_object(
    'minK', v_min_k,
    'skillByAttempt', v_skill_series,
    'firstVsFifth', jsonb_build_object(
      'uniqueUsers', case when v_paired_users >= v_min_k then v_paired_users else null end,
      'firstAvg', case when v_paired_users >= v_min_k then v_paired_first else null end,
      'fifthAvg', case when v_paired_users >= v_min_k then v_paired_fifth else null end,
      'delta', case when v_paired_users >= v_min_k then round(v_paired_fifth - v_paired_first, 1) else null end,
      'suppressed', v_paired_users < v_min_k
    ),
    'retention', jsonb_build_object(
      'd1', jsonb_build_object(
        'cohortSize', case when v_d1_cohort >= v_min_k then v_d1_cohort else null end,
        'retained', case when v_d1_cohort >= v_min_k and (v_d1_retained = 0 or v_d1_retained >= v_min_k) then v_d1_retained else null end,
        'rate', case when v_d1_cohort >= v_min_k and (v_d1_retained = 0 or v_d1_retained >= v_min_k) then round((v_d1_retained::numeric * 100.0) / v_d1_cohort, 1) else null end,
        'suppressed', (v_d1_cohort < v_min_k or (v_d1_retained > 0 and v_d1_retained < v_min_k))
      ),
      'd7', jsonb_build_object(
        'cohortSize', case when v_d7_cohort >= v_min_k then v_d7_cohort else null end,
        'retained', case when v_d7_cohort >= v_min_k and (v_d7_retained = 0 or v_d7_retained >= v_min_k) then v_d7_retained else null end,
        'rate', case when v_d7_cohort >= v_min_k and (v_d7_retained = 0 or v_d7_retained >= v_min_k) then round((v_d7_retained::numeric * 100.0) / v_d7_cohort, 1) else null end,
        'suppressed', (v_d7_cohort < v_min_k or (v_d7_retained > 0 and v_d7_retained < v_min_k))
      )
    )
  );
end $$;

revoke all on function public.admin_stats_skill_retention(timestamptz, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.admin_stats_skill_retention(timestamptz, timestamptz, text, text) to service_role;
