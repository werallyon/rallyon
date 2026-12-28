import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const migration = readFileSync(
  new URL('../supabase/migrations/20261228120000_supabase_policy_and_fk_index_hardening.sql', import.meta.url),
  'utf8'
);

test('advisor-reported foreign keys receive covering indexes', () => {
  for (const index of [
    'games_home_team_league_fk_idx',
    'games_away_team_league_fk_idx',
    'venue_claim_requests_reviewed_by_idx',
    'venue_promotions_created_by_idx',
    'venue_promotions_verified_by_idx'
  ]) {
    assert.match(migration, new RegExp('create index if not exists ' + index));
  }
});

test('claim request SELECT policy preserves admin and applicant visibility', () => {
  assert.match(migration, /create policy venue_claim_requests_read_authorized[\s\S]*to authenticated[\s\S]*auth\.jwt\(\)[\s\S]*role'\) = 'admin'[\s\S]*applicant_user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /drop policy if exists venue_claim_requests_admin_read/);
  assert.match(migration, /drop policy if exists venue_claim_requests_read_own/);
});

test('promotion SELECT policy preserves owner access and verified active-window public access', () => {
  assert.match(migration, /create policy venue_promotions_read_authorized[\s\S]*to anon, authenticated/);
  assert.match(migration, /source_type = 'VENUE_CONFIRMED'[\s\S]*claimed_by_user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /status = any \(array\['ACTIVE'::text, 'SCHEDULED'::text\]\)[\s\S]*start_at <= now\(\)[\s\S]*end_at > now\(\)/);
  assert.match(migration, /verified_at is not null[\s\S]*verified_by is not null/);
  assert.match(migration, /drop policy if exists venue_promotions_owner_read/);
  assert.match(migration, /drop policy if exists venue_promotions_public_active_read/);
});

test('migration is transactional and idempotent for indexes', () => {
  assert.match(migration, /^begin;/);
  assert.match(migration, /commit;\s*$/);
  assert.equal((migration.match(/create index if not exists/g) || []).length, 5);
});
