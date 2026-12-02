import React, { useState, useMemo, useEffect } from 'react';
import {
  MapPin,
  Crosshair,
  Layers,
  Filter,
  Tv,
  Users,
  Flame,
  Volume2,
  TrendingUp,
  X,
  ChevronRight,
  Bookmark,
  Compass,
  Sparkles
} from 'lucide-react';
import {
  Venue,
  VenueLiveState,
  UserIntent,
  SportsGame,
  VenueGame,
  Presence,
  RallyMatchResult
} from '../types';
import { INTENT_CONFIGS } from '../data/seedData';

interface MapScreenProps {
  venues: Venue[];
  liveStates: Record<string, VenueLiveState>;
  matchResults: RallyMatchResult[];
  games: SportsGame[];
  selectedGame: SportsGame | null;
  onSelectGame: (game: SportsGame | null) => void;
  currentIntent: UserIntent;
  onSelectIntent: (intent: UserIntent) => void;
  venueGames: VenueGame[];
  presences: Presence[];
  savedVenueIds: string[];
  onToggleSave: (venueId: string) => void;
  onSelectVenue: (venue: Venue) => void;
}

type MarkerCategory = 'ALL' | 'ACTIVE' | 'FRIENDS' | 'TRENDING' | 'GAME_ON';

const hasValidMapCoordinates = (venue: Venue): boolean =>
  Number.isFinite(venue.latitude) &&
  Number.isFinite(venue.longitude) &&
  venue.latitude >= -90 &&
  venue.latitude <= 90 &&
  venue.longitude >= -180 &&
  venue.longitude <= 180;

