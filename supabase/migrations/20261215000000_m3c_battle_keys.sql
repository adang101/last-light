-- M3c: in-progress battles are keyed by name, not by campaign slot: one skirmish, and one per colony slot and
-- mission, so a skirmish and a mission battle never share (or overwrite) an entry. Idempotent.
alter table public.battles add column if not exists key text;
update public.battles set key = slot::text where key is null; -- legacy rows keep a bare slot key (migrated by the client)
alter table public.battles alter column key set not null;
alter table public.battles drop constraint if exists battles_user_id_slot_key;
create unique index if not exists battles_user_id_key_idx on public.battles (user_id, key);
