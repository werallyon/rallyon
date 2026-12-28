import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getStoredGames, storedGamesFilter } from '../src/services/gameService.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const row = (id, startTime, status = 'UPCOMING') => ({
  id,
  league: 'NFL',
  sport: 'FOOTBALL',
  event_type: 'GAME',
  participants: [],
  home_team: { name: 'Home', abbrev: 'HOM', logo: '' },
  away_team: { name: 'Away', abbrev: 'AWY', logo: '' },
  start_time: startTime,
  status,
  live_details: null,
  broadcast_network: null,
  broadcast: null,
  venue_name: null,
  season: null,
  external_game_id: id,
  last_updated: null
});

// Fake PostgREST client whose server row cap is smaller than the requested
// page size, which is exactly how a capped API truncates an unbounded read.
function fakeClient(rows, serverCap, calls) {
  return {
    from(table) {
      const call = { table };
      calls.push(call);
      const query = {
        select(columns) { call.columns = columns; return query; },
        or(filter) { call.filter = filter; return query; },
        order(column) { (call.orders ??= []).push(column); return query; },
        range(from, to) {
          call.range = [from, to];
          const cappedTo = Math.min(to, from + serverCap - 1);
          return Promise.resolve({ data: rows.slice(from, cappedTo + 1), error: null });
        }
      };
      return query;
    }
  };
}

test('stored games are window-filtered server-side, including old live events', () => {
  const now = Date.parse('2026-12-28T18:00:00Z');
  const filter = storedGamesFilter(now);
  assert.match(filter, /^status\.in\.\(LIVE,HALFTIME\),and\(start_time\.gte\./);
  assert.ok(filter.includes(new Date(now - 24 * 60 * 60 * 1000).toISOString()));
  assert.ok(filter.includes(new Date(now + 8 * 24 * 60 * 60 * 1000).toISOString()));
});

test('stored games paginate past a server row cap without skipping rows', async () => {
  const now = Date.parse('2026-12-28T18:00:00Z');
  const rows = Array.from({ length: 7 }, (_, i) =>
    row(`game-${i}`, new Date(now + i * 60 * 60 * 1000).toISOString()));
  // An old live game and an old final game ride along in the server result;
  // only the live one survives the client relevance filter.
  rows.unshift(row('old-live', new Date(now - 72 * 60 * 60 * 1000).toISOString(), 'LIVE'));
  rows.push(row('old-final', new Date(now - 72 * 60 * 60 * 1000).toISOString(), 'FINAL'));

  const calls = [];
  const games = await getStoredGames(fakeClient(rows, 3, calls), now);

  assert.equal(games.length, 8);
  assert.equal(games[0].id, 'old-live');
  assert.ok(!games.some((game) => game.id === 'old-final'));
  // Offsets advance by rows actually returned (3), never by the requested
  // page size, and paging stops on the first empty page.
  assert.deepEqual(calls.map((call) => call.range[0]), [0, 3, 6, 9]);
  assert.ok(calls.every((call) => call.table === 'games' && call.filter === storedGamesFilter(now)));
  assert.ok(calls.every((call) => call.columns !== '*'));
});

test('demo sign-in is gated to explicit demo mode in UI and service', () => {
  for (const path of ['src/components/auth/WelcomeScreen.tsx', 'src/components/auth/SignInScreen.tsx']) {
    const source = read(path);
    assert.match(source, /import \{ isDemoMode \} from '\.\.\/\.\.\/config\/dataMode';/);
    assert.match(source, /\{isDemoMode && \([\s\S]*signInDemoUser\(\)/);
  }
  const authService = read('src/services/authService.ts');
  assert.match(authService, /if \(!isDemoMode\) return \{ success: false, error: 'Demo sign-in is disabled/);
});
