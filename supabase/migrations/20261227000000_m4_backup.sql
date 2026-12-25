-- One copy of the players' saves from before the version 13 server first touches them. That server rewrites a colony
-- in a form the older code cannot read, so without this copy the release cannot be undone. The deploy applies every
-- file before it deploys a function, so the copy is taken while the old function is still the one writing.
--
-- It is taken ONCE: a table that already exists is left alone, however often this file runs, so a later deploy never
-- replaces the old saves with new ones. The `backup` schema is not among those the API exposes, and clients have no
-- rights in it. A player's rows go when their account is deleted, as the originals do. `battles` is here because a
-- mission battle left open can only be resumed from its saved copy, and `saves` for whatever an old build put there.
--
-- TO RESTORE: first put the older code back and deploy it (or the new function rewrites the colonies at once), then
-- run the statements between the two markers in the SQL editor. Play since the copy is lost for the colonies it
-- holds, and a colony its owner has deleted since comes back. Colonies founded after the copy are not in it; the
-- older code cannot read them.
--
-- restore:begin
-- insert into public.colonies (user_id, slot, state, minute, seq, version, updated_at)
--   select user_id, slot, state, minute, seq, version, updated_at from backup.colonies_pre_v13
--   on conflict (user_id, slot) do update set state = excluded.state, minute = excluded.minute,
--     seq = excluded.seq, version = excluded.version, updated_at = now();
-- insert into public.battles (user_id, slot, key, version, data, updated_at)
--   select user_id, slot, key, version, data, updated_at from backup.battles_pre_v13
--   on conflict (user_id, key) do update set slot = excluded.slot, version = excluded.version,
--     data = excluded.data, updated_at = now();
-- restore:end
--
-- `saves` restores the same way, on (user_id, slot). Drop the `backup` tables by hand once they are no longer wanted.

create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;

do $$
declare
  t text;
  copy text;
begin
  foreach t in array array['colonies', 'saves', 'battles'] loop
    copy := t || '_pre_v13';
    if to_regclass('backup.' || copy) is null then
      execute format('create table backup.%I (like public.%I)', copy, t);
      execute format('insert into backup.%I select * from public.%I', copy, t);
      execute format(
        'alter table backup.%I add foreign key (user_id) references auth.users (id) on delete cascade', copy
      );
      execute format('alter table backup.%I enable row level security', copy);
      execute format('revoke all on backup.%I from public, anon, authenticated', copy);
    end if;
  end loop;
end $$;
