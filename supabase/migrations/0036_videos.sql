-- Videos among the photos.
--
-- A video is a photo that can also be played: image_url holds a still from
-- it, so that albums, the search, pins and favourites treat it like any
-- other photo, and video_url the film itself.
--
-- The films get a storage bucket of their own. "Public" means what it means
-- for the photos: whoever has the address of a file can open it.
--
-- The site works without this too; videos just can't be uploaded yet.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.

alter table photos add column if not exists video_url text;
alter table photos add column if not exists video_seconds real;

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('videos', 'videos', true, array['video/mp4'])
on conflict (id) do nothing;

-- The two for pictures were made by hand when the site was young. This is for
-- a new project; where they exist, nothing happens.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true), ('astrophotos', 'astrophotos', true)
on conflict (id) do nothing;

-- Tell the API about the new columns right away.
notify pgrst, 'reload schema';
