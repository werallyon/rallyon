import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RateLimiter,
  allowedOrigins,
  createRallyOnAIHandler,
  filterRecommendations,
} from '../supabase/functions/rallyon-ai/handler.ts';

// All network access is mocked. No real API key and no Gemini call leave
// this process: the provider URL is intercepted by the fake fetch below.

const VENUE = {
  id: 'venue-1', name: 'Verified Sports Bar', address: '1 Main St', city: 'Dallas',
  state: 'TX', latitude: 32.7767, longitude: -96.797, claimed: true,
};
const GAME = {
  id: 'game-1', league: 'NBA', status: 'UPCOMING',
  home_team: { name: 'Mavericks' }, away_team: { name: 'Rockets' },
};
const PROGRAMMING = { venue_id: 'venue-1', game_id: 'game-1', status: 'CONFIRMED', is_confirmed: true };

function makeHandler({ venueRows = [VENUE], model = { message: 'ok', recommendations: [] }, rateLimiter, env = {} } = {}) {
  const calls = [];
  const fetchFn = async (url) => {
    const target = String(url);
    calls.push(target);
    const json = (body, status = 200) => new Response(JSON.stringify(body), {
      status, headers: { 'Content-Type': 'application/json' },
    });
    if (target.includes('/auth/v1/user')) return json({ id: 'user-1' });
    if (target.includes('generativelanguage.googleapis.com')) {
      return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(model) }] } }] });
    }
    if (target.includes('/rest/v1/venues') && target.includes('claimed_by_user_id=eq.')) return json(venueRows);
    if (target.includes('/rest/v1/venues')) return json([VENUE]);
    if (target.includes('/rest/v1/games')) return json([GAME]);
    if (target.includes('/rest/v1/venue_game_programming')) return json([PROGRAMMING]);
    throw new Error(`Unexpected fetch in test: ${target}`);
  };
  const values = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    GEMINI_API_KEY: 'test-gemini-key',
    ...env,
  };
  const handler = createRallyOnAIHandler({
    getEnv: (name) => values[name],
    fetchFn,
    rateLimiter,
  });
  return { handler, calls };
}

function post(body, headers = {}) {
  return new Request('https://example.supabase.co/functions/v1/rallyon-ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer good-token', ...headers },
    body: JSON.stringify(body),
  });
}

const CONCIERGE = {
  mode: 'concierge', message: 'Where can I watch the game?',
  marketId: 'dfw', marketName: 'DFW', city: 'Dallas',
  marketLatitude: 32.7767, marketLongitude: -96.797, marketRadius: 25, favoriteTeams: [],
};

test('unauthenticated requests are rejected with 401 before any provider call', async () => {
  const { handler, calls } = makeHandler();
  const res = await handler(new Request('https://example.supabase.co/functions/v1/rallyon-ai', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(CONCIERGE),
  }));
  assert.equal(res.status, 401);
  assert.equal(calls.length, 0);
});

test('missing provider configuration returns 503 without leaking detail', async () => {
  const { handler } = makeHandler({ env: { GEMINI_API_KEY: undefined } });
  const res = await handler(post(CONCIERGE));
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.match(body.error, /not configured/);
});

test('CORS preflight allows werallyon.com origins and echoes the exact origin', async () => {
  const { handler } = makeHandler();
  for (const origin of ['https://werallyon.com', 'https://www.werallyon.com', 'http://localhost:5173', 'http://localhost:3000']) {
    const res = await handler(new Request('https://example.supabase.co/functions/v1/rallyon-ai', {
      method: 'OPTIONS', headers: { Origin: origin },
    }));
    assert.equal(res.status, 200, origin);
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
  }
});

test('CORS rejects origins outside the allowlist with no allow header', async () => {
  const { handler, calls } = makeHandler();
  const preflight = await handler(new Request('https://example.supabase.co/functions/v1/rallyon-ai', {
    method: 'OPTIONS', headers: { Origin: 'https://evil.example.com' },
  }));
  assert.equal(preflight.status, 403);
  assert.equal(preflight.headers.get('access-control-allow-origin'), null);

  const res = await handler(post(CONCIERGE, { Origin: 'https://evil.example.com' }));
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.equal(calls.length, 0);
});

