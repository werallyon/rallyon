import {
  SportsGame,
  SportsLeague,
  SportsTeam,
  GameStatus,
  BroadcastIntelligence
} from '../../types';
import {
  ISportsDataProvider,
  SportsProviderStatus,
  SportsProviderConfig,
  GameScheduleFilter,
  GameSummaryData,
  GameOdds,
  ScoringPlay,
  TopPerformer
} from './types';
import { SEEDED_GAMES } from '../../data/seedData';
import { isDemoMode } from '../../config/dataMode';
import { TEAMS_DATABASE } from '../../data/teamsDatabase';

function flattenESPNEvents(events: any[]): any[] {
  return events.flatMap((event) => {
    const groupedCompetitions = (event?.groupings ?? []).flatMap((group: any) => group?.competitions ?? []);
    if (groupedCompetitions.length === 0) return [event];

    return groupedCompetitions.map((competition: any) => ({
      ...event,
      id: competition?.id ?? event.id,
      date: competition?.date ?? event.date,
      status: competition?.status ?? event.status,
      competitions: [competition],
    }));
  });
}

// ESPN Sport & League Endpoints Mapping
export const ESPN_LEAGUE_MAP: Record<
  SportsLeague,
  { sport: string; league: string; displayName: string }
> = {
  NFL: { sport: 'football', league: 'nfl', displayName: 'NFL' },
  NCAA_FB: { sport: 'football', league: 'college-football', displayName: 'NCAA Football' },
  NBA: { sport: 'basketball', league: 'nba', displayName: 'NBA' },
  NCAA_BB: { sport: 'basketball', league: 'mens-college-basketball', displayName: 'NCAA Men\'s Basketball' },
  WNBA: { sport: 'basketball', league: 'wnba', displayName: 'WNBA' },
  MLB: { sport: 'baseball', league: 'mlb', displayName: 'MLB' },
  NCAA_BASEBALL: { sport: 'baseball', league: 'college-baseball', displayName: 'NCAA Baseball' },
  WBC: { sport: 'baseball', league: 'world-baseball-classic', displayName: 'World Baseball Classic' },
  NHL: { sport: 'hockey', league: 'nhl', displayName: 'NHL' },
  MLS: { sport: 'soccer', league: 'usa.1', displayName: 'MLS' },
  EPL: { sport: 'soccer', league: 'eng.1', displayName: 'Premier League' },
  LALIGA: { sport: 'soccer', league: 'esp.1', displayName: 'LaLiga' },
  BUNDESLIGA: { sport: 'soccer', league: 'ger.1', displayName: 'Bundesliga' },
  SERIEA: { sport: 'soccer', league: 'ita.1', displayName: 'Serie A' },
  LIGUE1: { sport: 'soccer', league: 'fra.1', displayName: 'Ligue 1' },
  UCL: { sport: 'soccer', league: 'uefa.champions', displayName: 'UEFA Champions League' },
  UEL: { sport: 'soccer', league: 'uefa.europa', displayName: 'UEFA Europa League' },
  NWSL: { sport: 'soccer', league: 'usa.nwsl', displayName: 'NWSL' },
  ATP: { sport: 'tennis', league: 'atp', displayName: 'ATP Tennis' },
  WTA: { sport: 'tennis', league: 'wta', displayName: 'WTA Tennis' },
  UFC: { sport: 'mma', league: 'ufc', displayName: 'UFC / MMA' },
  PGA: { sport: 'golf', league: 'pga', displayName: 'PGA Tour' },
  LPGA: { sport: 'golf', league: 'lpga', displayName: 'LPGA Tour' },
  LIV: { sport: 'golf', league: 'liv', displayName: 'LIV Golf' },
  DP_WORLD: { sport: 'golf', league: 'eur', displayName: 'DP World Tour' },
  F1: { sport: 'racing', league: 'f1', displayName: 'Formula 1' },
  NASCAR: { sport: 'racing', league: 'nascar-premier', displayName: 'NASCAR Cup Series' },
  INDYCAR: { sport: 'racing', league: 'irl', displayName: 'IndyCar' },
  SOCCER: { sport: 'soccer', league: 'eng.1', displayName: 'Premier League' }
};

