-- DFW market foundation: canonical production market and city rows.
-- The market UUID and 28 city UUIDs are stable and shared with the DFW venue-directory seed.
-- This migration deliberately does not seed venues or mark the market LIVE.
-- Venue onboarding requires verified Google Place IDs, addresses, coordinates,
-- and source-backed venue intelligence before production activation.

with dfw_market as (
  insert into public.markets (
    id, name, slug, state, state_code, country, timezone,
    latitude, longitude, radius_miles, population, status,
    launch_status, geographic_boundary
  )
  values (
    'b2c1d8e4-7a6f-4d31-9c52-8f0a1e6b4d20'::uuid,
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
          when markets.launch_status in ('LIVE', 'EXPANDING', 'SOFT_LAUNCH')
            then markets.launch_status
          else 'PREPARING'
        end,
        geographic_boundary = excluded.geographic_boundary,
        updated_at = now()
  returning id
),
-- 2026 city population estimates from NCTCOG's 2026 Population Estimates.
-- Source: https://rdc.dfwmaps.com/pdfs/2026%20NCTCOG%20Population%20Estimates%20Publication.pdf
-- Stable UUIDs intentionally match the DFW venue-directory migration so either
-- market-foundation / venue-directory migration order preserves foreign keys.
dfw_cities(id, name, state, state_code, country, latitude, longitude, population) as (
  values
    ('a0000000-0000-4000-8000-000000000001', 'Dallas, TX', 'Texas', 'TX', 'USA', 32.7767::double precision, -96.7970::double precision, 1403553),
    ('a0000000-0000-4000-8000-000000000002', 'Fort Worth, TX', 'Texas', 'TX', 'USA', 32.7555::double precision, -97.3308::double precision, 1043173),
    ('a0000000-0000-4000-8000-000000000003', 'Arlington, TX', 'Texas', 'TX', 'USA', 32.7357::double precision, -97.1081::double precision, 420028),
    ('a0000000-0000-4000-8000-000000000004', 'Plano, TX', 'Texas', 'TX', 'USA', 33.0198::double precision, -96.6989::double precision, 301320),
    ('a0000000-0000-4000-8000-000000000005', 'Frisco, TX', 'Texas', 'TX', 'USA', 33.1507::double precision, -96.8236::double precision, 241538),
    ('a0000000-0000-4000-8000-000000000006', 'Irving, TX', 'Texas', 'TX', 'USA', 32.8140::double precision, -96.9489::double precision, 268104),
    ('a0000000-0000-4000-8000-000000000007', 'Grand Prairie, TX', 'Texas', 'TX', 'USA', 32.7460::double precision, -96.9978::double precision, 216881),
    ('a0000000-0000-4000-8000-000000000008', 'Garland, TX', 'Texas', 'TX', 'USA', 32.9126::double precision, -96.6389::double precision, null),
    ('a0000000-0000-4000-8000-000000000009', 'Richardson, TX', 'Texas', 'TX', 'USA', 32.9483::double precision, -96.7299::double precision, 124859),
    ('a0000000-0000-4000-8000-000000000010', 'McKinney, TX', 'Texas', 'TX', 'USA', 33.1972::double precision, -96.6397::double precision, 232291),
    ('a0000000-0000-4000-8000-000000000011', 'Denton, TX', 'Texas', 'TX', 'USA', 33.2148::double precision, -97.1331::double precision, 166258),
    ('a0000000-0000-4000-8000-000000000012', 'Lewisville, TX', 'Texas', 'TX', 'USA', 33.0462::double precision, -96.9942::double precision, 142060),
    ('a0000000-0000-4000-8000-000000000013', 'Grapevine, TX', 'Texas', 'TX', 'USA', 32.9343::double precision, -97.0781::double precision, 52605),
    ('a0000000-0000-4000-8000-000000000014', 'Carrollton, TX', 'Texas', 'TX', 'USA', 32.9756::double precision, -96.8899::double precision, null),
    ('a0000000-0000-4000-8000-000000000015', 'Addison, TX', 'Texas', 'TX', 'USA', 32.9618::double precision, -96.8292::double precision, 17876),
    ('a0000000-0000-4000-8000-000000000016', 'Mansfield, TX', 'Texas', 'TX', 'USA', 32.5632::double precision, -97.1417::double precision, null),
    ('a0000000-0000-4000-8000-000000000017', 'Bedford, TX', 'Texas', 'TX', 'USA', 32.8440::double precision, -97.1431::double precision, null),
    ('a0000000-0000-4000-8000-000000000018', 'Euless, TX', 'Texas', 'TX', 'USA', 32.8371::double precision, -97.0819::double precision, null),
    ('a0000000-0000-4000-8000-000000000019', 'Flower Mound, TX', 'Texas', 'TX', 'USA', 33.0146::double precision, -97.0969::double precision, null),
    ('a0000000-0000-4000-8000-000000000020', 'Rowlett, TX', 'Texas', 'TX', 'USA', 32.9029::double precision, -96.5639::double precision, null),
    ('a0000000-0000-4000-8000-000000000021', 'Rockwall, TX', 'Texas', 'TX', 'USA', 32.9312::double precision, -96.4597::double precision, null),
    ('a0000000-0000-4000-8000-000000000022', 'Keller, TX', 'Texas', 'TX', 'USA', 32.9346::double precision, -97.2517::double precision, null),
    ('a0000000-0000-4000-8000-000000000023', 'Southlake, TX', 'Texas', 'TX', 'USA', 32.9412::double precision, -97.1342::double precision, null),
    ('a0000000-0000-4000-8000-000000000024', 'Duncanville, TX', 'Texas', 'TX', 'USA', 32.6518::double precision, -96.9083::double precision, null),
    ('a0000000-0000-4000-8000-000000000025', 'DeSoto, TX', 'Texas', 'TX', 'USA', 32.5899::double precision, -96.8570::double precision, null),
    ('a0000000-0000-4000-8000-000000000026', 'The Colony, TX', 'Texas', 'TX', 'USA', 33.0890::double precision, -96.8860::double precision, null),
    ('a0000000-0000-4000-8000-000000000027', 'Aubrey, TX', 'Texas', 'TX', 'USA', 33.3043::double precision, -96.9860::double precision, null),
    ('a0000000-0000-4000-8000-000000000028', 'Mesquite, TX', 'Texas', 'TX', 'USA', 32.7668::double precision, -96.5992::double precision, null)
)
insert into public.cities (
  id, market_id, name, state, state_code, country, latitude, longitude, population, status
)
select
  dfw_cities.id::uuid,
  dfw_market.id,
  dfw_cities.name,
  dfw_cities.state,
  dfw_cities.state_code,
  dfw_cities.country,
  dfw_cities.latitude,
  dfw_cities.longitude,
  dfw_cities.population,
  'ACTIVE'
from dfw_market
cross join dfw_cities
on conflict (id) do update
  set market_id = excluded.market_id,
      name = excluded.name,
      state = excluded.state,
      state_code = excluded.state_code,
      country = excluded.country,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      population = coalesce(excluded.population, public.cities.population),
      status = 'ACTIVE',
      updated_at = now();
