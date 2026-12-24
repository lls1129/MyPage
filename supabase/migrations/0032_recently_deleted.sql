-- "Recently deleted" for photos and astrophotos.
--
-- Deleting used to remove the row and its file for good. With removed_at
-- (the same idea meals and pets already use) a deleted picture only gets
-- a time stamp: it disappears from the site, keeps its edits and history,
-- and can be put back from /admin/deleted. Files are removed only when
-- the admin picks "delete forever" there.
--
-- The site works without this migration too — deleting then simply stays
-- permanent, and says so.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.

alter table photos
  add column if not exists removed_at timestamptz;
alter table astrophotos
  add column if not exists removed_at timestamptz;

create index if not exists photos_removed_idx
  on photos (removed_at desc) where removed_at is not null;
create index if not exists astrophotos_removed_idx
  on astrophotos (removed_at desc) where removed_at is not null;

-- Visitors must not be able to read deleted pictures either.
drop policy if exists "public can read non-hidden photos" on photos;
create policy "public can read non-hidden photos" on photos
  for select
  using (hidden = false and removed_at is null);

drop policy if exists "public can read non-hidden astrophotos" on astrophotos;
create policy "public can read non-hidden astrophotos" on astrophotos
  for select
  using (hidden = false and removed_at is null);
