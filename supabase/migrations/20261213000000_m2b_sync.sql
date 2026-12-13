-- M2b: server time, saves, battles and the server-owned colony. Idempotent.

-- Authoritative time for clients.
create or replace function public.server_time()
returns timestamptz
language sql
stable
as $$ select now() $$;

grant execute on function public.server_time() to anon, authenticated;

-- Campaign saves (written by the client under RLS).
create table if not exists public.saves (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slot int not null check (slot between 0 and 2),
  version int not null default 1,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);

-- In-progress battles, separate from the campaign slots.
create table if not exists public.battles (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slot int not null check (slot between 0 and 2),
  version int not null default 1,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);

-- The colony: owned by the edge function (service role). The owner may only read it.
create table if not exists public.colonies (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  slot int not null check (slot between 0 and 2),
  state text not null,
  minute int not null,
  seq int not null default 0,
  version int not null default 1,
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);

alter table public.saves enable row level security;
alter table public.battles enable row level security;
alter table public.colonies enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['saves', 'battles'] loop
    if not exists (
      select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_owner'
    ) then
      execute format(
        'create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
        t || '_owner', t
      );
    end if;
  end loop;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'colonies' and policyname = 'colonies_owner_read'
  ) then
    create policy colonies_owner_read on public.colonies for select to authenticated using (user_id = auth.uid());
  end if;
end $$;

-- Colonies are never written by clients.
revoke insert, update, delete on public.colonies from anon, authenticated;
