-- Wishes: short notes from visitors that float in the night sky of /wishes.
--
-- The site works without this too: it then simply has no sky for them.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.

create table if not exists wishes (
  id uuid primary key default gen_random_uuid(),
  -- May be empty: not everybody wants to say who they are.
  name text not null default '' check (char_length(name) <= 40),
  body text not null check (char_length(body) between 1 and 160),
  -- What it looks like up there (lib/wishes.ts).
  shape text not null default 'lantern' check (char_length(shape) <= 20),
  color text not null default 'rose' check (char_length(color) <= 20),
  -- Nothing shows before the admin has said yes.
  shown boolean not null default false,
  by_admin boolean not null default false,
  -- Who sent it, scrambled, different every day, and wiped after a day.
  sender text,
  created_at timestamptz not null default now()
);
create index if not exists wishes_time_idx on wishes (created_at desc);

-- Visitors read what is shown. They never write here themselves: that goes
-- through the site's own server.
alter table wishes enable row level security;
drop policy if exists "public can read shown wishes" on wishes;
create policy "public can read shown wishes" on wishes for select using (shown);

revoke all on wishes from anon, authenticated;
grant select (id, name, body, shape, color, shown, by_admin, created_at) on wishes to anon, authenticated;
grant all on wishes to service_role;

-- Tell the API about the new table right away.
notify pgrst, 'reload schema';
