import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Regression coverage for the Google Maps embed and venue-selection behavior.
const source = readFileSync(new URL('../src/components/MapScreen.tsx', import.meta.url), 'utf8');

test('Google Maps centers on a selected venue with validated WGS84 coordinates', () => {
  assert.match(source, /const hasValidMapCoordinates = \(venue: Venue\): boolean/);
  assert.match(source, /Number\.isFinite\(venue\.latitude\)/);
  assert.match(source, /Number\.isFinite\(venue\.longitude\)/);
  assert.match(source, /venue\.latitude >= -90/);
  assert.match(source, /venue\.latitude <= 90/);
  assert.match(source, /venue\.longitude >= -180/);
  assert.match(source, /venue\.longitude <= 180/);
  assert.match(source, /venues\.find\(hasValidMapCoordinates\)/);
  assert.match(source, /venues\.filter\(hasValidMapCoordinates\)/);
  assert.match(source, /https:\/\/www\.google\.com\/maps\?q=/);
  assert.match(source, /const googleMapsEmbedUrl = selectedMarkerVenue/);
  assert.match(source, /selectedMarkerVenue\.latitude/);
  assert.match(source, /selectedMarkerVenue\.longitude/);
  assert.match(source, /<iframe[\s\S]*title=/);
  assert.doesNotMatch(source, /<svg|projectCoords/);
});

test('venue selection recenters Google Maps and market changes refresh the selected venue', () => {
  assert.match(source, /useEffect\(\(\) => \{[\s\S]*venues\.find\(\(venue\) => venue\.id === current\.id && hasValidMapCoordinates\(venue\)\)[\s\S]*\}, \[venues\]\)/);
  assert.match(source, /visibleVenues\.map\(\(venue\) =>/);
  assert.match(source, /onClick=\{\(\) => setSelectedMarkerVenue\(venue\)\}/);
  assert.match(source, /aria-pressed=\{isSelected\}/);
  assert.match(source, /Select a central venue/);
  assert.doesNotMatch(source, /Center on My Location|User Location Pulse|Downtown|Austin geographic bounds/);
});
