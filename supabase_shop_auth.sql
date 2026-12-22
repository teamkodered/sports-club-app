-- krsportz.co.uk logins (shop mailbox + website key): server only, like qb_auth. Adds one empty table, changes nothing else.
create table if not exists public.shop_auth (
  id int primary key default 1 check (id = 1),
  email_password text, wc_key text, wc_secret text, updated_at timestamptz
);
alter table public.shop_auth enable row level security;   -- no policies on purpose: server only
revoke all on public.shop_auth from anon, authenticated;
notify pgrst, 'reload schema';
select 'shop_auth ready' as result;
