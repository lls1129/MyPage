-- Blog posts written on the site (/admin/blog).
--
-- Before this the blog was a list of files in the code (content/blog). The
-- post that was there moves into the table, so it can be edited like any
-- other. Without the table the site keeps showing the files.
--
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run: the post is
-- only added when the table is made.

do $$
begin
  if to_regclass('public.blog_posts') is null then
    create table blog_posts (
      id uuid primary key default gen_random_uuid(),
      -- The last part of its address: /blog/<slug>
      slug text not null,
      title text not null default '',
      -- Markdown.
      body text not null default '',
      excerpt text not null default '',
      tags text[] not null default '{}',
      read_minutes int not null default 1,
      -- The day it carries. Drafts may leave it open.
      posted_on date,
      published boolean not null default false,
      -- "Recently deleted", like photos.
      removed_at timestamptz,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      check (not published or posted_on is not null)
    );

    insert into blog_posts (slug, title, posted_on, excerpt, tags, read_minutes, published, body)
    values (
      'staying-soft',
      'On staying soft in a sharp year',
      '2026-05-04',
      'A short note about keeping kindness intact when the world keeps trying to teach you the opposite.',
      '{soft,thoughts}',
      6,
      true,
      $post$It's easy, in a year that asks a lot of you, to start filing the edges off yourself — to mistake hardness for strength and quietness for peace. I keep having to remind myself that *soft* is not the same as *fragile*.

## the smallest practice

The thing that helps me most isn't a system. It's a list of small, unremarkable things I keep doing on purpose:

- write down one nice thing someone did, before I forget
- water the basil even when it looks fine
- text back, even if it's a week late
- look at the moon, on purpose, at least once a week

None of those are coping mechanisms. They're closer to little promises I make to the version of myself who tends this corner of the internet.

## what staying soft costs

I won't pretend it's free. Staying open means staying tender. Some weeks that tenderness gets bumped into and it bruises and I want to climb inside a shell for a while. So I do — for an evening, sometimes a weekend.

> Rest is not the opposite of softness. It's how softness lasts.

Then I come back out and water the basil again.

## a tiny manifesto

If you're reading this and your year has been a lot too: you are allowed to be both careful and warm. You are allowed to protect yourself without becoming guarded. You are allowed to keep the parts of yourself that the world doesn't always reward.

I think the world needs them, actually. ✿$post$
    );
  end if;
end $$;

-- One post per address (deleted ones don't count).
create unique index if not exists blog_posts_slug_idx
  on blog_posts (slug) where removed_at is null;
create index if not exists blog_posts_posted_idx
  on blog_posts (posted_on desc);

-- Visitors can read published posts and nothing else. Writing goes through
-- the site's own server.
alter table blog_posts enable row level security;
drop policy if exists "public can read published posts" on blog_posts;
create policy "public can read published posts" on blog_posts
  for select
  using (published and removed_at is null);

-- Since October 2026 Supabase no longer opens new tables to the site by
-- itself.
grant select on blog_posts to anon, authenticated;
grant all on blog_posts to service_role;
