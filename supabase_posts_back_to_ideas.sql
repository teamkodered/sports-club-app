-- ↩ A post taken off the calendar goes back to Ideas with its caption and pictures. Two new spaces; nothing existing is changed.
alter table post_idea_state add column if not exists caption text, add column if not exists media_ids uuid[];

-- 🥋 PKA posts aren't offered fight or sparring media, unless the post is about a fight (p_category = 'fight')
do $do$
declare d text;
begin
  select pg_get_functiondef(oid) into d from pg_proc where proname = 'kc_media_suggest';
  if d not like '%PKA: no fight clips%' then
    if d not like '%where i.discipline = p_discipline%' then raise exception 'kc_media_suggest has changed: stop and look'; end if;
    execute replace(d, 'where i.discipline = p_discipline', 'where i.discipline = p_discipline
      and not (p_discipline = ''PKA'' and p_category <> ''fight'' and coalesce(i.category, '''') in (''fight'', ''sparring''))   -- PKA: no fight clips');
  end if;
end $do$;
