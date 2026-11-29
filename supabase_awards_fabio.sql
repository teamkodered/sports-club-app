-- 🏆 Add "Fabio leaders award" to this year's Club awards (future years get it automatically)
insert into awards_categories (year, grp, grp_kind, name, sort)
select y.year, 'Club awards', 'club', 'Fabio leaders award',
       coalesce((select max(sort) from awards_categories where year = y.year and grp = 'Club awards'), 0) + 1
from (select max(year) as year from awards_categories where grp = 'Club awards') y
where y.year is not null
  and not exists (select 1 from awards_categories where year = y.year and grp = 'Club awards' and name = 'Fabio leaders award')
returning year, grp, name;
