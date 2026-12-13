-- Rollback for 20261214000100_admin_analytics.sql

begin;

drop function if exists public.admin_stats_skill_retention(timestamptz, timestamptz, text, text);
drop function if exists public.admin_stats_scanner(timestamptz, timestamptz, text);
drop function if exists public.admin_stats_ai_calls(timestamptz, timestamptz, text);
drop function if exists public.admin_stats_missed_signs(timestamptz, timestamptz, text);
drop function if exists public.admin_stats_scenario_errors(timestamptz, timestamptz, text, text);
drop function if exists public.admin_stats_scores(timestamptz, timestamptz, text, text);
drop function if exists public.admin_stats_funnel(timestamptz, timestamptz, text);
drop view if exists public.v_admin_user_activity;
drop view if exists public.v_admin_live_attempts;

commit;
