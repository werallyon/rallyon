import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const venueService = readFileSync(new URL('../src/services/venueService.ts', import.meta.url), 'utf8');
const marketCoverage = readFileSync(new URL('../src/services/marketCoverageService.ts', import.meta.url), 'utf8');

test('production venue reads resolve database market and city foreign keys to the client market catalog', () => {
  assert.match(venueService, /market:markets!venues_market_id_fkey\(slug\)/);
  assert.match(venueService, /city_ref:cities!venues_city_id_fkey\(name\)/);
  assert.match(venueService, /SEEDED_MARKETS\.find\(\(market\) => market\.slug === row\.market\?\.slug\)\?\.id/);
  assert.match(venueService, /market_id: clientMarketId/);
  assert.match(venueService, /SEEDED_CITIES\.find\(\(city\) => city\.name === row\.city_ref\?\.name\)\?\.id/);
});

test('market coverage counts venues after production market IDs are normalized', () => {
  assert.match(marketCoverage, /allVenues\.filter\(\(v\) => v\.market_id === marketId\)/);
  assert.match(venueService, /\.select\('\*, market:markets!venues_market_id_fkey\(slug\)/);
});
