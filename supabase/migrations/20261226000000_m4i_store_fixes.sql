-- M4i fixes. Idempotent, and safe on the live tables as they are. Apply it before the new functions.

-- A revision for the colony's optimistic lock. A trigger counts it, so writes by the old function (which knows nothing
-- of it) count too and the two can run side by side while a deploy rolls over.
alter table public.colonies add column if not exists revision int not null default 0;

create or replace function public.bump_colony_revision()
returns trigger
language plpgsql
as $$
begin
  new.revision := old.revision + 1;
  return new;
end $$;

drop trigger if exists colonies_revision on public.colonies;
create trigger colonies_revision before update on public.colonies
  for each row execute function public.bump_colony_revision();

-- A purchase record outlives the player who made it.
alter table public.purchase_receipts drop constraint if exists purchase_receipts_user_id_fkey;

-- Verified receipts that name no pack, player or slot we know, for manual handling. No foreign keys, so nothing
-- deletes them. No policy and no privileges, like the other store tables.
create table if not exists public.unmatched_receipts (
  provider text not null,
  receipt_id text not null,
  user_id text not null,
  slot int not null,
  product_id text not null,
  created_at timestamptz not null default now(),
  primary key (provider, receipt_id)
);
alter table public.unmatched_receipts enable row level security;
revoke all on public.unmatched_receipts from anon, authenticated;

-- The server's role is what writes the store's tables: say so, rather than rely on the project's default grants.
grant select, insert, update, delete on public.purchase_receipts to service_role;
grant select, insert, update, delete on public.ad_views to service_role;
grant select, insert, update, delete on public.unmatched_receipts to service_role;
