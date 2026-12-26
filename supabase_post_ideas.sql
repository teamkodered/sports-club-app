-- 💡 Your own post ideas, plus hide / uploads on any idea. Admins only. Two new tables; nothing existing is changed.
create table if not exists post_ideas (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  brand text not null check (brand in ('PKA', 'KRBA', 'KR')),
  title text not null,
  note text,
  caption text,
  link text,
  freq text not null default 'once'
);
create table if not exists post_idea_state (
  idea_key text primary key,
  hidden boolean not null default false,
  files jsonb not null default '[]',      -- [{path, name, kind, removed, used}] kept in the private post-media storage
  updated_at timestamptz not null default now()
);
alter table post_ideas enable row level security;
alter table post_idea_state enable row level security;
revoke all on post_ideas, post_idea_state from anon;
grant select, insert, update on post_ideas, post_idea_state to authenticated;   -- no delete: hidden ideas are kept
revoke delete, truncate on post_ideas, post_idea_state from authenticated;
drop policy if exists post_ideas_admin on post_ideas;
create policy post_ideas_admin on post_ideas for all to authenticated using (kc_has_role(array['admin'])) with check (kc_has_role(array['admin']));
drop policy if exists post_idea_state_admin on post_idea_state;
create policy post_idea_state_admin on post_idea_state for all to authenticated using (kc_has_role(array['admin'])) with check (kc_has_role(array['admin']));
