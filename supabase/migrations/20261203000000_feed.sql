-- Feed: members share their challenge progress card. Nothing else can be posted: no text, no photos, no links.
-- A post is a small snapshot of numbers the app already has, plus one quote picked from the app's own list.
-- One post per member per day. Others can cheer (one cheer each). Posts older than 6 months are deleted.
-- Admins can also post announcements: text only, marked normal / important / alert, and can pin them to the top.

create table if not exists public.posts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  challenge_id uuid references public.challenges (id) on delete set null,
  day          date not null,                      -- the member's own date when posting
  kind         text not null check (kind in ('progress', 'finished', 'announcement')),
  quote        smallint not null default 0 check (quote between 0 and 30),
  card         jsonb check (pg_column_size(card) < 2000),
  body         text check (char_length(body) <= 800),
  priority     text not null default 'normal' check (priority in ('normal', 'important', 'alert')),
  pinned       boolean not null default false,
  created_at   timestamptz not null default now(),
  check ((kind = 'announcement' and body is not null) or (kind <> 'announcement' and card is not null))
);
-- One card a day per member (announcements don't count).
create unique index if not exists posts_one_card_a_day on public.posts (user_id, day) where kind <> 'announcement';
create index if not exists posts_created on public.posts (created_at desc);
alter table public.posts enable row level security;

create table if not exists public.post_cheers (
  post_id    bigint not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_cheers enable row level security;

drop policy if exists "posts: read recent" on public.posts;
create policy "posts: read recent" on public.posts for select to authenticated using (created_at > now() - interval '180 days' or pinned);
drop policy if exists "posts: add own" on public.posts;
create policy "posts: add own" on public.posts for insert to authenticated
  with check (user_id = auth.uid()
    and (kind <> 'announcement' or public.is_admin())
    and (pinned = false or public.is_admin())
    and day between (now() at time zone 'Etc/GMT+12')::date and (now() at time zone 'Etc/GMT-14')::date
    and (challenge_id is null or exists (select 1 from public.challenge_members m where m.challenge_id = posts.challenge_id and m.user_id = auth.uid())));
drop policy if exists "posts: admin pin" on public.posts;
create policy "posts: admin pin" on public.posts for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "posts: delete own or admin" on public.posts;
create policy "posts: delete own or admin" on public.posts for delete to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "cheers: read" on public.post_cheers;
create policy "cheers: read" on public.post_cheers for select to authenticated using (true);
drop policy if exists "cheers: own" on public.post_cheers;
create policy "cheers: own" on public.post_cheers for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop function if exists public.feed(bigint);
-- The feed, pinned first, then newest, 30 at a time. Only a first name and city are shown with a post.
create or replace function public.feed(before_id bigint default null)
returns table (id bigint, user_id uuid, name text, city text, challenge_id uuid, day date, kind text, quote smallint, card jsonb,
               body text, priority text, pinned boolean, created_at timestamptz, cheers int, cheered boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.user_id, split_part(coalesce(pr.full_name, 'Member'), ' ', 1), pr.city, p.challenge_id, p.day, p.kind, p.quote, p.card,
         p.body, p.priority, p.pinned, p.created_at,
         (select count(*)::int from public.post_cheers c where c.post_id = p.id),
         exists (select 1 from public.post_cheers c where c.post_id = p.id and c.user_id = auth.uid())
    from public.posts p join public.profiles pr on pr.id = p.user_id
   where (p.created_at > now() - interval '180 days' or p.pinned) and (before_id is null or p.id < before_id)
   order by p.pinned desc, p.id desc limit 30;
$$;
grant execute on function public.feed(bigint) to authenticated;

-- Six months of posts (the nightly clean-up from 2026-12-02 calls this too).
create or replace function public.purge_old_posts() returns int
language sql security definer set search_path = public as $$
  with d as (delete from public.posts where created_at < now() - interval '180 days' and not pinned returning 1) select count(*)::int from d;
$$;
revoke execute on function public.purge_old_posts() from public, anon, authenticated;
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'ndf-purge-posts';
  perform cron.schedule('ndf-purge-posts', '45 21 * * *', 'select public.purge_old_posts()');
exception when others then raise notice 'pg_cron not available';
end $$;

notify pgrst, 'reload schema';

-- Card photos: ONE photo per member (card-photos/<user id>/card.jpg), replaced when they pick a new one, so
-- storage stays small (about 1,500 members × ~80 KB). Anyone can view; only the owner can change theirs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-photos', 'card-photos', true, 400000, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 400000, allowed_mime_types = array['image/jpeg'];
drop policy if exists "card photos: own folder" on storage.objects;
create policy "card photos: own folder" on storage.objects for all to authenticated
  using (bucket_id = 'card-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'card-photos' and (storage.foldername(name))[1] = auth.uid()::text);
