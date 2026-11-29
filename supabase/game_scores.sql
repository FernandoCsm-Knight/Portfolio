-- Ranking do minigame de torpedos da home.
--
-- Mesmo desenho das avaliações (comments.sql): a escrita só acontece por
-- /api/score, que confere reCAPTCHA, token de sessão e plausibilidade e grava
-- com a service role. O público só lê linhas aprovadas; toda pontuação nasce
-- 'pending' e espera moderação no /admin, porque o apelido é texto livre.
--
-- Pré-requisito: supabase/comments.sql (para public.is_portfolio_admin()).

do $$
begin
  if to_regprocedure('public.is_portfolio_admin()') is null then
    raise exception 'Rode supabase/comments.sql antes deste arquivo.';
  end if;
end
$$;

create table if not exists public.game_scores (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 16),
  score integer not null check (score >= 0),
  hits integer not null check (hits >= 0),
  -- Esbarrões: peixes atingidos passando o submarino por eles (não gastam disparo).
  bumps integer not null default 0 check (bumps >= 0),
  shots integer not null check (shots >= hits),
  max_combo integer not null check (max_combo >= 0),
  -- Uma partida, uma linha: reenviar o mesmo token de sessão bate aqui.
  session_id uuid not null unique,
  created_at timestamptz not null default now(),
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'rejected')),
  moderated_at timestamptz,
  moderated_by uuid references auth.users(id) on delete set null
);

-- Tabelas criadas antes dos esbarrões ganham a coluna aqui; o arquivo inteiro
-- continua seguro para rodar de novo.
alter table public.game_scores
  add column if not exists bumps integer not null default 0 check (bumps >= 0);

create index if not exists game_scores_status_score_idx
  on public.game_scores (moderation_status, score desc);

create or replace function public.set_game_score_moderation_metadata()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.moderation_status is distinct from old.moderation_status then
    if new.moderation_status in ('approved', 'rejected') then
      new.moderated_at := now();
      new.moderated_by := (select auth.uid());
    else
      new.moderated_at := null;
      new.moderated_by := null;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.set_game_score_moderation_metadata() from public, anon, authenticated;

drop trigger if exists set_game_score_moderation_metadata on public.game_scores;
create trigger set_game_score_moderation_metadata
before update of moderation_status on public.game_scores
for each row execute function public.set_game_score_moderation_metadata();

alter table public.game_scores enable row level security;

revoke all on table public.game_scores from anon, authenticated;

-- Sem INSERT para anon/authenticated: só /api/score grava.
grant select (id, name, score, hits, bumps, shots, max_combo, created_at)
  on table public.game_scores to anon;
grant select (id, name, score, hits, bumps, shots, max_combo, created_at, moderation_status, moderated_at)
  on table public.game_scores to authenticated;
grant update (moderation_status) on table public.game_scores to authenticated;
grant delete on table public.game_scores to authenticated;

drop policy if exists "Approved scores are public" on public.game_scores;
drop policy if exists "Admins can read all scores" on public.game_scores;
drop policy if exists "Admins can moderate scores" on public.game_scores;
drop policy if exists "Admins can delete scores" on public.game_scores;

create policy "Approved scores are public"
  on public.game_scores
  for select
  to anon, authenticated
  using (moderation_status = 'approved');

create policy "Admins can read all scores"
  on public.game_scores
  for select
  to authenticated
  using (public.is_portfolio_admin());

create policy "Admins can moderate scores"
  on public.game_scores
  for update
  to authenticated
  using (public.is_portfolio_admin())
  with check (public.is_portfolio_admin());

create policy "Admins can delete scores"
  on public.game_scores
  for delete
  to authenticated
  using (public.is_portfolio_admin());

comment on table public.game_scores is
  'Torpedo minigame leaderboard. New rows remain pending until an authorized creator approves them.';

notify pgrst, 'reload schema';
