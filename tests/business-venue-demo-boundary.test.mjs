import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const service = readFileSync(new URL('../src/services/businessVenueService.ts', import.meta.url), 'utf8');

test('legacy business service never reads or writes browser storage outside explicit demo mode', () => {
  assert.match(service, /private loadFromStorage\(\) \{[\s\S]*if \(!isDemoMode\) return;[\s\S]*localStorage\.getItem/);
  assert.match(service, /private persist\(\) \{[\s\S]*if \(!isDemoMode\) return;[\s\S]*localStorage\.setItem/);
});

test('production-mode local getters do not expose simulated claims, roles, programming, offers, or sponsorships', () => {
  for (const [method, fallback] of [
    ['getClaimsForUser', '[]'],
    ['getClaimForVenue', 'null'],
    ['getAllClaims', '[]'],
    ['getBusinessAccountForUser', 'null'],
    ['getUserRoleForVenue', 'null'],
    ['getProgrammingForVenue', '[]'],
    ['getPromotionsForVenue', '[]'],
    ['getAllPromotions', '[]'],
    ['getSponsorships', '[]'],
    ['getSponsorshipForGame', 'null']
  ]) {
    const start = service.indexOf('\n  ' + method + '(');
    const asyncStart = service.indexOf('\n  async ' + method + '(');
    const declaration = start >= 0 ? start : asyncStart;
    assert.notEqual(declaration, -1, method + ' exists');
    const body = service.slice(declaration, service.indexOf('\n  }', declaration));
    assert.ok(body.includes('if (!isDemoMode) return ' + fallback), method + ' is hidden outside demo mode');
  }
});

test('production-mode local mutations fail closed instead of returning simulated success', () => {
  for (const method of [
    'submitClaim',
    'reviewClaim',
    'saveProgramming',
    'deleteProgramming',
    'createPromotion',
    'updatePromotion',
    'deletePromotion',
    'getOrCreateVenueQRCode',
    'redeemOffer',
    'createSponsorship',
    'recordAnalyticsEvent'
  ]) {
    const start = service.indexOf('\n  ' + method + '(');
    const asyncStart = service.indexOf('\n  async ' + method + '(');
    const declaration = start >= 0 ? start : asyncStart;
    assert.notEqual(declaration, -1, method + ' exists');
    const body = service.slice(declaration, service.indexOf('\n  }', declaration));
    assert.match(body, /this\.assertDemoMode\(/, method + ' rejects non-demo use');
  }
  assert.match(service, /available only in explicit demo mode/);
});

test('production-mode analytics return zeros, never fabricated baseline metrics', () => {
  const start = service.indexOf('getVenueAnalytics(');
  const end = service.indexOf('\n  }', start);
  const body = service.slice(start, end);
  assert.match(body, /if \(!isDemoMode\) \{[\s\S]*profileViews: 0[\s\S]*impressions: 0/);
  assert.doesNotMatch(body.slice(0, body.indexOf('const events')), /\+ (1284|942|750|2140|148|96|112|38|86|42|35|18)/);
});

test('demo fixture behavior remains opt-in through the shared data-mode flag', () => {
  assert.match(service, /import \{ isDemoMode \} from '\.\.\/config\/dataMode'/);
  assert.match(service, /isDemoMode \? this\.getInitialClaims\(\) : \[\]/);
  assert.match(service, /isDemoMode \? this\.getInitialProgramming\(\) : \[\]/);
});
