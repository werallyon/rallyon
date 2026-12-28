-- Reduce live Supabase advisor findings without changing intended row visibility.
-- Forward-only migration. Version 20261228121000 avoids colliding with the
-- DFW venue-intelligence seed at 20261228120000; the two are independent.
-- Not yet validated by isolated migration CI: no workflow stages this file.

begin;

-- Cover the canonical game/team composite foreign keys and the remaining
-- claim/promotion user foreign keys reported by the performance advisor.
create index if not exists games_home_team_league_fk_idx
  on public.games (home_team_id, league_id);
create index if not exists games_away_team_league_fk_idx
  on public.games (away_team_id, league_id);
create index if not exists venue_claim_requests_reviewed_by_idx
  on public.venue_claim_requests (reviewed_by);
create index if not exists venue_promotions_created_by_idx
  on public.venue_promotions (created_by);
create index if not exists venue_promotions_verified_by_idx
  on public.venue_promotions (verified_by);

-- Preserve both existing SELECT paths while evaluating one permissive policy
-- instead of two for each role/action pair.
drop policy if exists venue_claim_requests_admin_read
  on public.venue_claim_requests;
drop policy if exists venue_claim_requests_read_own
  on public.venue_claim_requests;

create policy venue_claim_requests_read_authorized
  on public.venue_claim_requests
  for select
  to authenticated
  using (
    (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or applicant_user_id = (select auth.uid())
  );

drop policy if exists venue_promotions_owner_read
  on public.venue_promotions;
drop policy if exists venue_promotions_public_active_read
  on public.venue_promotions;

create policy venue_promotions_read_authorized
  on public.venue_promotions
  for select
  to anon, authenticated
  using (
    -- Owner branch: exact venue_promotions_owner_read semantics. The original
    -- policy had no source_type, status, or date restriction, so a claimed
    -- venue owner could read official/community rows for their venue even
    -- when unverified, paused, expired, or outside the public window.
    -- auth.uid() is null for anon, so this branch grants anon nothing.
    exists (
      select 1
        from public.venues v
       where v.id = venue_promotions.venue_id
         and v.claimed = true
         and v.claimed_by_user_id = (select auth.uid())
    )
    or (
      status = any (array['ACTIVE'::text, 'SCHEDULED'::text])
      and start_at <= now()
      and end_at > now()
      and (
        (
          source_type = 'VENUE_CONFIRMED'
          and exists (
            select 1
              from public.venues v
             where v.id = venue_promotions.venue_id
               and v.claimed = true
               and v.claimed_by_user_id = venue_promotions.created_by
          )
        )
        or (
          source_type = any (array['OFFICIAL_PUBLIC_SOURCE'::text, 'COMMUNITY_REPORTED'::text])
          and verified_at is not null
          and verified_by is not null
        )
      )
    )
  );

commit;
