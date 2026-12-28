import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const service = readFileSync(new URL('../src/services/businessVenueService.ts', import.meta.url), 'utf8');

function methodBody(method) {
  const declarations = [`  ${method}(`, `  async ${method}(`];
  const start = declarations.map((declaration) => service.indexOf(declaration)).filter((index) => index >= 0).sort((a, b) => a - b)[0];
  assert.notEqual(start, undefined, method + ' method declaration exists');
  // Method bodies close with a lone two-space-indented brace. Searching for
  // '\n  }' alone also matches the '  })' closing a multi-line parameter
  // object type (submitClaim, redeemOffer), truncating the slice before the
  // guard in the body.
  const end = service.indexOf('\n  }\n', start);
  assert.notEqual(end, -1, method + ' method body closes');
  return service.slice(start, end + '\n  }'.length);
}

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
    assert.ok(methodBody(method).includes('if (!isDemoMode) return ' + fallback), method + ' is hidden outside demo mode');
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
    assert.match(methodBody(method), /this\.assertDemoMode\(/, method + ' rejects non-demo use');
  }
  assert.match(service, /available only in explicit demo mode/);
});

test('production-mode analytics return zeros, never fabricated baseline metrics', () => {
  const body = methodBody('getVenueAnalytics');
  assert.match(body, /if \(!isDemoMode\) \{[\s\S]*profileViews: 0[\s\S]*impressions: 0/);
  assert.doesNotMatch(body.slice(0, body.indexOf('const events')), /\+ (1284|942|750|2140|148|96|112|38|86|42|35|18)/);
});

test('production-mode reliability reports no audit instead of a fabricated timestamp', () => {
  const body = methodBody('calculateVenueReliability');
  assert.match(body, /if \(!isDemoMode\) \{[\s\S]*score: 0[\s\S]*lastProgrammingAudit: ''/);
});

test('QR check-in modal does not call demo-only QR, analytics, or redemption in production render', () => {
  const modal = readFileSync(new URL('../src/components/business/QRCheckInModal.tsx', import.meta.url), 'utf8');
  assert.match(modal, /import \{ isDemoMode \} from '\.\.\/\.\.\/config\/dataMode'/);
  assert.match(modal, /const venueQR = isDemoMode \? businessVenueService\.getOrCreateVenueQRCode\(venue\.id\) : null;/);
  assert.doesNotMatch(modal, /const venueQR = businessVenueService\.getOrCreateVenueQRCode/);
  assert.match(modal, /if \(isDemoMode\) \{\s*businessVenueService\.recordAnalyticsEvent/);
});

test('demo fixture behavior remains opt-in through the shared data-mode flag', () => {
  assert.match(service, /import \{ isDemoMode \} from '\.\.\/config\/dataMode'/);
  assert.match(service, /isDemoMode \? this\.getInitialClaims\(\) : \[\]/);
  assert.match(service, /isDemoMode \? this\.getInitialProgramming\(\) : \[\]/);
});
