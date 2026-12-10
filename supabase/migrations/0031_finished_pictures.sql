-- Finished pictures + edit history.
--
-- Every photo / astrophoto / album cover gets a "finished picture": the
-- crop, rotation, flip, filter and overlays rendered once (in the
-- admin's browser, by lib/compose/render.ts) and uploaded as a plain
-- image. Viewers show that file instead of re-compositing CSS layers.
--
--   rendered_url  public URL of the finished picture. Equals image_url
--                 when there are no visual edits (nothing to render).
--   rendered_key  fingerprint of everything that went into it
--                 (lib/compose/spec.ts renderKey). When the current
--                 state's key differs, the picture is stale and the
--                 admin's browser re-renders it automatically.
--   rendered_w/h  pixel size, so grids can reserve the right aspect.
--
-- edit_versions keeps every saved edit state (and its finished
-- picture) so the admin can revert to an older version and restore a
-- newer one. Admin-only: RLS on, no policies (service role bypasses).

alter table photos
  add column if not exists rendered_url text,
  add column if not exists rendered_key text,
  add column if not exists rendered_w int,
  add column if not exists rendered_h int;

alter table astrophotos
  add column if not exists rendered_url text,
  add column if not exists rendered_key text,
  add column if not exists rendered_w int,
  add column if not exists rendered_h int;

alter table albums
  add column if not exists rendered_url text,
  add column if not exists rendered_key text,
  add column if not exists rendered_w int,
  add column if not exists rendered_h int;

create table if not exists edit_versions (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('photo', 'astrophoto', 'album')),
  target_id uuid not null,
  -- Full visual state snapshot (PhotoEdits / AlbumCoverEdits).
  edits jsonb not null,
  -- Fingerprint of `edits` (editsKey) — marks which version is current.
  edits_key text not null,
  -- Finished picture rendered from this state, and its render key, so
  -- reverting can reuse it without re-rendering.
  rendered_url text,
  rendered_key text,
  rendered_w int,
  rendered_h int,
  -- What produced it: 'edit' | 'upload' | 'revert' | 'backfill'.
  source text not null default 'edit',
  created_at timestamptz default now() not null
);

create index if not exists edit_versions_target_idx
  on edit_versions (target_kind, target_id, created_at desc);

alter table edit_versions enable row level security;
