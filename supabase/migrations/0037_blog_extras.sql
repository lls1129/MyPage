-- More for the blog: comments, likes, and publishing at a set time.
--
-- The site works without this too: the blog then simply has none of the three.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.

-- ---- a set time ------------------------------------------------------------
-- A post with a moment in the future is finished, but nobody except the admin
-- can read it before then. The database itself decides that, so nothing has to
-- run at that moment.
alter table blog_posts add column if not exists publish_at timestamptz;

-- May visitors write something under this post?
alter table blog_posts add column if not exists comments_open boolean not null default true;

-- How many hearts it has. Kept up to date by the trigger below.
alter table blog_posts add column if not exists likes int not null default 0;

drop policy if exists "public can read published posts" on blog_posts;
create policy "public can read published posts" on blog_posts
  for select
  using (published and removed_at is null and (publish_at is null or publish_at <= now()));

-- ---- comments --------------------------------------------------------------
create table if not exists blog_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references blog_posts (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  body text not null check (char_length(body) between 1 and 2000),
  -- Nothing shows before the admin has said yes.
  shown boolean not null default false,
  by_admin boolean not null default false,
  -- Who sent it, scrambled and different every day: only good for stopping
  -- somebody who sends a hundred.
  sender text,
  created_at timestamptz not null default now()
);
create index if not exists blog_comments_post_idx on blog_comments (post_id, created_at);
create index if not exists blog_comments_waiting_idx on blog_comments (created_at) where not shown;

-- Visitors read what is shown, under posts they can read. They never write
-- here themselves: that goes through the site's own server.
alter table blog_comments enable row level security;
drop policy if exists "public can read shown comments" on blog_comments;
create policy "public can read shown comments" on blog_comments
  for select
  using (shown and exists (select 1 from blog_posts p where p.id = post_id));

revoke all on blog_comments from anon, authenticated;
grant select (id, post_id, name, body, shown, by_admin, created_at) on blog_comments to anon, authenticated;
grant all on blog_comments to service_role;

-- ---- likes -----------------------------------------------------------------
create table if not exists blog_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references blog_posts (id) on delete cascade,
  -- A random number in that visitor's browser: one heart each.
  reader text not null,
  sender text,
  created_at timestamptz not null default now(),
  unique (post_id, reader)
);

-- Nobody but the site's server sees who liked what; the number is on the post.
alter table blog_likes enable row level security;
revoke all on blog_likes from anon, authenticated;
grant all on blog_likes to service_role;

create or replace function count_blog_likes() returns trigger
language plpgsql set search_path = '' as $$
declare
  post uuid := coalesce(new.post_id, old.post_id);
begin
  -- One after the other, so that two at the same moment both count.
  perform 1 from public.blog_posts where id = post for update;
  update public.blog_posts
    set likes = (select count(*) from public.blog_likes l where l.post_id = post)
    where id = post;
  return null;
end $$;

drop trigger if exists blog_likes_count on blog_likes;
create trigger blog_likes_count
  after insert or delete on blog_likes
  for each row execute function count_blog_likes();

-- Tell the API about the new tables and columns right away.
notify pgrst, 'reload schema';
