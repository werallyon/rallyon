# RallyOn AI-First Platform Roadmap

Status: implementation branch proposal, not a production deployment authorization.

## Product direction

RallyOn serves consumers and local businesses. The consumer experience creates demand and repeat engagement; paid business tools monetize verified reach, promotion workflows, and measurable outcomes.

## Product pillars

1. **RallyOn AI Concierge (consumer):** natural-language discovery across verified venues, upcoming sports events, and confirmed venue/game programming. Personalization uses the signed-in user's favorite teams and selected market. Recommendations must cite real venue/game records; no fabricated hours, specials, availability, broadcasts, prices, or travel times.
2. **AI Game-Day Planner:** turn a selected game and user preferences into a practical outing plan using verified broadcast and venue programming. Add maps/directions only from trusted geocoded venue records and route providers.
3. **Personalized / predictive recommendations:** opt-in recommendations based on favorite teams, saved venues, market, and engagement. Keep controls for notification frequency and preference editing; do not infer sensitive traits.
4. **AI event discovery:** ingest official venue calendars, event pages, and owner-submitted flyers into a review queue. Extract title/date/time/venue/source, deduplicate, and require provenance plus staff/owner verification before public display.
5. **Venue AI Marketing Studio:** draft social posts, event announcements, and promotion concepts from the verified venue profile and confirmed programming. Owner approval is mandatory; AI does not publish or invent discounts.
6. **Venue Intelligence:** summarize only real, aggregated product analytics (search impressions, profile views, directions, saves, clicks, verified check-ins, and redemptions). Never use simulated/demo counters as customer performance.
7. **Sponsored recommendations / campaigns:** paid placement must be clearly labeled and must never override factual relevance or verification. Add budget caps, dates, audience rules, impression/click tracking, and fraud controls.
8. **Reservations and ticket referrals:** integrate approved providers with attributable click/booking events. Never claim a reservation or ticket is confirmed until the provider confirms it.

## Monetization experiments

Proposed test tiers (not live pricing): Free listing; Growth $49/month; Pro $99/month; Premium $199/month. Validate willingness to pay with a small pilot before billing implementation.

Revenue streams: venue subscriptions, sponsored placements, event promotion, reservation/ticket referral fees, and optional aggregated market-intelligence reports. Do not sell personal-level location or behavior data.

## Current implementation slice

- Adds an authenticated Supabase Edge Function for AI requests.
- Consumer Concierge reads non-demo venues, upcoming games, and confirmed venue/game programming under the signed-in user's Supabase session.
- AI responses are validated against exact venue/game IDs returned by the database before recommendation cards are sent to the client.
- Business Marketing Studio requires the signed-in user to match the claimed venue owner and only creates copy drafts; no content is saved or published.
- Gemini credentials remain server-side in Supabase Function secrets. No AI key is exposed to browser code.

## Required follow-on work

### Data and trust
- Add a canonical promotions table with source type, source URL, verification timestamp, start/end window, terms, status, creator, and audit history. See issue #46.
- Add event-source registry, ingestion jobs, deduplication, owner/staff verification queue, and event freshness policy.
- Add real analytics event ingestion and aggregation; replace all demo/synthetic dashboard metrics before selling performance claims.
- Confirm venue owner claim schema and ensure the owner identifier is protected by RLS.

### Revenue and growth
- Add Stripe subscription products and entitlements only after pricing validation.
- Add sponsored campaign ledger, labeling, budgets, pacing, and attribution.
- Add referral partner integrations for booking/ticket actions.
- Add consumer opt-in notification preferences and frequency caps.

### Engineering and security
- Keep JWT verification enabled for the AI Edge Function.
- Never expose service-role or Gemini keys in the browser.
- Keep AI reads under the caller's JWT/RLS; business-owner authorization must be checked server-side.
- Apply migrations only in an isolated Supabase development environment after the correct RallyOn project account is connected.
- Add tests for prompt injection, stale data, missing context, invalid model IDs, cross-venue access, unauthenticated calls, and provider failures.
- Add request quotas, per-user rate limits, token budgets, caching, and cost telemetry before broad launch.

## Deployment gates

This branch does not deploy Edge Functions, apply migrations, modify Vault secrets, change production data, enable billing, or publish AI-generated content. Production rollout requires the RallyOn Supabase account, secrets, migration review, automated tests, security review, and explicit owner approval.
