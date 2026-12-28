import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { discoverVenues, distanceMiles, isPromotionActive, isPromotionVerified } from '../src/services/venueDiscoveryService.ts';

const dataset = JSON.parse(readFileSync(new URL('../data/dfw-venue-intelligence.json', import.meta.url), 'utf8'));

test('DFW dataset is source-backed, geographically valid, and duplicate-free', () => {
  assert.ok(dataset.venues.length >= 45, `expected at least 45 researched venues, got ${dataset.venues.length}`);
  const keys = new Set();
  const cities = new Set();
  for (const venue of dataset.venues) {
    assert.ok(venue.name && venue.address && venue.city, 'venue identity required');
    assert.ok(venue.latitude >= 32 && venue.latitude <= 33.8, `${venue.name} latitude`);
    assert.ok(venue.longitude >= -97.8 && venue.longitude <= -96.2, `${venue.name} longitude`);
    assert.ok(Array.isArray(venue.sources) && venue.sources.length > 0, `${venue.name} sources`);
    assert.ok(['high', 'medium', 'low'].includes(venue.confidence), `${venue.name} confidence`);
    const key = `${venue.name.toLowerCase()}|${venue.address.toLowerCase()}`;
    assert.ok(!keys.has(key), `duplicate ${key}`);
    keys.add(key);
    cities.add(venue.city);
    for (const special of venue.specials ?? []) {
      assert.ok(special.source_url?.startsWith('http'), `${venue.name} special source`);
      assert.equal(special.verified_at, '2026-12-28');
      assert.ok(['high', 'medium', 'low'].includes(special.confidence));
    }
    for (const team of venue.teams_verified ?? []) {
      assert.ok(team.evidence && team.source_url?.startsWith('http'), `${venue.name} team evidence`);
    }
  }
  for (const city of ['Dallas', 'Fort Worth', 'Arlington', 'Plano', 'Frisco', 'Irving', 'Grapevine', 'Richardson', 'Addison']) {
    assert.ok(cities.has(city), `missing coverage for ${city}`);
  }
});

const venue = (id, name, latitude, longitude, affiliations = []) => ({
  id, name, address: '1 Main', neighborhood: '', city: 'Dallas', state: 'TX', latitude, longitude,
  imageUrl: '', categories: ['Sports Bar'], fanBases: [], baseline: { category: 'Sports Bar', neighborhood: '', capacity: 0 },
  venueTruth: { sports: { teamAffiliations: affiliations } }, claimed: false,
});

test('discovery prioritizes confirmed game, verified team, active verified specials, then distance', () => {
  const venues = [
    venue('near', 'Near', 32.777, -96.797, []),
    venue('cowboys', 'Cowboys Hub', 32.79, -96.81, ['Dallas Cowboys']),
    venue('confirmed', 'Confirmed', 32.85, -96.9, ['Dallas Cowboys']),
  ];
  const programming = [{ venue_id: 'confirmed', game_id: 'game1', status: 'CONFIRMED', is_confirmed: true, audio_on: true, featured: false, confidence: 100, created_by: 'x', created_at: '', updated_at: '' }];
  const promotions = [
    { id: 'p1', venue_id: 'cowboys', title: 'HH', description: '', promotion_type: 'DRINK_SPECIAL', terms: '', start_at: '2026-12-28T00:00:00Z', end_at: '2026-12-29T00:00:00Z', status: 'ACTIVE', claims_count: 0, source_type: 'OFFICIAL_PUBLIC_SOURCE', source_url: 'https://example.com', verified_at: '2026-12-28T00:00:00Z' },
    { id: 'p2', venue_id: 'near', title: 'Expired', description: '', promotion_type: 'DRINK_SPECIAL', terms: '', start_at: '2026-12-20T00:00:00Z', end_at: '2026-12-21T00:00:00Z', status: 'ACTIVE', claims_count: 0, source_type: 'OFFICIAL_PUBLIC_SOURCE', source_url: 'https://example.com', verified_at: '2026-12-20T00:00:00Z' },
  ];
  const now = new Date('2026-12-28T18:00:00Z');
  assert.equal(isPromotionActive(promotions[1], now), false);
  assert.equal(isPromotionVerified(promotions[0]), true);
  const gameResults = discoverVenues(venues, programming, promotions, { gameId: 'game1', now });
  assert.deepEqual(gameResults.map((r) => r.venue.id), ['confirmed']);
  const teamResults = discoverVenues(venues, programming, promotions, { team: 'Cowboys', specialsOnly: true, verifiedSpecialsOnly: true, origin: { latitude: 32.7767, longitude: -96.797 }, now });
  assert.deepEqual(teamResults.map((r) => r.venue.id), ['cowboys']);
  assert.ok(distanceMiles({ latitude: 32.7767, longitude: -96.797 }, { latitude: 32.7555, longitude: -97.3308 }) > 29);
});
