-- 📒 QuickBooks Online -> Standing orders (READ-ONLY).
-- Klass Champ reads the money-in that QuickBooks has added from your NatWest feed (deposits,
-- sales receipts, payments into a bank account) and puts it into that venue's Standing orders,
-- the same as an uploaded statement. It never changes anything in QuickBooks.
--   • qb_auth: the QuickBooks connection. RLS on with NO policies -- only the server can read it.
--   • qb_accounts / qb_transactions: admins can read; only the server writes.
-- Safe to run more than once.

alter table public.standing_order_uploads add column if not exists source text;   -- 'quickbooks' = came in automatically

create table if not exists public.qb_auth (
  id int primary key default 1 check (id = 1),
  realm_id text,                 -- QuickBooks company id
  company_name text,
  refresh_token text,            -- server only
  pending_state text,
  connected_at timestamptz,
  sync_from date,                -- first day it pulls from
  last_sync_at timestamptz,
  last_error text
);
alter table public.qb_auth enable row level security;   -- no policies on purpose: server only
revoke all on public.qb_auth from anon, authenticated;

create table if not exists public.qb_accounts (
  id text primary key,           -- QuickBooks account id
  name text,
  acct_num text,
  venue text check (venue is null or venue in ('kr-centre', 'derby-moore', 'moorways', 'krba')),   -- null = don't import
  updated_at timestamptz default now()
);

create table if not exists public.qb_transactions (
  id bigserial primary key,
  account_id text not null,
  venue text not null,
  tx_key text not null unique,   -- e.g. Deposit:123 -- stops it coming in twice
  txn_date date not null,
  amount numeric(10,2) not null check (amount > 0),
  payer text,
  reference text,
  posted_upload_id text,         -- the Standing orders list it went into
  created_at timestamptz not null default now()
);
create index if not exists qb_transactions_unposted on public.qb_transactions (posted_upload_id) where posted_upload_id is null;

do $$
declare t text;
begin
  foreach t in array array['qb_accounts', 'qb_transactions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('create policy %I on public.%I for select using (public.kc_has_role(array[''admin'']))', t || '_admin_read', t);
    execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

notify pgrst, 'reload schema';
select 'quickbooks tables ready' as done;
