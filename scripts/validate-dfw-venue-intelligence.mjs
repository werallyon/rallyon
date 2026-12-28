import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? new URL('../data/dfw-venue-intelligence.json', import.meta.url);
const dataset = JSON.parse(readFileSync(path, 'utf8'));
const venues = dataset.venues ?? [];
const errors = [];
const warnings = [];
const seen = new Map();
const center = { latitude: 32.7767, longitude: -96.7970 };

function distanceMiles(a, b) {
  const rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const norm = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

venues.forEach((venue, index) => {
  const label = venue.name || `venue[${index}]`;
  for (const field of ['name', 'address', 'city', 'state', 'category', 'sports_suitability', 'confidence']) {
    if (!venue[field]) errors.push(`${label}: missing ${field}`);
  }
  if (!Number.isFinite(venue.latitude) || venue.latitude < 32 || venue.latitude > 33.8) errors.push(`${label}: latitude outside DFW bounds`);
  if (!Number.isFinite(venue.longitude) || venue.longitude < -97.8 || venue.longitude > -96.2) errors.push(`${label}: longitude outside DFW bounds`);
  if (Number.isFinite(venue.latitude) && Number.isFinite(venue.longitude)) {
    const miles = distanceMiles(center, venue);
    if (miles > 60) warnings.push(`${label}: ${miles.toFixed(1)} mi from Dallas center, outside 45 mi market radius`);
  }
  if (!venue.phone) warnings.push(`${label}: missing phone`);
  if (!venue.website) warnings.push(`${label}: missing website`);
  if (!venue.place_id) warnings.push(`${label}: missing place_id`);
  if (!Array.isArray(venue.sources) || venue.sources.length === 0) errors.push(`${label}: missing sources`);
  const key = `${norm(venue.name)}|${norm(venue.address)}`;
  if (seen.has(key)) errors.push(`${label}: duplicate of ${seen.get(key)}`);
  seen.set(key, label);
  for (const special of venue.specials ?? []) {
    if (!special.source_url || !special.verified_at || !special.confidence) errors.push(`${label}: special missing provenance`);
    if (special.expires_at && new Date(special.expires_at) < new Date('2026-12-28')) warnings.push(`${label}: expired special retained for audit only`);
  }
  for (const team of venue.teams_verified ?? []) {
    if (!team.source_url || !team.evidence) errors.push(`${label}: verified team claim missing evidence`);
  }
});

for (let i = 0; i < venues.length; i++) {
  for (let j = i + 1; j < venues.length; j++) {
    const a = venues[i]; const b = venues[j];
    if ([a.latitude, a.longitude, b.latitude, b.longitude].every(Number.isFinite)) {
      const miles = distanceMiles(a, b);
      if (miles < 0.03 && norm(a.name) !== norm(b.name)) warnings.push(`near-identical coordinates: ${a.name} / ${b.name} (${miles.toFixed(3)} mi)`);
    }
  }
}

const byCity = {};
for (const venue of venues) byCity[venue.city] = (byCity[venue.city] ?? 0) + 1;
console.log(JSON.stringify({ venues: venues.length, byCity, specials: venues.reduce((n, v) => n + (v.specials?.length ?? 0), 0), errors, warnings }, null, 2));
if (errors.length) process.exit(1);
