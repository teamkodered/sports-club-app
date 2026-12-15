-- 🌐 Website profiles: sponsors with a logo + link (Dec 2026)
-- [{ "name": "Cimac", "url": "https://...", "logo": "https://...png" }, ...]
-- Only adds a column; the old sponsor_links text is kept and still shown.
alter table public.athlete_profiles add column if not exists website_sponsors jsonb not null default '[]'::jsonb;

-- check: should return one row, website_sponsors, jsonb
select column_name, data_type from information_schema.columns
where table_name = 'athlete_profiles' and column_name = 'website_sponsors';
