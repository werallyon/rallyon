# DFW venue discovery — research candidates

Last reviewed: 2026-12-04

This is a source-backed discovery shortlist, **not production venue data**. None of these candidates should be imported until the canonical Google Place ID, current geocoded address, coordinate validity, operating status, deduplication and source freshness have been checked.

## Arlington / stadium district

### Texas Live!
- Address: 1650 E Randol Mill Road, Arlington, TX 76011
- Officially describes an 11-venue complex, 22 bars, 122 screens and a 100-foot media wall.
- Candidate fit: stadium-district destination, large groups, major game-day programming.
- Sources: [official football page](https://www.texas-live.com/Football-2026), [official sports page](https://texas-live.com/sports?sc_lang=en)

### J. Gilligan's Bar & Grill
- Official address: 407 E South St, Arlington, TX
- Official site describes free downtown event parking and shuttle service to AT&T Stadium and Globe Life Field. Shuttle pricing varies by event; do not hardcode a static price.
- Candidate fit: pre/post-game transport and game-day food.
- Sources: [official site](https://jgilligans.com/), [official shuttle details](https://www.jgilligans.com/shuttle/)

## Dallas

### Christies Sports Bar & Grill
- Address: 2817 Greenville Ave, Dallas, TX 75206
- Official site reports 69 HD TVs, large LED screens and a 120-inch projector. Current hours and event schedule should be fetched from the venue before displaying.
- Candidate fit: high-screen-count sports viewing.
- Sources: [official about page](https://www.christiessportsbar.com/about), [official home page](https://www.christiessportsbar.com/)

### The Nodding Donkey
- Address: 2900 Thomas Ave, Dallas, TX 75204
- Official site reports approximately 20 big-screen TVs.
- Recurring happy hour currently published as weekdays 4–7 PM: domestic drafts $5, imports $6, local drafts $7, wells $6, house wines $6, select appetizers $7.50.
- **Important:** this is a recurring weekday happy hour, not confirmation of a game-specific promotion. Display it with source and last-verified timestamp; never label it a game-day special without a game-specific announcement.
- Sources: [official location](https://www.thenoddingdonkey.com/location/the-nodding-donkey/), [official sports viewing details](https://www.thenoddingdonkey.com/news-item/come-watch-games-with-us/), [official happy hour menu](https://www.thenoddingdonkey.com/menu/happy-hour/)

## Fort Worth

### Buffalo Bros Sundance Square
- Address: 415 Throckmorton St, Fort Worth, TX 76102
- Official site reports 93 HD televisions, a five-screen viewing room with 20 stadium-style seats and 56 beers on tap.
- Candidate fit: high-screen-count downtown Fort Worth viewing.
- Sources: [official location](https://www.buffalobrostexas.com/location/buffalo-bros-sundance-square/), [official venue profile](https://www.buffalobrostexas.com/about-us/), [Sundance Square directory](https://sundancesquare.com/directory/)

## Ingestion requirements

For each venue, the production import must have:
1. Google Place ID and canonical Google Places name/address.
2. Valid WGS84 latitude/longitude and city/market foreign keys.
3. Official website and source provenance for every nontrivial venue-truth claim.
4. Distinct source fields for venue-reported facts, third-party observations and RallyOn user reports.
5. A `last_verified_at` timestamp and source URL for operating hours, screen/audio details, specials and event programming.
6. No invented TV counts, fan affiliations, packages, specials, audio confirmations, or live crowd conditions.

## Next discovery coverage

Continue the candidate search in Plano, Frisco, The Colony, Irving, Addison, Richardson, Denton, McKinney, Grand Prairie and Grapevine. Prioritize official venue pages and current event posts; verify Google Place IDs and geocoding before creating venue rows.
