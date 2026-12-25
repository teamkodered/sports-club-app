-- ✅ To-do list: things to change or do, ticked off with one press. Admins only.
-- New table only: nothing existing is changed.
create table if not exists public.todo_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  detail text,
  area text,                                    -- e.g. Posts
  done_at timestamptz,
  done_by text,
  created_by text,
  created_at timestamptz not null default now()
);
alter table public.todo_items enable row level security;
drop policy if exists todo_items_admin on public.todo_items;
create policy todo_items_admin on public.todo_items for all
  using (public.kc_has_role(array['admin'])) with check (public.kc_has_role(array['admin']));
