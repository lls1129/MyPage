-- Photos in a hidden album are hidden too.
--
-- Hiding an album took away its card and its page, but visitors could still
-- come across its photos one by one: in the search, on the home page, on
-- pins and with "surprise me". Now the database decides it for every page
-- at once: visitors can read a picture only when it isn't hidden, isn't
-- deleted and isn't in a hidden album. Showing the album again brings all of
-- them back. The admin sees everything, as before.
--
-- This changes who may read, not what is stored. The site works without it
-- too, just with the gap described above.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.

drop policy if exists "public can read non-hidden photos" on photos;
create policy "public can read non-hidden photos" on photos
  for select
  using (
    hidden = false
    and removed_at is null
    and (album_id is null or album_id in (select a.id from albums a where a.hidden = false))
  );

drop policy if exists "public can read non-hidden astrophotos" on astrophotos;
create policy "public can read non-hidden astrophotos" on astrophotos
  for select
  using (
    hidden = false
    and removed_at is null
    and (album_id is null or album_id in (select a.id from albums a where a.hidden = false))
  );
