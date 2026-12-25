-- "Recently deleted" for pins on the globe.
--
-- The same as 0032 did for photos: a deleted pin only gets a time stamp. It
-- disappears from the globe, keeps its note and photos, and can be put back
-- from /admin/deleted.
--
-- The site works without this too: deleting a pin then stays permanent, and
-- says so.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.

alter table pins
  add column if not exists removed_at timestamptz;

create index if not exists pins_removed_idx
  on pins (removed_at desc) where removed_at is not null;

-- Visitors must not be able to read deleted pins either.
drop policy if exists "public can read pins" on pins;
create policy "public can read pins" on pins
  for select
  using (removed_at is null);
