-- DFW market foundation: canonical production market and city rows.
-- This migration deliberately does not seed venues or mark the market LIVE.
-- Venue onboarding requires verified Google Place IDs, addresses, coordinates,
-- and source-backed venue intelligence before production activation.

with dfw_market as (
  insert into public.markets (
    name, slug, state, state_code, country, timezone,
    latitude, longitude, radius_miles, population, status,
    launch_status, geographic_boundary
  )
  values (
    'Dallas–Fort Worth Metroplex',
    'dallas-fort-worth',
    'Texas',
    'TX',
    'USA',
    'America/Chicago',
    32.7767,
    -96.7970,
    45,
    7637000,
    'ACTIVE',
    'PREPARING',
    jsonb_build_object(
      'type', 'RADIUS',
      'radiusMiles', 45,
      'center', jsonb_build_object('lat', 32.7767, 'lng', -96.7970)
    )
  )
  on conflict (slug) do update
    set name = excluded.name,
        state = excluded.state,
        state_code = excluded.state_code,
        country = excluded.country,
        timezone = excluded.timezone,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        radius_miles = excluded.radius_miles,
        population = excluded.population,
        status = 'ACTIVE',
        -- Keep this market out of LIVE until venue coverage is verified.
        launch_status = case
          when public.markets.launch_status in ('LIVE', 'EXPANDING', 'SOFT_LAUNCH')
            then public.markets.launch_status
          else 'PREPARING'
        end,
        geographic_boundary = excluded.geographic_boundary,
        updated_at = now()
  returning id
),
dfw_cities(name, state, state_code, country, latitude, longitude) as (
  values
    ('Dallas, TX', 'Texas', 'TX', 'USA', 32.7767::double precision, -96.7970::double precision),
    ('Fort Worth, TX', 'Texas', 'TX', 'USA', 32.7555, -97.3308),
    ('Arlington, TX', 'Texas', 'TX', 'USA', 32.7357, -97.1081),
    ('Plano, TX', 'Texas', 'TX', 'USA', 33.0198, -96.6989),
    ('Frisco, TX', 'Texas', 'TX', 'USA', 33.1507, -96.8236),
    ('Irving, TX', 'Texas', 'TX', 'USA', 32.8140, -96.9489),
    ('Grapevine, TX', 'Texas', 'TX', 'USA', 32.9343, -97.0781),
    ('Denton, TX', 'Texas', 'TX', 'USA', 33.2148, -97.1331),
    ('McKinney, TX', 'Texas', 'TX', 'USA', 33.1972, -96.6397),
    ('Grand Prairie, TX', 'Texas', 'TX', 'USA', 32.7460, -96.9978),
    ('Richardson, TX', 'Texas', 'TX', 'USA', 32.9483, -96.7299),
    ('Lewisville, TX', 'Texas', 'TX', 'USA', 33.0462, -96.9942),
    ('Addison, TX', 'Texas', 'TX', 'USA', 32.9618, -96.8292)
)
insert into public.cities (
  market_id, name, state, state_code, country, latitude, longitude, status
)
select
  dfw_market.id,
  dfw_cities.name,
  dfw_cities.state,
  dfw_cities.state_code,
  dfw_cities.country,
  dfw_cities.latitude,
  dfw_cities.longitude,
  'ACTIVE'
from dfw_market
cross join dfw_cities
on conflict (name, state_code, country) do update
  set market_id = excluded.market_id,
      state = excluded.state,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      status = 'ACTIVE',
      updated_at = now();
