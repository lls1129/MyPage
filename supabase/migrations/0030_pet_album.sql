-- Per-pet photo gallery.
--
-- Instead of a separate pet_photos table, each pet can point at a
-- regular photo album (albums.kind = 'photos'). The pet's page
-- (/pets/[id]) renders that album with the normal PhotoGrid, so pet
-- photos get upload, lightbox, overlays, crop, save/share and bulk
-- actions for free, and also appear under /photos as an album.
--
-- on delete set null: deleting the album just unlinks the gallery.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.

alter table pets
  add column if not exists album_id uuid references albums(id) on delete set null;
