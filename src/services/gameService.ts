import { SportsGame } from '../types';
import { supabase } from '../lib/supabaseClient';

const GAME_HISTORY_WINDOW_MS = 24 * 60 * 60 * 1000;
const GAME_LOOKAHEAD_WINDOW_MS = 8 * 24 * 60 * 60 * 1000;

const GAME_STATUS_PRIORITY: Record<SportsGame['status'], number> = {
  LIVE: 0,
  HALFTIME: 0,
  DELAYED: 1,
  UPCOMING: 2,
  FINAL: 3,
  POSTPONED: 4,
  CANCELLED: 5
};

function isRelevantGame(game: SportsGame, now: number): boolean {
  const startTime = Date.parse(game.startTime);
  if (!Number.isFinite(startTime)) return false;

  // Keep live events even when their scheduled start is older than the normal window.
  if (game.status === 'LIVE' || game.status === 'HALFTIME') return true;

  // ESPN syncs today's slate plus the next seven days. Retain yesterday's
  // late finishes, but keep older historical fixtures out of fan-facing lists.
  return startTime >= now - GAME_HISTORY_WINDOW_MS &&
    startTime <= now + GAME_LOOKAHEAD_WINDOW_MS;
}

function sortGamesForFanDisplay(a: SportsGame, b: SportsGame): number {
  const priorityDifference = GAME_STATUS_PRIORITY[a.status] - GAME_STATUS_PRIORITY[b.status];
  if (priorityDifference !== 0) return priorityDifference;

  const aStart = Date.parse(a.startTime);
  const bStart = Date.parse(b.startTime);

  // Most recently completed games should appear first within the final-score group.
  if (a.status === 'FINAL' && b.status === 'FINAL') return bStart - aStart;
  return aStart - bStart;
}

function mapGame(row: any): SportsGame {
  const participants = Array.isArray(row.participants) ? row.participants : [];
  const mapTeam = (team: any, participant: any) => ({
    ...(team ?? {}),
    name: team?.name ?? team?.displayName ?? participant?.name ?? participant?.displayName ?? 'Team not confirmed',
    abbrev: team?.abbrev ?? participant?.abbrev ?? '',
    logo: team?.logo ?? participant?.logo ?? '',
  });
  return {
    id: row.id,
    league: row.league,
    sport: row.sport ?? undefined,
    eventType: row.event_type ?? undefined,
    participants: participants.length ? participants : undefined,
    homeTeam: mapTeam(row.home_team, participants[0]),
    awayTeam: mapTeam(row.away_team, participants[1]),
    startTime: row.start_time,
    status: row.status,
    liveDetails: row.live_details ?? undefined,
    broadcastNetwork: row.broadcast_network ?? undefined,
    broadcast: row.broadcast ?? undefined,
    venueName: row.venue_name ?? undefined,
    season: row.season ?? undefined,
    externalGameId: row.external_game_id ?? undefined,
    lastUpdated: row.last_updated ?? undefined
  };
}

export const STORED_GAMES_PAGE_SIZE = 500;
const STORED_GAMES_MAX_ROWS = 10000;
const STORED_GAME_COLUMNS =
  'id,league,sport,event_type,participants,home_team,away_team,start_time,status,live_details,broadcast_network,broadcast,venue_name,season,external_game_id,last_updated';

/**
 * PostgREST filter matching isRelevantGame: the recent/upcoming window, plus
 * live events whose scheduled start may be older than the window. Filtering
 * server-side matters because games accumulate history indefinitely; an
 * unbounded oldest-first read is truncated by the API row cap and current
 * games silently disappear behind historical rows.
 */
export function storedGamesFilter(now: number): string {
  const windowStart = new Date(now - GAME_HISTORY_WINDOW_MS).toISOString();
  const windowEnd = new Date(now + GAME_LOOKAHEAD_WINDOW_MS).toISOString();
  return `status.in.(LIVE,HALFTIME),and(start_time.gte.${windowStart},start_time.lte.${windowEnd})`;
}

export async function getStoredGames(
  client: typeof supabase = supabase,
  now: number = Date.now()
): Promise<SportsGame[]> {
  if (!client) return [];
  const rows: any[] = [];
  // Page until an empty page, advancing by the rows actually returned: a
  // server row cap below the requested page size must neither be mistaken
  // for the end of the result set nor skip rows between pages.
  let offset = 0;
  while (offset < STORED_GAMES_MAX_ROWS) {
    const { data, error } = await client
      .from('games')
      .select(STORED_GAME_COLUMNS)
      .or(storedGamesFilter(now))
      .order('start_time')
      .order('id')
      .range(offset, offset + STORED_GAMES_PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    offset += data.length;
  }
  return rows
    .map(mapGame)
    .filter((game) => isRelevantGame(game, now))
    .sort(sortGamesForFanDisplay);
}

