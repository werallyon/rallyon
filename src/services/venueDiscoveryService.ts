import type { Promotion, Venue, VenueGameProgramming } from '../types';

export interface Coordinates { latitude: number; longitude: number }
export interface VenueDiscoveryOptions {
  origin?: Coordinates;
  team?: string;
  gameId?: string;
  specialsOnly?: boolean;
  verifiedSpecialsOnly?: boolean;
  maxDistanceMiles?: number;
  now?: Date;
}
export interface VenueDiscoveryResult {
  venue: Venue;
  distanceMiles?: number;
  confirmedForGame: boolean;
  teamVerified: boolean;
  activePromotions: Promotion[];
  score: number;
  reasons: string[];
}

const EARTH_RADIUS_MILES = 3958.8;
const toRadians = (degrees: number) => degrees * Math.PI / 180;

export function distanceMiles(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isPromotionActive(promotion: Promotion, now = new Date()): boolean {
  return ['ACTIVE', 'SCHEDULED'].includes(promotion.status)
    && new Date(promotion.start_at).getTime() <= now.getTime()
    && new Date(promotion.end_at).getTime() > now.getTime();
}

export function isPromotionVerified(promotion: Promotion): boolean {
  if (promotion.source_type === 'VENUE_CONFIRMED') return true;
  return Boolean(promotion.verified_at && promotion.source_url);
}

function teamMatches(venue: Venue, team: string): boolean {
  const needle = team.trim().toLowerCase();
  if (!needle) return true;
  const affiliations = venue.venueTruth?.sports?.teamAffiliations ?? [];
  const fanBases = (venue.fanBases ?? []).map((fan) => typeof fan === 'string' ? fan : fan.team);
  return [...affiliations, ...fanBases].some((value) => value.toLowerCase().includes(needle));
}

export function discoverVenues(
  venues: Venue[],
  programming: VenueGameProgramming[],
  promotions: Promotion[],
  options: VenueDiscoveryOptions = {},
): VenueDiscoveryResult[] {
  const now = options.now ?? new Date();
  const results: VenueDiscoveryResult[] = [];

  for (const venue of venues) {
    const distance = options.origin
      ? distanceMiles(options.origin, { latitude: venue.latitude, longitude: venue.longitude })
      : undefined;
    if (distance !== undefined && options.maxDistanceMiles !== undefined && distance > options.maxDistanceMiles) continue;

    const confirmedForGame = Boolean(options.gameId && programming.some((row) =>
      row.venue_id === venue.id && row.game_id === options.gameId
      && (row.is_confirmed || row.status === 'CONFIRMED' || row.status === 'GAME_ON')));
    if (options.gameId && !confirmedForGame) continue;

    const teamVerified = options.team ? teamMatches(venue, options.team) : false;
    if (options.team && !teamVerified) continue;

    const activePromotions = promotions.filter((promotion) =>
      promotion.venue_id === venue.id && isPromotionActive(promotion, now)
      && (!options.verifiedSpecialsOnly || isPromotionVerified(promotion)));
    if (options.specialsOnly && activePromotions.length === 0) continue;

    const reasons: string[] = [];
    let score = 0;
    if (confirmedForGame) { score += 100; reasons.push('Confirmed showing this game'); }
    if (teamVerified) { score += 40; reasons.push(`Verified ${options.team} affiliation`); }
    if (activePromotions.length) {
      score += Math.min(30, activePromotions.length * 10);
      reasons.push(`${activePromotions.length} active special${activePromotions.length === 1 ? '' : 's'}`);
    }
    if (venue.claimed) { score += 10; reasons.push('Venue claimed'); }
    if (venue.venueTruthComplete) { score += 10; reasons.push('Complete venue profile'); }
    if (distance !== undefined) {
      score += Math.max(0, 30 - distance);
      reasons.push(`${distance.toFixed(1)} mi away`);
    }

    results.push({ venue, distanceMiles: distance, confirmedForGame, teamVerified, activePromotions, score, reasons });
  }

  return results.sort((a, b) =>
    b.score - a.score
    || (a.distanceMiles ?? Number.POSITIVE_INFINITY) - (b.distanceMiles ?? Number.POSITIVE_INFINITY)
    || a.venue.name.localeCompare(b.venue.name));
}

export function compareVenues(results: VenueDiscoveryResult[], limit = 3): VenueDiscoveryResult[] {
  return results.slice(0, Math.max(0, limit)).map((result) => ({
    ...result,
    reasons: [...result.reasons],
  }));
}