test('extra allowed origins come from env, https or localhost only', () => {
  const origins = allowedOrigins('https://preview.example.com, http://insecure.example.com, not a url, https://preview.example.com/path');
  assert.ok(origins.has('https://preview.example.com'));
  assert.ok(!origins.has('http://insecure.example.com'));
  assert.ok(!origins.has('https://preview.example.com/path'));
  assert.ok(origins.has('https://werallyon.com'));
});

test('non-owner venue marketing requests are rejected with 403', async () => {
  const { handler, calls } = makeHandler({ venueRows: [] });
  const res = await handler(post(
    { mode: 'venue_marketing', venueId: 'venue-1', objective: 'Promote game night' },
    { Origin: 'https://werallyon.com' },
  ));
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://werallyon.com');
  assert.ok(!calls.some((url) => url.includes('generativelanguage')));
});

test('verified owner gets drafts and unknown draft types are dropped', async () => {
  const model = {
    message: 'Plan',
    drafts: [
      { type: 'social_post', title: 'Game night', body: 'See you there' },
      { type: 'invented_type', title: 'Nope', body: 'Nope' },
    ],
  };
  const { handler } = makeHandler({ model });
  const res = await handler(post({ mode: 'venue_marketing', venueId: 'venue-1', objective: 'Promote game night' }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.drafts.length, 1);
  assert.equal(body.drafts[0].type, 'social_post');
});

test('rate limit returns 429 with Retry-After after the per-user limit', async () => {
  const { handler } = makeHandler({ rateLimiter: new RateLimiter(2, 60 * 60 * 1000) });
  assert.equal((await handler(post(CONCIERGE))).status, 200);
  assert.equal((await handler(post(CONCIERGE))).status, 200);
  const limited = await handler(post(CONCIERGE));
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  const body = await limited.json();
  assert.match(body.error, /rate limit/i);
  assert.ok(body.retry_after_seconds > 0);
});

test('rate limiter window resets after it expires', () => {
  const limiter = new RateLimiter(1, 1000);
  assert.equal(limiter.check('user:a', 0).allowed, true);
  assert.equal(limiter.check('user:a', 500).allowed, false);
  assert.equal(limiter.check('user:a', 1000).allowed, true);
  assert.equal(limiter.check('user:b', 500).allowed, true);
});

test('grounded filtering drops invented venues and unconfirmed game claims', async () => {
  const model = {
    message: 'Here are options',
    recommendations: [
      { venue_id: 'invented-venue', reason: 'Made up' },
      { venue_id: 'venue-1', game_id: 'invented-game', reason: 'Unconfirmed game claim' },
      { venue_id: 'venue-1', game_id: 'game-1', reason: 'Verified programming' },
      { venue_id: 'venue-1', reason: 'No game claim' },
    ],
  };
  const { handler } = makeHandler({ model });
  const res = await handler(post(CONCIERGE, { Origin: 'https://www.werallyon.com' }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.recommendations.length, 2);
  assert.equal(body.recommendations[0].venue_name, 'Verified Sports Bar');
  assert.equal(body.recommendations[0].game_label, 'Rockets at Mavericks');
  assert.equal(body.recommendations[1].game_id, undefined);
});

test('filterRecommendations caps output and tolerates malformed model output', () => {
  const context = { venues: [VENUE], upcoming_games: [GAME], verified_venue_game_programming: [PROGRAMMING] };
  const many = Array.from({ length: 9 }, () => ({ venue_id: 'venue-1', reason: 'x' }));
  assert.equal(filterRecommendations(many, context).length, 5);
  assert.deepEqual(filterRecommendations('not an array', context), []);
  assert.deepEqual(filterRecommendations(undefined, {}), []);
});
