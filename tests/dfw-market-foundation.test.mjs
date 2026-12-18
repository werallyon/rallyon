import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const migration = readFileSync(new URL('../supabase/migrations/20261204170000_seed_dfw_market_foundation.sql', import.meta.url), 'utf8');
const markets = readFileSync(new URL('../src/data/marketsData.ts', import.meta.url), 'utf8');

test('DFW migration creates a distinct preparing market without activating an empty venue market', () => {
  assert.match(migration, /'dallas-fort-worth'/);
  assert.match(migration, /'America\/Chicago'/);
  assert.match(migration, /'PREPARING'/);
  assert.doesNotMatch(migration, /insert into public\.venues/i);
  assert.match(migration, /on conflict \(slug\) do update/i);
  assert.match(migration, /b2c1d8e4-7a6f-4d31-9c52-8f0a1e6b4d20/);
  assert.match(migration, /on conflict \(id\) do update/i);
  assert.equal((migration.match(/a0000000-0000-4000-8000-0000000000[0-9]{2}/g) ?? []).length, 28);
  assert.equal((migration.match(/, \\d+\\)/g) ?? []).length, 13, '2026 NCTCOG population estimates should be present for all 13 principal cities');
});

test('DFW market city list covers the principal Dallas-Fort Worth submarkets', () => {
  for (const city of ['Dallas, TX', 'Fort Worth, TX', 'Arlington, TX', 'Plano, TX', 'Frisco, TX', 'Irving, TX', 'Grapevine, TX', 'Denton, TX', 'McKinney, TX', 'Grand Prairie, TX', 'Richardson, TX', 'Lewisville, TX', 'Addison, TX', 'Garland, TX', 'Mesquite, TX', 'Carrollton, TX', 'Mansfield, TX', 'Bedford, TX', 'Euless, TX', 'Flower Mound, TX', 'Rowlett, TX', 'Rockwall, TX', 'Keller, TX', 'Southlake, TX', 'Duncanville, TX', 'DeSoto, TX', 'The Colony, TX', 'Aubrey, TX']) {
    assert.ok(migration.includes(city), `migration missing ${city}`);
    assert.ok(markets.includes(city), `local market seed missing ${city}`);
  }
});

test('existing browser storage receives newly seeded DFW cities without dropping custom markets', () => {
  const service = readFileSync(new URL('../src/services/marketService.ts', import.meta.url), 'utf8');
  assert.match(service, /parsedMarkets, \.\.\.SEEDED_MARKETS\.filter/);
  assert.match(service, /parsedCities, \.\.\.SEEDED_CITIES\.filter/);
  assert.match(service, /storedMarketIds\.has\(market\.id\)/);
  assert.match(service, /storedCityIds\.has\(city\.id\)/);
});

test('live verification prompt uses the active market instead of a hardcoded city', () => {
  const live = readFileSync(new URL('../src/components/LiveScreen.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(live, /marketName: string/);
  assert.match(live, /in \{marketName\} right now/);
  assert.match(app, /marketName=\{activeMarket\.name\}/);
  assert.doesNotMatch(live, /in Austin right now/);
});