/**
 * ESPN Public Sports Data Provider
 * Connects to ESPN's public site endpoints without requiring an API key.
 * Features automated multi-sport aggregation, rich broadcast intelligence,
 * real-time situation extraction, and resilient fallback cascade.
 */
export class ESPNSportsDataProvider implements ISportsDataProvider {
  readonly id = 'espn-public-v2';
  readonly name = 'ESPN Public Sports Data Feeds';
  readonly type = 'ESPN_PUBLIC';
  readonly requiresApiKey = false;
  isConfigured = true;

  private baseUrl = 'https://site.api.espn.com/apis/site/v2/sports';
  private timeoutMs = 4000;
  private cache: Map<string, { data: SportsGame[]; timestamp: number; ttl: number }> = new Map();
  private summaryCache: Map<string, { data: GameSummaryData; timestamp: number }> = new Map();
  private lastSyncTime?: string;
  private lastError?: string;
  private lastLatencyMs?: number;
  private isUsingFallback = false;
  private activePendingRequests: Map<string, Promise<SportsGame[]>> = new Map();

  constructor(config?: Partial<SportsProviderConfig>) {
    if (config?.baseUrl) {
      this.baseUrl = config.baseUrl;
    }
    if (config?.timeoutMs) {
      this.timeoutMs = config.timeoutMs;
    }
  }

  configure(config: Partial<SportsProviderConfig>): void {
    if (config.baseUrl) this.baseUrl = config.baseUrl;
    if (config.timeoutMs) this.timeoutMs = config.timeoutMs;
    // Clear cache on config update
    this.cache.clear();
    this.summaryCache.clear();
  }

  getStatus(): SportsProviderStatus {
    const totalCached = Array.from(this.cache.values()).reduce(
      (acc, entry) => acc + entry.data.length,
      0
    );

    return {
      providerId: this.id,
      name: this.name,
      type: this.type,
      isConfigured: this.isConfigured,
      requiresApiKey: this.requiresApiKey,
      mode: this.isUsingFallback ? (isDemoMode ? 'DEMO_FALLBACK' : 'UNAVAILABLE') : 'LIVE_FEED',
      activeEndpoints: Object.entries(ESPN_LEAGUE_MAP).map(
        ([l, conf]) => `${conf.displayName} (${conf.sport}/${conf.league})`
      ),
      lastSync: this.lastSyncTime || new Date().toISOString(),
      error: this.lastError,
      latencyMs: this.lastLatencyMs,
      cachedGamesCount: totalCached
    };
  }

  async getLeagues(): Promise<SportsLeague[]> {
    return [
      'NFL',
      'NCAA_FB',
      'NBA',
      'NCAA_BB',
      'WNBA',
      'MLB',
      'NCAA_BASEBALL',
      'WBC',
      'NHL',
      'MLS',
      'EPL',
      'LALIGA',
      'BUNDESLIGA',
      'SERIEA',
      'LIGUE1',
      'UCL',
      'UEL',
      'NWSL',
      'ATP',
      'WTA',
      'UFC',
      'PGA',
      'LPGA',
      'LIV',
      'DP_WORLD',
      'F1',
      'NASCAR',
      'INDYCAR',
      'SOCCER'
    ];
  }

  /**
   * Health check and latency benchmark against live ESPN endpoints
   */
  async testConnection(): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const start = performance.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      const res = await fetch(`${this.baseUrl}/baseball/mlb/scoreboard`, {
        signal: controller.signal
      });
      clearTimeout(timeout);
      const latencyMs = Math.round(performance.now() - start);
      this.lastLatencyMs = latencyMs;

