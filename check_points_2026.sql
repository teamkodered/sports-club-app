-- 🔎 Points check. Run each part on its own (select it, then Run).

-- 1. Points awarded this year, month by month (all students)
select to_char(awarded_at, 'YYYY-MM') as month, count(*) as awards, sum(points_awarded) as points,
       sum(points_awarded) filter (where coalesce(point_scope, 'both') <> 'individual') as house_points
from points_log where awarded_at >= '2026-01-01'
group by 1 order by 1;

-- 2. Students whose saved totals don't match their points history (biggest gaps first)
select m.first_name || ' ' || m.last_name as student,
       s.individual_points as saved_individual,
       coalesce(sum(p.points_awarded) filter (where coalesce(p.point_scope, 'both') <> 'house'), 0) as log_individual,
       s.house_points as saved_house,
       coalesce(sum(p.points_awarded) filter (where coalesce(p.point_scope, 'both') <> 'individual'), 0) as log_house
from students s join members m on m.id = s.member_id
left join points_log p on p.student_id = s.id
group by s.id, m.first_name, m.last_name, s.individual_points, s.house_points
having coalesce(s.individual_points, 0) <> coalesce(sum(p.points_awarded) filter (where coalesce(p.point_scope, 'both') <> 'house'), 0)
    or coalesce(s.house_points, 0) <> coalesce(sum(p.points_awarded) filter (where coalesce(p.point_scope, 'both') <> 'individual'), 0)
order by abs(coalesce(s.individual_points, 0) - coalesce(sum(p.points_awarded) filter (where coalesce(p.point_scope, 'both') <> 'house'), 0)) desc
limit 50;