export const MapScreen: React.FC<MapScreenProps> = ({
  venues,
  liveStates,
  matchResults,
  games,
  selectedGame,
  onSelectGame,
  currentIntent,
  onSelectIntent,
  venueGames,
  presences,
  savedVenueIds,
  onToggleSave,
  onSelectVenue
}) => {
  const [selectedMarkerVenue, setSelectedMarkerVenue] = useState<Venue | null>(() => venues.find(hasValidMapCoordinates) || null);
  const [markerCategory, setMarkerCategory] = useState<MarkerCategory>('ALL');
  const [zoomLevel, setZoomLevel] = useState(1);

  // Keep the selected venue valid when a market loads or its venue list changes.
  useEffect(() => {
    setSelectedMarkerVenue((current) => {
      if (current) {
        const refreshed = venues.find((venue) => venue.id === current.id && hasValidMapCoordinates(venue));
        if (refreshed) return refreshed;
      }
      return venues.find(hasValidMapCoordinates) || null;
    });
  }, [venues]);

  // Only geographically valid WGS84 coordinates can be positioned on this canvas.
  // Finite but out-of-range values (for example, swapped or corrupted lat/lon)
  // must not distort market bounds or be rendered as real venue locations.
  const locatedVenues = useMemo(() => venues.filter(hasValidMapCoordinates), [venues]);

  // Project the venues actually supplied by the active market, regardless of city.
  const bounds = useMemo(() => {
    const located = locatedVenues;
    if (located.length === 0) {
      return { minLat: -0.01, maxLat: 0.01, minLon: -0.01, maxLon: 0.01 };
    }

    const latitudes = located.map((venue) => venue.latitude);
    const longitudes = located.map((venue) => venue.longitude);
    const rawMinLat = Math.min(...latitudes);
    const rawMaxLat = Math.max(...latitudes);
    const rawMinLon = Math.min(...longitudes);
    const rawMaxLon = Math.max(...longitudes);
    const latPadding = Math.max(0.01, (rawMaxLat - rawMinLat) * 0.15);
    const lonPadding = Math.max(0.01, (rawMaxLon - rawMinLon) * 0.15);

    return {
      minLat: rawMinLat - latPadding,
      maxLat: rawMaxLat + latPadding,
      minLon: rawMinLon - lonPadding,
      maxLon: rawMaxLon + lonPadding
    };
  }, [locatedVenues]);

  const marketLabel = useMemo(() => {
    const cities = [...new Set(venues.map((venue) =>
      [venue.city, venue.state].filter(Boolean).join(', ')
    ).filter(Boolean))];
    if (cities.length === 1) return cities[0];
    return cities.length > 1 ? 'Nearby markets' : 'Your market';
  }, [venues]);

  const centralVenue = useMemo(() => {
    if (locatedVenues.length === 0) return null;
    const centerLat = (bounds.minLat + bounds.maxLat) / 2;
    const centerLon = (bounds.minLon + bounds.maxLon) / 2;
    return locatedVenues.reduce((closest, venue) => {
      const currentDistance = Math.hypot(venue.latitude - centerLat, venue.longitude - centerLon);
      const closestDistance = Math.hypot(closest.latitude - centerLat, closest.longitude - centerLon);
      return currentDistance < closestDistance ? venue : closest;
    }, locatedVenues[0]);
  }, [locatedVenues, bounds]);

  // Determine marker state
  const getMarkerStatus = (venue: Venue) => {
    const live = liveStates[venue.id];
    const friends = presences.filter((p) => p.venueId === venue.id);
    const hasGameOn = venueGames.some(
      (vg) => vg.venueId === venue.id && vg.verificationStatus === 'GAME_ON'
    );

    if (friends.length > 0) {
      return {
        type: 'FRIENDS',
        color: 'bg-blue-500 text-white ring-4 ring-blue-500/30',
        label: 'Friends Inside',
        icon: Users
      };
    }
    if (live && live.trendingVelocity >= 25) {
      return {
        type: 'TRENDING',
        color: 'bg-purple-600 text-white ring-4 ring-purple-500/30',
        label: 'Trending Velocity',
        icon: TrendingUp
      };
    }
    if (hasGameOn) {
      return {
        type: 'GAME_ON',
        color: 'bg-amber-400 text-black ring-4 ring-amber-400/30',
        label: 'GAME ON Verified',
        icon: Flame
      };
    }
    if (live && live.crowd >= 75) {
      return {
        type: 'ACTIVE',
        color: 'bg-emerald-500 text-black ring-4 ring-emerald-500/30',
        label: 'Active Crowds',
        icon: Flame
      };
    }
    return {
      type: 'LOW_ACTIVITY',
      color: 'bg-neutral-700 text-neutral-300 ring-2 ring-neutral-600',
      label: 'Chill / Steady',
      icon: MapPin
    };
  };

  // Filter venues on map
  const visibleVenues = useMemo(() => {
    return locatedVenues.filter((venue) => {
      const markerStatus = getMarkerStatus(venue);
      if (markerCategory === 'ALL') return true;
      if (markerCategory === 'FRIENDS') return markerStatus.type === 'FRIENDS';
      if (markerCategory === 'TRENDING') return markerStatus.type === 'TRENDING';
      if (markerCategory === 'GAME_ON') return markerStatus.type === 'GAME_ON';
      if (markerCategory === 'ACTIVE') return markerStatus.type === 'ACTIVE';
      return true;
    });
  }, [locatedVenues, markerCategory, liveStates, presences, venueGames]);

  const selectedVenueMatch = selectedMarkerVenue
    ? matchResults.find((m) => m.venueId === selectedMarkerVenue.id)
    : null;

  const selectedVenueLive = selectedMarkerVenue ? liveStates[selectedMarkerVenue.id] : null;
  const isSaved = selectedMarkerVenue ? savedVenueIds.includes(selectedMarkerVenue.id) : false;
  const googleMapsEmbedUrl = selectedMarkerVenue
    ? `https://www.google.com/maps?q=${selectedMarkerVenue.latitude},${selectedMarkerVenue.longitude}&z=14&output=embed`
    : null;

  return (
    <div className="relative flex flex-col h-[calc(100vh-140px)] pb-12 animate-fadeIn overflow-hidden rounded-2xl border border-neutral-800">
      {/* Map Control / Filter Header Bar */}
      <div className="absolute top-2 left-2 right-2 z-20 space-y-2">
        {/* Game Filter / Intent Quick Pill */}
        <div className="flex items-center justify-between bg-neutral-950/90 backdrop-blur-md p-2 rounded-xl border border-neutral-800 shadow-xl text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 pl-1">
              Filter:
            </span>
            {(['ALL', 'GAME_ON', 'FRIENDS', 'TRENDING', 'ACTIVE'] as MarkerCategory[]).map((cat) => (
              <button
                key={cat}
                onClick={() => setMarkerCategory(cat)}
                className={`px-2 py-1 rounded-lg font-bold text-[10px] uppercase tracking-wider transition-all whitespace-nowrap ${
                  markerCategory === cat
                    ? 'bg-amber-500 text-black shadow-md'
                    : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200 border border-neutral-800'
                }`}
              >
                {cat === 'ALL'
                  ? 'All Venues'
                  : cat === 'GAME_ON'
                  ? '🟡 Game On'
                  : cat === 'FRIENDS'
                  ? '🔵 Friends'
                  : cat === 'TRENDING'
                  ? '🟣 Trending'
                  : '🟢 Active'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Google Maps centered on the currently selected, coordinate-verified venue. */}
      <div className="relative w-full h-full min-h-[420px] bg-[#0a0f18] overflow-hidden">
        {googleMapsEmbedUrl ? (
          <iframe
            key={googleMapsEmbedUrl}
            title={`Google Map showing ${selectedMarkerVenue?.name || marketLabel}`}
            src={googleMapsEmbedUrl}
            className="absolute inset-0 w-full h-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-neutral-400">
            No venues with valid map coordinates are available in {marketLabel}.
          </div>
        )}

        {/* Venue selector stays separate from Google's map layer; selecting a venue recenters the map. */}
        <div className="absolute top-16 left-2 right-2 z-10 flex gap-2 overflow-x-auto pb-2 scrollbar-none">
          {visibleVenues.map((venue) => {
            const status = getMarkerStatus(venue);
            const match = matchResults.find((item) => item.venueId === venue.id);
            const isSelected = selectedMarkerVenue?.id === venue.id;
            return (
              <button
                key={venue.id}
                type="button"
                onClick={() => setSelectedMarkerVenue(venue)}
                aria-pressed={isSelected}
                title={`${venue.name} · ${status.label}`}
                className={`shrink-0 rounded-xl border px-3 py-2 text-left shadow-lg backdrop-blur-md transition-colors ${
                  isSelected
                    ? 'border-amber-400 bg-neutral-950/95 text-white'
                    : 'border-neutral-700 bg-neutral-950/85 text-neutral-300'
                }`}
              >
                <span className="block max-w-[180px] truncate text-[11px] font-bold">{venue.name}</span>
                <span className="block text-[9px] text-neutral-400">
                  {match ? `Rally ${match.score}%` : status.label}
                </span>
              </button>
            );
          })}
          {visibleVenues.length === 0 && (
            <div className="rounded-xl border border-neutral-700 bg-neutral-950/90 px-3 py-2 text-xs text-neutral-300">
              No venues match this filter
            </div>
          )}
        </div>

        <div className="absolute bottom-3 left-3 z-10 rounded-lg border border-neutral-700 bg-neutral-950/90 px-2.5 py-1.5 text-[10px] font-semibold text-neutral-200 shadow-lg">
          {marketLabel} · Google Maps
        </div>
      </div>

      {/* Select the venue closest to the center of this market's coordinate bounds. */}
      <button
        onClick={() => {
          if (centralVenue) setSelectedMarkerVenue(centralVenue);
        }}
        disabled={!centralVenue}
        className="absolute bottom-40 right-4 z-20 p-2.5 rounded-full bg-neutral-900/90 border border-neutral-700 text-white shadow-xl hover:bg-neutral-800 transition-colors disabled:opacity-40"
        title="Select a central venue"
      >
        <Crosshair className="w-5 h-5 text-amber-400" />
      </button>

      {/* BOTTOM SELECTED VENUE PREVIEW CARD */}
      {selectedMarkerVenue && selectedVenueMatch && selectedVenueLive && (
        <div className="absolute bottom-2 left-2 right-2 z-20 bg-neutral-950/95 backdrop-blur-md border border-neutral-800 p-3.5 rounded-2xl shadow-2xl animate-fadeIn">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 font-medium">
                <span>{selectedMarkerVenue.baseline.category}</span>
                <span>•</span>
                <span>{selectedMarkerVenue.neighborhood}</span>
                <span>•</span>
                <span>{selectedVenueMatch.distanceMiles} mi</span>
              </div>
              <h3 className="text-base font-black text-white">
                {selectedMarkerVenue.name}
              </h3>
            </div>

            {/* Match Score Badge */}
            <div className="flex flex-col items-center justify-center px-2.5 py-1 rounded-xl bg-amber-500 text-black font-black">
              <span className="text-base leading-none">{selectedVenueMatch.score}%</span>
              <span className="text-[8px] uppercase tracking-tighter opacity-80">Rally</span>
            </div>
          </div>

          {/* Telemetry row */}
          <div className="grid grid-cols-4 gap-1.5 bg-neutral-900/80 p-2 rounded-xl text-[10px] mb-3 border border-neutral-800">
            <div>
              <span className="text-neutral-500 block">Crowd</span>
              <span className="font-bold text-white">{selectedVenueLive.crowd}%</span>
            </div>
            <div>
              <span className="text-neutral-500 block">Energy</span>
              <span className="font-bold text-amber-400">{selectedVenueLive.energy}%</span>
            </div>
            <div>
              <span className="text-neutral-500 block">Screens</span>
              <span className="font-bold text-emerald-400">{selectedMarkerVenue.venueTruth.sports.numTvs} TVs</span>
            </div>
            <div>
              <span className="text-neutral-500 block">Seating</span>
              <span className="font-bold text-neutral-300">{selectedVenueLive.seatingAvailability}% open</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onSelectVenue(selectedMarkerVenue)}
              className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs shadow-lg shadow-amber-500/20 flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>View Venue Intelligence</span>
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => onToggleSave(selectedMarkerVenue.id)}
              className={`p-2.5 rounded-xl border transition-colors ${
                isSaved
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                  : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:text-white'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>

            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                `${[selectedMarkerVenue.name, selectedMarkerVenue.address, selectedMarkerVenue.city, selectedMarkerVenue.state].filter(Boolean).join(' ')}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white transition-colors"
            >
              <Compass className="w-4 h-4 text-amber-400" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