      if (res.ok) {
        this.lastError = undefined;
        this.isUsingFallback = false;
        return {
          success: true,
          latencyMs,
          message: `ESPN Public Endpoints reachable (${latencyMs}ms). Scoreboards responding.`
        };
      } else {
        this.lastError = `HTTP ${res.status}: ${res.statusText}`;
        return {
          success: false,
          latencyMs,
          message: `ESPN responded with status ${res.status}`
        };
      }
    } catch (err: any) {
      const latencyMs = Math.round(performance.now() - start);
      this.lastLatencyMs = latencyMs;
      this.lastError = err.message || 'Connection failed';
      return {
        success: false,
        latencyMs,
        message: `ESPN endpoint test failed: ${err.message || 'Network error'}`
      };
    }
  }

  /**
   * Extracts game situation string (down/distance, baseball counts, etc.)
   */
  private extractSituationText(event: any, league: SportsLeague): string | undefined {
    const comp = event.competitions?.[0];
    const sit = comp?.situation;
    if (!sit) return undefined;

    if (league === 'NFL' || league === 'NCAA_FB') {
      const down = sit.down;
      const dist = sit.distance;
      const yardline = sit.possessionText;
      if (down && dist) {
        const downStr =
          down === 1 ? '1st' : down === 2 ? '2nd' : down === 3 ? '3rd' : `${down}th`;
        return `${downStr} & ${dist === 0 ? 'Goal' : dist}${yardline ? ` at ${yardline}` : ''}`;
      }
    }

    if (league === 'MLB') {
      const balls = sit.balls ?? 0;
      const strikes = sit.strikes ?? 0;
      const outs = sit.outs ?? 0;
      const onBase: string[] = [];
      if (sit.onFirst) onBase.push('1st');
      if (sit.onSecond) onBase.push('2nd');
      if (sit.onThird) onBase.push('3rd');

      const baseText = onBase.length > 0 ? ` • Runners on ${onBase.join(', ')}` : '';
      return `${balls}-${strikes} Count • ${outs} ${outs === 1 ? 'Out' : 'Outs'}${baseText}`;
    }

    if (league === 'NBA' || league === 'NCAA_BB') {
      if (sit.bonus) return 'Bonus in effect';
    }

    return undefined;
  }

  /**
   * Normalizes raw ESPN JSON event to RallyOn SportsGame format
   */
  private normalizeESPNEvent(event: any, league: SportsLeague): SportsGame | null {
    try {
      const competition = event.competitions?.[0];
      const eventDate = event?.date;
      if (!competition || !event?.id || !eventDate || !Number.isFinite(Date.parse(eventDate))) return null;

      const competitors: any[] = competition.competitors || [];
      const homeComp = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
      const awayComp = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];

      if (!homeComp || !awayComp) return null;

      // Extract ranking if present (e.g. AP Top 25)
      const homeRank = homeComp.curatedRank?.current;
      const awayRank = awayComp.curatedRank?.current;

      const homeRankPrefix = homeRank && homeRank <= 25 ? `#${homeRank} ` : '';
      const awayRankPrefix = awayRank && awayRank <= 25 ? `#${awayRank} ` : '';

      const homeNameRaw = homeComp.team?.displayName || homeComp.team?.name || homeComp.athlete?.displayName || homeComp.athlete?.fullName;
      const awayNameRaw = awayComp.team?.displayName || awayComp.team?.name || awayComp.athlete?.displayName || awayComp.athlete?.fullName;
      if (typeof homeNameRaw !== 'string' || !homeNameRaw.trim() ||
          typeof awayNameRaw !== 'string' || !awayNameRaw.trim()) return null;
      const homeName = `${homeRankPrefix}${homeNameRaw.trim()}`;
      const awayName = `${awayRankPrefix}${awayNameRaw.trim()}`;

      // Check for matching team in database to enrich colors/fallbacks
      const homeAbbrev = homeComp.team?.abbreviation || homeComp.athlete?.shortName || homeComp.athlete?.displayName?.slice(0, 3).toUpperCase() || '';
      const awayAbbrev = awayComp.team?.abbreviation || awayComp.athlete?.shortName || awayComp.athlete?.displayName?.slice(0, 3).toUpperCase() || '';

      const matchedHome = TEAMS_DATABASE.find(
        (t) =>
          (homeAbbrev && t.abbrev.toLowerCase() === homeAbbrev.toLowerCase()) ||
          (t.name && homeName.toLowerCase().includes(t.name.toLowerCase()))
      );

      const matchedAway = TEAMS_DATABASE.find(
        (t) =>
          (awayAbbrev && t.abbrev.toLowerCase() === awayAbbrev.toLowerCase()) ||
          (t.name && awayName.toLowerCase().includes(t.name.toLowerCase()))
      );

      const homeTeam: SportsTeam = {
        name: homeName,
        abbrev: homeAbbrev || matchedHome?.abbrev || '',
        logo:
          homeComp.team?.logo ||
          homeComp.athlete?.headshot?.href ||
          matchedHome?.logo || '',
        record: homeComp.records?.[0]?.summary || '',
        color: homeComp.team?.color ? `#${homeComp.team.color}` : (matchedHome?.color || '#2563eb')
      };

      const awayTeam: SportsTeam = {
        name: awayName,
        abbrev: awayAbbrev || matchedAway?.abbrev || '',
        logo:
          awayComp.team?.logo ||
          awayComp.athlete?.headshot?.href ||
          matchedAway?.logo || '',
        record: awayComp.records?.[0]?.summary || '',
        color: awayComp.team?.color ? `#${awayComp.team.color}` : (matchedAway?.color || '#dc2626')
      };

      // Game status mapping
      const espnState = event.status?.type?.state; // 'in', 'pre', 'post'
      const statusName = event.status?.type?.name || '';
      const statusDesc = event.status?.type?.description || '';

      let status: GameStatus = 'UPCOMING';
      if (espnState === 'in') {
        if (
          statusName.includes('HALFTIME') ||
          statusDesc.toLowerCase() === 'halftime' ||
          statusName.includes('END_PERIOD')
        ) {
          status = 'HALFTIME';
        } else {
          status = 'LIVE';
        }
      } else if (espnState === 'post') {
        status = 'FINAL';
      } else if (statusName.includes('POSTPONED')) {
        status = 'POSTPONED';
      } else if (statusName.includes('CANCELLED')) {
        status = 'CANCELLED';
      } else if (statusName.includes('DELAYED')) {
        status = 'DELAYED';
      }

      // Broadcast data is optional in ESPN scoreboard responses. Never invent a
      // default network or infer a streaming subscription from a linear TV brand.
      const broadcastEntries: any[] = Array.isArray(competition.broadcasts)
        ? competition.broadcasts
        : [];
      const broadcastNames = broadcastEntries
        .flatMap((entry) => Array.isArray(entry?.names) ? entry.names : [])
        .filter((name: unknown): name is string => typeof name === 'string' && name.trim().length > 0)
        .map((name: string) => name.trim());
      const rawBroadcast = [...new Set(broadcastNames)].join(', ');
      const normalizedNames = broadcastNames.map((name) => name.toUpperCase());
      const explicitMarket = broadcastEntries
        .map((entry) => typeof entry?.market === 'string' ? entry.market.trim() : '')
        .find(Boolean);

      let broadcastType: BroadcastIntelligence['broadcastType'] = 'UNKNOWN';
      if (normalizedNames.some((name) => ['ABC', 'CBS', 'FOX', 'NBC'].includes(name))) {
        broadcastType = 'NATIONAL_OTA';
      } else if (normalizedNames.some((name) =>
        ['ESPN+', 'PEACOCK', 'PRIME VIDEO', 'APPLE TV+', 'MAX', 'PARAMOUNT+'].includes(name)
      )) {
        broadcastType = 'STREAMING_EXCLUSIVE';
      } else if (normalizedNames.some((name) =>
        ['BALLY SPORTS', 'FANDUEL SPORTS NETWORK', 'YES NETWORK', 'NESN', 'MARQUEE SPORTS NETWORK', 'ROOT SPORTS', 'MASN'].includes(name)
      )) {
        broadcastType = 'REGIONAL';
      } else if (normalizedNames.some((name) =>
        ['ESPN', 'ESPN2', 'ESPNU', 'ESPN NEWS', 'FS1', 'FS2', 'TNT', 'TBS', 'TRUTV', 'SEC NETWORK', 'ACC NETWORK', 'BIG TEN NETWORK', 'NBA TV', 'MLB NETWORK', 'NHL NETWORK', 'GOLF CHANNEL', 'CBS SPORTS NETWORK', 'NFL NETWORK'].includes(name)
      )) {
        broadcastType = 'CABLE';
      }

      const broadcast: BroadcastIntelligence | undefined = rawBroadcast
        ? {
            network: rawBroadcast,
            broadcastType,
            regionalAvailability: explicitMarket || undefined,
            streamingAvailability: normalizedNames.filter((name) =>
              ['ESPN+', 'PEACOCK', 'PRIME VIDEO', 'APPLE TV+', 'MAX', 'PARAMOUNT+'].includes(name)
            ),
            externalProvider: 'ESPN Public Feeds',
            lastVerified: new Date().toISOString()
          }
        : undefined;

      const situation = this.extractSituationText(event, league);

      // Score parsing
      const homeScore = parseInt(homeComp.score || '0', 10);
      const awayScore = parseInt(awayComp.score || '0', 10);

      // Odds extraction if present in ESPN data
      const rawOdds = competition.odds?.[0];
      const oddsNote = rawOdds?.details
        ? `${rawOdds.details}${rawOdds.overUnder ? ` • O/U ${rawOdds.overUnder}` : ''}`
        : undefined;

      const venueName = competition.venue?.fullName
        ? `${competition.venue.fullName}${competition.venue.address?.city ? ` (${competition.venue.address.city})` : ''}`
        : undefined;

      const isLiveGame = status === 'LIVE' || status === 'HALFTIME';
      const isFinalGame = status === 'FINAL';

      const displayClock =
        isLiveGame && event.status?.displayClock && event.status?.displayClock !== '0:00'
          ? event.status.displayClock
          : '';

      const periodText = isFinalGame
        ? 'Final'
        : event.status?.type?.shortDetail || (isLiveGame ? 'Live' : 'Upcoming');

      return {
        id: `espn_${event.id}`,
        externalGameId: event.id,
        league,
        homeTeam,
        awayTeam,
        startTime: eventDate,
        status,
        venueName,
        broadcastNetwork: rawBroadcast || undefined,
        broadcast,
        liveDetails: {
          currentScore: {
            home: isNaN(homeScore) ? 0 : homeScore,
            away: isNaN(awayScore) ? 0 : awayScore
          },
          period: periodText,
          clock: displayClock,
          headline: oddsNote || event.status?.type?.detail || undefined,
          situation
        },
        participants: competitors.map((competitor: any) => ({
          name: competitor.team?.displayName || competitor.team?.name || competitor.athlete?.displayName || competitor.athlete?.fullName || 'Participant',
          abbrev: competitor.team?.abbreviation || competitor.athlete?.shortName || '',
          logo: competitor.team?.logo || competitor.athlete?.headshot?.href || '',
          score: competitor.score ?? null,
          winner: competitor.winner ?? null
        })),
        lastUpdated: new Date().toISOString()
      };
    } catch {
      return null;
    }
  }

  /**
   * Fetches scoreboard games for a specific league from ESPN
   */
  private async fetchLeagueScoreboard(
    league: SportsLeague,
    date?: string
  ): Promise<SportsGame[]> {
    const mapping = ESPN_LEAGUE_MAP[league];
    if (!mapping) return [];

    let url = `${this.baseUrl}/${mapping.sport}/${mapping.league}/scoreboard`;
    if (date) {
      url += `?dates=${date}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`ESPN returned status ${res.status}`);
      }

      const json = await res.json();
      const events: any[] = flattenESPNEvents(json.events || []);

      const parsedGames = events
        .map((event) => this.normalizeESPNEvent(event, league))
        .filter((g): g is SportsGame => g !== null);

      return parsedGames;
    } catch (err: any) {
      clearTimeout(timeout);
      throw err;
    }
  }

  /**
   * Primary getGames endpoint with caching and explicit demo-only fallback
   */
  async getGames(filter?: GameScheduleFilter): Promise<SportsGame[]> {
    const cacheKey = `${filter?.league || 'ALL'}_${filter?.status || 'ALL'}_${filter?.date || 'TODAY'}`;
    const cached = this.cache.get(cacheKey);

    // Dynamic TTL: live games get 25s TTL; static schedules get 5 mins
    const now = Date.now();
    if (cached && now - cached.timestamp < cached.ttl) {
      return cached.data;
    }

    // Deduplicate in-flight promises to avoid request stampedes
    if (this.activePendingRequests.has(cacheKey)) {
      return this.activePendingRequests.get(cacheKey)!;
    }

    const fetchPromise = (async () => {
      try {
        let allGames: SportsGame[] = [];
        let providerErrors: string[] = [];

        if (filter?.league) {
          // Single league request
          allGames = await this.fetchLeagueScoreboard(filter.league, filter.date);
        } else {
          // Multi-league concurrent aggregation
          // Focus on active high-demand sports
          const targetLeagues: SportsLeague[] = [
            'NFL',
            'NCAA_FB',
            'NBA',
            'NCAA_BB',
            'WNBA',
            'MLB',
            'NCAA_BASEBALL',
            'WBC',
            'NHL',
            'MLS',
            'EPL',
            'LALIGA',
            'BUNDESLIGA',
            'SERIEA',
            'LIGUE1',
            'UCL',
            'UEL',
            'NWSL',
            'ATP',
            'WTA',
            'UFC',
            'PGA',
            'LPGA',
            'LIV',
            'DP_WORLD',
            'F1',
            'NASCAR',
            'INDYCAR'
          ];

          const settleResults = await Promise.allSettled(
            targetLeagues.map((l) => this.fetchLeagueScoreboard(l, filter?.date))
          );

          const failures: string[] = [];
          settleResults.forEach((res, index) => {
            if (res.status === 'fulfilled') allGames.push(...res.value);
            else failures.push(`${targetLeagues[index]}: ${String(res.reason)}`);
          });
          providerErrors = failures;
        }

        if (allGames.length > 0) {
          this.isUsingFallback = false;
          this.lastSyncTime = new Date().toISOString();
          this.lastError = providerErrors.length ? providerErrors.join('; ') : undefined;

          // Filter by status if requested
          if (filter?.status) {
            allGames = allGames.filter((g) => g.status === filter.status);
          }

          // Sort games: LIVE games first, then upcoming chronologically, then final
          allGames.sort((a, b) => {
            if (a.status === 'LIVE' && b.status !== 'LIVE') return -1;
            if (b.status === 'LIVE' && a.status !== 'LIVE') return 1;
            if (a.status === 'HALFTIME' && b.status !== 'HALFTIME') return -1;
            if (b.status === 'HALFTIME' && a.status !== 'HALFTIME') return 1;
            return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
          });

          // Determine cache TTL: shorter if games are actively live
          const hasLive = allGames.some((g) => g.status === 'LIVE' || g.status === 'HALFTIME');
          const ttl = hasLive ? 25000 : 180000;

          this.cache.set(cacheKey, { data: allGames, timestamp: now, ttl });
          return allGames;
        }
        this.isUsingFallback = true;
        if (!this.lastError) this.lastError = 'ESPN returned no games for the requested schedule.';
      } catch (err: any) {
        this.lastError = err.message || 'ESPN fetch failed';
        this.isUsingFallback = true;
      }

      // Seeded fixtures are available only when demo mode is explicitly enabled.
      if (isDemoMode) {
        let demoGames = [...SEEDED_GAMES];
        if (filter?.league) demoGames = demoGames.filter((g) => g.league === filter.league);
        if (filter?.status) demoGames = demoGames.filter((g) => g.status === filter.status);
        this.cache.set(cacheKey, { data: demoGames, timestamp: now, ttl: 45000 });
        return demoGames;
      }

      if (!this.lastError) this.lastError = 'ESPN returned no games for the requested schedule.';
      this.isUsingFallback = true;
      this.cache.set(cacheKey, { data: [], timestamp: now, ttl: 45000 });
      return [];
    })();

    this.activePendingRequests.set(cacheKey, fetchPromise);

    try {
      const result = await fetchPromise;
      return result;
    } finally {
      this.activePendingRequests.delete(cacheKey);
    }
  }

  async getGameById(gameId: string): Promise<SportsGame | null> {
    const cleanId = gameId.replace(/^espn_/, '');
    const games = await this.getGames();
    const found = games.find((g) => g.id === gameId || g.externalGameId === cleanId);
    if (found) return found;

    // Search across all leagues if not in current general feed
    for (const league of await this.getLeagues()) {
      const leagueGames = await this.getGames({ league });
      const match = leagueGames.find((g) => g.id === gameId || g.externalGameId === cleanId);
      if (match) return match;
    }
    return null;
  }

  /**
   * Fetches deep ESPN event summary (box score, odds, win prob, scoring plays)
   */
  async getGameSummary(gameId: string, league?: SportsLeague): Promise<GameSummaryData | null> {
    const cleanId = gameId.replace(/^espn_/, '');
    const cacheKey = `summary_${cleanId}`;
    const cached = this.summaryCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < 30000) {
      return cached.data;
    }

    // Identify league if not passed
    let targetLeague = league;
    if (!targetLeague) {
      const game = await this.getGameById(gameId);
      if (game) targetLeague = game.league;
    }

    if (!targetLeague || !ESPN_LEAGUE_MAP[targetLeague]) {
      return null;
    }

    const mapping = ESPN_LEAGUE_MAP[targetLeague];
    const url = `${this.baseUrl}/${mapping.sport}/${mapping.league}/summary?event=${cleanId}`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = await res.json();

      // Extract situation & drive info
      const sit = json.situation;
      let situationText: string | undefined;
      let downDistanceText: string | undefined;
      let redZone: boolean | undefined;

      if (sit?.down && sit?.distance) {
        downDistanceText = `${sit.down === 1 ? '1st' : sit.down === 2 ? '2nd' : sit.down === 3 ? '3rd' : `${sit.down}th`} & ${sit.distance === 0 ? 'Goal' : sit.distance}`;
        situationText = `${downDistanceText} at ${sit.possessionText || ''}`;
        redZone = sit.isRedZone || (sit.yardLine !== undefined && sit.yardLine <= 20);
      }

      // Baseball specifics
      let baseballSituation = undefined;
      if (targetLeague === 'MLB' && sit) {
        baseballSituation = {
          balls: sit.balls || 0,
          strikes: sit.strikes || 0,
          outs: sit.outs || 0,
          onFirst: !!sit.onFirst,
          onSecond: !!sit.onSecond,
          onThird: !!sit.onThird
        };
      }

      // Win probability
      let winProbability = undefined;
      if (json.winProbability && json.winProbability.length > 0) {
        const latest = json.winProbability[json.winProbability.length - 1];
        const homeProb = Math.round(latest.homeWinPercentage * 100);
        winProbability = {
          home: homeProb,
          away: 100 - homeProb
        };
      }

      // Odds
      let odds: GameOdds | undefined;
      const pickcenter = json.pickcenter?.[0];
      if (pickcenter) {
        odds = {
          details: pickcenter.details,
          overUnder: pickcenter.overUnder,
          spread: pickcenter.spread,
          favorite: pickcenter.favorite?.displayName,
          provider: pickcenter.provider?.name || 'ESPN BET'
        };
      }

      // Scoring plays
      const scoringPlays: ScoringPlay[] = (json.scoringPlays || []).slice(-5).map((sp: any) => ({
        id: sp.id || String(Math.random()),
        period: sp.period?.shortDetail || 'Qtr',
        clock: sp.clock?.displayValue || '',
        team: sp.team?.abbreviation || 'Score',
        scoreHome: sp.homeScore || 0,
        scoreAway: sp.awayScore || 0,
        description: sp.text || 'Scoring play'
      }));

      // Top performers / leaders
      const topPerformers: TopPerformer[] = [];
      if (json.leaders) {
        for (const category of json.leaders.slice(0, 2)) {
          const leader = category.leaders?.[0];
          if (leader) {
            topPerformers.push({
              name: leader.athlete?.displayName || 'Key Performer',
              team: leader.team?.abbreviation || '',
              position: leader.athlete?.position?.abbreviation,
              headshot: leader.athlete?.headshot?.href,
              statLine: `${category.displayName}: ${leader.displayValue}`
            });
          }
        }
      }

      const summaryData: GameSummaryData = {
        gameId,
        league: targetLeague,
        venue: json.gameInfo?.venue
          ? {
              name: json.gameInfo.venue.fullName,
              city: json.gameInfo.venue.address?.city,
              state: json.gameInfo.venue.address?.state,
              indoor: json.gameInfo.venue.indoor,
              capacity: json.gameInfo.venue.capacity
            }
          : undefined,
        odds,
        situationText,
        downDistanceText,
        redZone,
        baseballSituation,
        scoringPlays,
        topPerformers,
        winProbability,
        attendance: json.gameInfo?.attendance,
        lastUpdated: new Date().toISOString()
      };

      this.summaryCache.set(cacheKey, { data: summaryData, timestamp: Date.now() });
      return summaryData;
    } catch {
      return null;
    }
  }

  async getBroadcastForGame(gameId: string): Promise<BroadcastIntelligence | null> {
    const game = await this.getGameById(gameId);
    return game?.broadcast || null;
  }
}
