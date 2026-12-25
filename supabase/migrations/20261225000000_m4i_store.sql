-- M4i: verified purchases and rewarded ad views. Only the edge functions (service role) write them; a client has no
-- write access at all. A receipt and a view each count once because of a unique key, not a check before the insert.
-- Idempotent.

create table if not exists public.purchase_receipts (
  provider text not null,
  receipt_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  slot int not null check (slot between 0 and 2),
  product_id text not null,
  cryo int not null check (cryo > 0),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  primary key (provider, receipt_id)
);

create table if not exists public.ad_views (
  provider text not null,
  view_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  slot int not null check (slot between 0 and 2),
  -- The server's (UTC) day, and which of that day's views this is.
  day int not null,
  n int not null check (n between 1 and 5),
  timer text,
  cryo int not null check (cryo > 0),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  primary key (provider, view_id),
  -- The daily cap: five places a player and a day, whatever requests arrive together.
  constraint ad_views_user_day_n unique (user_id, day, n)
);

create index if not exists purchase_receipts_pending on public.purchase_receipts (user_id, slot) where applied_at is null;
create index if not exists ad_views_pending on public.ad_views (user_id, slot) where applied_at is null;

alter table public.purchase_receipts enable row level security;
alter table public.ad_views enable row level security;

-- No policy, and no privileges: clients can neither read nor write. The service role bypasses row-level security.
revoke all on public.purchase_receipts from anon, authenticated;
revoke all on public.ad_views from anon, authenticated;
