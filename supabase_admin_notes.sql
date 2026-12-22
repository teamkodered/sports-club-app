-- ADMIN NOTES: things waiting on an answer, plus pinned reminders. Admins only. Adds one table and 4 notes; changes nothing else.
create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  title text not null, detail text, pinned boolean not null default false,
  answer text, answered_by text, answered_at timestamptz, done_at timestamptz,
  created_by text, created_at timestamptz not null default now()
);
alter table public.admin_notes enable row level security;
drop policy if exists admin_notes_admin on public.admin_notes;
create policy admin_notes_admin on public.admin_notes for all
  using (public.kc_has_role(array['admin'])) with check (public.kc_has_role(array['admin']));

insert into public.admin_notes (title, detail, pinned, created_by)
select * from (values
  ('Adding a new item to the website', 'For now, send new krsportz.co.uk items to Duane (IT), who will get them added: name, price, sizes and colours, Cimac code and a photo.', true, 'Claude'),
  ('Price needed: Adidas PU Shin Pads', 'Customers can''t buy these on krsportz.co.uk until they have a price. Sizes: Small (Junior) and Large (Senior). The Cimac PU Shin Pads are £28.99.', false, 'Claude'),
  ('Price needed: Adidas Head Guard (WAKO Approved)', 'No price or sizes set up on krsportz.co.uk, so nobody can buy it.', false, 'Claude'),
  ('krsportz.co.uk: ask the web host to upgrade PHP', 'The shop runs PHP 8.0.31, which is a security risk. Ask for PHP 8.3, with a full backup first.', false, 'Claude')
) as v(title, detail, pinned, created_by)
where not exists (select 1 from public.admin_notes n where n.title = v.title);

notify pgrst, 'reload schema';
select (select count(*) from public.admin_notes) as notes,
  (select string_agg(code || ' ' || description || ' = ' || case when in_stock then qty else 0 end, ' | ' order by code)
   from public.supplier_stock where code like '661.25%' or code like 'ADIKBHG500%') as cimac_now;
