-- 💷 which month each uploaded bank statement is for (Money in counts it in that month)
alter table public.standing_order_uploads add column if not exists statement_month text;   -- 'YYYY-MM'
notify pgrst, 'reload schema';
select uploaded_at::date as uploaded, coalesce(venue, 'kr-centre') as venue, filename, jsonb_array_length(payments) as lines
from standing_order_uploads order by uploaded_at;
