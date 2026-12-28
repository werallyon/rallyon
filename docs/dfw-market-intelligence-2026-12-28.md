# DFW market intelligence and venue enrichment

Verified: 2026-12-28. Branch: `feat/dfw-venue-intelligence-2026-12-28`, based on main `c2e9e67`.
Production data was not modified by this work.

## Inventory and coverage

Researched dataset: `data/dfw-venue-intelligence.json`, 71 venues across 17 cities.
62 are new to the existing directory seed, 9 were already seeded and were rechecked.
Existing production directory had 27 venues, so applying the seed migration would bring
the directory to about 89 venues before deduplication against any later production changes.

| City | Researched venues |
|---|---:|
| Dallas | 16 |
| Richardson | 6 |
| Arlington | 5 |
| Grapevine | 5 |
| Denton | 4 |
| Fort Worth | 4 |
| Frisco | 4 |
| Irving | 4 |
| McKinney | 4 |
| Plano | 4 |
| Addison | 3 |
| Allen | 3 |
| Lewisville | 3 |
| Hurst | 2 |
| North Richland Hills | 2 |
| Fairview | 1 |
| The Colony | 1 |

All 71 have address, coordinates, website, category, sports suitability, sources,
confidence, and a Places connector numeric ID. That numeric ID is not a Google Place ID
and is stored only as research provenance, never in `google_place_id`.
22 venues, all in the Fort Worth and mid-cities pass, are missing phone numbers in the
dataset. That is a data gap, not evidence the venues have no phone.

This is a defensible researched inventory, not a complete DFW universe. The market
coverage service estimates about 1,240 relevant DFW venues, so 89 directory venues is
roughly 7 percent of that estimated universe. DFW must stay PREPARING.

## Sports intelligence

22 team claims across 14 venues carry evidence and a source URL in `teams_verified`.
Verified coverage in this dataset: Dallas Cowboys 7 venues, Dallas Mavericks 2,
Texas Rangers 2, Dallas Stars 1. No verified FC Dallas, Dallas Wings, TCU, SMU, or UNT
venue claim survived the evidence rule in this pass, although the existing seed already
has FC Dallas programming provenance from the club where-to-watch source.
`teams_likely_assumed` is research context only and must never be displayed as fact.
Fan-club and third-party guide claims are labeled `third_party_guide`; official venue
claims are labeled `official`.

## Verified specials

44 specials across 34 venues, each with source URL, `verified_at` 2026-12-28,
recurrence, terms where published, expiration where stated, and confidence.
Most are recurring happy hours, not game-specific promotions, and must be labeled that
way. They were not inserted into `venue_promotions` because that table correctly
requires a reviewed `verified_by` user and a concrete start and end window for
official public source offers. Recurring offers need an ingestion job that materializes
dated windows and rechecks the source before display.

## Geographic quality

Validator: `scripts/validate-dfw-venue-intelligence.mjs`.
Result on 2026-12-28: 71 venues, 44 specials, 0 errors, 22 warnings, all missing phone.
Checks: required identity fields, DFW latitude and longitude bounds, duplicate
name and address, near-identical coordinates, source presence, specials provenance,
and verified team evidence. No duplicates and no invalid coordinates were found.
Known address and phone conflicts from research are recorded in the dataset sources
and in the research notes, including Bobby V's and Rogers Roundhouse phone conflicts
and Game Theory address conflict. Places values were kept where conflicts existed.

Coverage gaps: South Dallas, Deep Ellum, Oak Cliff, Bedford, Euless, Southlake,
Keller, Prosper, Celina, Little Elm, Garland, Mesquite, Grand Prairie, Carrollton,
and Flower Mound need a follow-up pass. Fort Worth proper remains thin at 4 researched
venues plus existing seeds.

## Code and migration

- `src/services/venueDiscoveryService.ts`: pure discovery ranking for confirmed game
  programming, verified team affiliation, active verified specials, claimed and
  complete profiles, and distance, plus compare shortlist helper.
- `tests/dfw-venue-intelligence.test.mjs`: dataset integrity, required city coverage,
  specials provenance, game, team, specials, distance, and expired-offer behavior.
- `supabase/migrations/20261228120000_seed_dfw_venue_intelligence.sql`: adds Allen,
  Hurst, North Richland Hills, and Fairview city rows, then inserts 62 unclaimed
  directory venues with provenance in `baseline`, verified fan bases only,
  `venue_truth = {}`, `google_place_id = null`, and duplicate guards.
  It does not insert promotions or game programming.
- `scripts/validate-dfw-venue-intelligence.mjs`: repeatable geographic and provenance QA.

## Prioritized blockers to DFW production-ready

1. Merge path: this branch and the Dec 26 launch branches were published as draft
   PRs on 2026-12-28 through the GitHub connector as werallyon (the custom token
   still returns 401). Merge and production migration remain separate owner gates.
2. Apply and verify the venue seed migration in production, then reconcile counts,
   duplicates, city foreign keys, and map pins. Do not flip DFW from PREPARING on
   record count alone.
3. Google Place ID matching: current IDs are Places connector IDs, not Google IDs.
   Match canonical Google IDs before claiming map identity is verified.
4. Specials ingestion: build reviewed ingestion that converts recurring official
   offers into dated `venue_promotions` windows with `verified_by`, source URL,
   freshness checks, and automatic expiry.
5. Game programming: only 1 production venue_game_programming row was known before
   this work. Confirmed showing-this-game discovery needs venue, club, or league
   sourced programming per game, especially Cowboys, Mavericks, Stars, Rangers,
   FC Dallas, Wings, TCU, SMU, and UNT.
6. Claimed venues and venue truth: directory listings are unclaimed and
   `venue_truth` is empty. Screens, audio, packages, atmosphere, and capacity need
   operator or trusted verification.
7. Coverage expansion: south and east Dallas, Fort Worth depth, and the gap cities
   above, plus phone completion for the 22 missing numbers.
8. Consumer UI wiring: use `venueDiscoveryService` in Search, Home, Map, and game
   detail so closest, team, specials, confirmed game, and compare flows are visible,
   with verified and assumed labels kept distinct.
9. Sports data: sports, leagues, and teams tables were empty and games had no
   league links, so team filtering cannot rely on canonical team IDs yet.
10. Freshness operations: scheduled recheck of operating status, specials, and
    team affiliations, with stale records demoted or hidden.
