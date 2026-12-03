-- ===== 20261114000000_manual_and_screenshot_activities.sql =====
-- Activities without Strava: members can add a walk, run or ride by hand, or from a screenshot of another
-- fitness app (Google Fit, Samsung Health, Apple Health…). The app reads the screenshot on the phone and the
-- member checks the numbers before saving. Steps are kept when given.

alter table public.activities add column if not exists steps int;
alter table public.activities drop constraint if exists activities_source_check;
alter table public.activities add constraint activities_source_check check (source in ('sync', 'link', 'manual', 'screenshot'));

-- Ids for activities that aren't from Strava: negative, so they never collide with Strava's ids.
create sequence if not exists public.manual_activity_seq;

create or replace function public.add_manual_activity(
  p_sport text, p_date date, p_time time, p_km numeric, p_steps int, p_moving_s int, p_source text default 'manual'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  spk numeric := case p_sport when 'run' then 1100 else 1300 end;   -- average steps per km
  km numeric;
  act public.activities%rowtype;
begin
  if me is null then raise exception 'Please log in again.'; end if;
  if p_sport not in ('walk', 'run', 'ride') then raise exception 'Choose walk, run or ride.'; end if;
  if p_source not in ('manual', 'screenshot') then raise exception 'Unknown source.'; end if;
  -- Today (anywhere on Earth) back to 31 days ago, so a whole challenge month can be filled in.
  if p_date > (now() at time zone 'Etc/GMT-14')::date or p_date < (now() at time zone 'Etc/GMT+12')::date - 31 then
    raise exception 'You can add activities from the last 31 days.';
  end if;
  if p_steps is not null and (p_steps < 0 or p_steps > 100000) then raise exception 'Steps should be between 0 and 100,000.'; end if;
  if p_sport = 'ride' and p_steps is not null then raise exception 'Steps don’t apply to rides.'; end if;
  km := coalesce(nullif(p_km, 0), case when p_steps is not null then p_steps / spk end);
  if km is null or km <= 0 then raise exception 'Add the distance or the steps.'; end if;
  if km > (case p_sport when 'ride' then 400 else 100 end) then raise exception 'That distance looks too long for one activity.'; end if;
  if p_moving_s is not null and (p_moving_s < 0 or p_moving_s > 86400) then raise exception 'Check the time.'; end if;

  insert into public.activities (id, user_id, sport, name, start_utc, local_date, local_time, distance_m, moving_s, elapsed_s, elev_m, source, steps)
  values (-nextval('public.manual_activity_seq'), me, p_sport,
          case p_sport when 'walk' then 'Walk' when 'run' then 'Run' else 'Ride' end || case p_source when 'screenshot' then ' (from screenshot)' else ' (added by hand)' end,
          now(), p_date, coalesce(p_time, '12:00'), round(km * 1000), coalesce(p_moving_s, 0), coalesce(p_moving_s, 0), null, p_source, p_steps)
  returning * into act;
  return to_jsonb(act);
end $$;
revoke execute on function public.add_manual_activity(text, date, time, numeric, int, int, text) from public, anon;
grant execute on function public.add_manual_activity(text, date, time, numeric, int, int, text) to authenticated;

-- Disconnecting Strava removes only Strava activities, never ones added by hand or from a screenshot.
create or replace function public.purge_strava_activities() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.strava_connected and not new.strava_connected then
    delete from public.activities where user_id = new.id and source in ('sync', 'link');
  end if;
  return new;
end $$;

-- Leaderboards carry steps and where each activity came from.
drop function if exists public.challenge_board(uuid);
create or replace function public.challenge_board(cid uuid)
returns table (user_id uuid, name text, city text, country text, tz text, activities jsonb, logs jsonb)
language plpgsql stable security definer set search_path = public as $$
declare c public.challenges%rowtype;
begin
  select * into c from public.challenges where id = cid;
  if not found then return; end if;
  if not (public.is_admin()
          or exists (select 1 from public.challenge_members where challenge_id = cid and challenge_members.user_id = auth.uid())
          or (not c.cancelled and (now() at time zone 'Etc/GMT-14')::date >= c.start_date)) then
    raise exception 'This leaderboard opens when the challenge starts';
  end if;
  return query
  select m.user_id, coalesce(p.full_name, 'Member'), p.city, p.country, p.tz,
    case when c.category = 'activity' then coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id::text, 'sport', a.sport, 'name', '', 'date', a.local_date, 'time', to_char(a.local_time, 'HH24:MI'),
             'km', a.distance_m / 1000.0, 'moving_s', a.moving_s, 'elapsed_s', a.elapsed_s, 'elev_m', null, 'source', a.source, 'steps', a.steps))
        from public.activities a
       where a.user_id = m.user_id and a.sport = c.sport and a.local_date between c.start_date and c.end_date
         and public.activity_counts(a.removed_at, c.end_date)), '[]'::jsonb)
    else '[]'::jsonb end,
    case when c.category = 'habit' then coalesce((
      select jsonb_agg(jsonb_build_object('challenge_id', l.challenge_id, 'date', l.day, 'value', l.value, 'entries', '[]'::jsonb))
        from public.habit_logs l where l.user_id = m.user_id and l.challenge_id = cid), '[]'::jsonb)
    else '[]'::jsonb end
  from public.challenge_members m join public.profiles p on p.id = m.user_id
  where m.challenge_id = cid;
end $$;
grant execute on function public.challenge_board(uuid) to authenticated;

notify pgrst, 'reload schema';


-- ===== 20261201000000_v2_overview_and_edit_window.sql =====
-- Version 2 of the app.
-- 1) challenge_overview(cid): totals for the "Everyone" dashboard of a challenge. Only counts leave the
--    database (never a name, birthday or gender of one person). Gender and age split are only given when
--    at least 5 people have joined, so nobody can be picked out of a tiny group.
-- 2) Members may fill in or correct any day of a challenge they joined, from its first day to today
--    (was: only the last 4 days).

create or replace function public.challenge_overview(cid uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c public.challenges%rowtype;
  n int;
  res jsonb;
begin
  select * into c from public.challenges where id = cid;
  if not found then return null; end if;
  if not (public.is_admin()
          or exists (select 1 from public.challenge_members where challenge_id = cid and challenge_members.user_id = auth.uid())
          or (not c.cancelled and (now() at time zone 'Etc/GMT-14')::date >= c.start_date)) then
    raise exception 'This overview opens when the challenge starts';
  end if;

  select count(*) into n from public.challenge_members where challenge_id = cid;
  res := jsonb_build_object('members', n);

  res := res || jsonb_build_object('places', coalesce((
    select jsonb_agg(jsonb_build_object('name', x.place, 'n', x.k) order by x.k desc)
      from (select coalesce(nullif(p.state, ''), nullif(p.country, ''), 'Other') as place, count(*) as k
              from public.challenge_members m join public.profiles p on p.id = m.user_id
             where m.challenge_id = cid group by 1 order by 2 desc limit 6) x), '[]'::jsonb));

  if n >= 5 then
    res := res || jsonb_build_object('gender', (
      select jsonb_build_object(
        'male',   count(*) filter (where p.gender = 'male'),
        'female', count(*) filter (where p.gender = 'female'),
        'other',  count(*) filter (where p.gender is null or p.gender not in ('male', 'female')))
        from public.challenge_members m join public.profiles p on p.id = m.user_id where m.challenge_id = cid));
    res := res || jsonb_build_object('ages', (
      select jsonb_build_object(
        'Under 18', count(*) filter (where a < 18),
        '18–29',    count(*) filter (where a between 18 and 29),
        '30–44',    count(*) filter (where a between 30 and 44),
        '45–59',    count(*) filter (where a between 45 and 59),
        '60+',      count(*) filter (where a >= 60),
        'Not given', count(*) filter (where a is null))
        from (select date_part('year', age(current_date, h.dob))::int as a
                from public.challenge_members m left join public.profile_health h on h.user_id = m.user_id
               where m.challenge_id = cid) t));
  end if;
  return res;
end $$;
grant execute on function public.challenge_overview(uuid) to authenticated;

drop policy if exists "logs: write own" on public.habit_logs;
create policy "logs: write own" on public.habit_logs
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and day <= (now() at time zone 'Etc/GMT-14')::date
    and exists (
      select 1 from public.challenge_members m join public.challenges c on c.id = m.challenge_id
       where m.challenge_id = habit_logs.challenge_id and m.user_id = auth.uid()
         and habit_logs.day between c.start_date and c.end_date
    )
  );

notify pgrst, 'reload schema';


-- ===== 20261202000000_retention_and_overview_v2.sql =====
-- Keep the database small as the app grows (about 1,000–1,500 members a month, 3–4 challenges a month).
--
-- 1) A finished challenge is packed into ONE small row per member (challenge_archive) 30 days after it ends.
--    The day-by-day rows for it are then deleted. Leaderboards, results and trophies keep working from the
--    packed row, so nothing changes for members.
-- 2) Nothing older than a year is kept: challenges that ended over 365 days ago (with their members and
--    packed rows) and activities dated over 365 days ago are deleted.
-- 3) This runs every night at 03:10 India time (pg_cron), and can be run by hand: select public.compact_old_data();
-- 4) habit_logs.met: the app now saves whether the day's goal was met, so the Everyone dashboard can be
--    counted inside the database instead of sending every member's days to every phone.
-- 5) challenge_overview(cid) now also returns daily participation, progress stages and the group total.

alter table public.habit_logs add column if not exists met boolean;
alter table public.challenges add column if not exists archived_at timestamptz;

create table if not exists public.challenge_archive (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  -- habit:    {"v": [value or null for day 1, day 2, …], "m": [true/false/null, …]}
  -- activity: {"a": [[id, day number, km, moving seconds, steps], …]}
  data         jsonb not null,
  primary key (challenge_id, user_id)
);
alter table public.challenge_archive enable row level security;
drop policy if exists "archive: read own or admin" on public.challenge_archive;
create policy "archive: read own or admin" on public.challenge_archive
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.archive_challenge(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c public.challenges%rowtype; n int;
begin
  select * into c from public.challenges where id = cid;
  if not found or c.archived_at is not null then return; end if;
  n := c.end_date - c.start_date + 1;
  if c.category = 'habit' then
    insert into public.challenge_archive (challenge_id, user_id, data)
    select cid, m.user_id, jsonb_build_object(
      'v', (select jsonb_agg(l.value order by g.i) from generate_series(0, n - 1) g(i)
              left join public.habit_logs l on l.user_id = m.user_id and l.challenge_id = cid and l.day = c.start_date + g.i),
      'm', (select jsonb_agg(l.met order by g.i) from generate_series(0, n - 1) g(i)
              left join public.habit_logs l on l.user_id = m.user_id and l.challenge_id = cid and l.day = c.start_date + g.i))
    from public.challenge_members m where m.challenge_id = cid
    on conflict (challenge_id, user_id) do update set data = excluded.data;
    delete from public.habit_logs where challenge_id = cid;
  else
    insert into public.challenge_archive (challenge_id, user_id, data)
    select cid, m.user_id, jsonb_build_object('a', coalesce((
      select jsonb_agg(jsonb_build_array(a.id::text, a.local_date - c.start_date, round((a.distance_m / 1000.0)::numeric, 3), a.moving_s, a.steps) order by a.local_date)
        from public.activities a
       where a.user_id = m.user_id and a.sport = c.sport and a.local_date between c.start_date and c.end_date
         and public.activity_counts(a.removed_at, c.end_date)), '[]'::jsonb))
    from public.challenge_members m where m.challenge_id = cid
    on conflict (challenge_id, user_id) do update set data = excluded.data;
  end if;
  update public.challenges set archived_at = now() where id = cid;
end $$;
revoke execute on function public.archive_challenge(uuid) from public, anon, authenticated;

create or replace function public.compact_old_data() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; packed int := 0; acts int; chs int;
begin
  for r in select id from public.challenges
            where archived_at is null and end_date < current_date - 30 loop
    perform public.archive_challenge(r.id); packed := packed + 1;
  end loop;
  delete from public.activities where local_date < current_date - 365;
  get diagnostics acts = row_count;
  delete from public.challenges where end_date < current_date - 365;
  get diagnostics chs = row_count;
  return jsonb_build_object('challenges_packed', packed, 'activities_deleted', acts, 'challenges_deleted', chs);
end $$;
revoke execute on function public.compact_old_data() from public, anon, authenticated;

-- (Nightly clean-up is NOT switched on yet: it deletes old data. Turn on later with
--   select cron.schedule('ndf-compact-old-data', '40 21 * * *', 'select public.compact_old_data()');)

-- The leaderboard reads packed challenges from the archive, in the same shape as before.
drop function if exists public.challenge_board(uuid);
create or replace function public.challenge_board(cid uuid)
returns table (user_id uuid, name text, city text, country text, tz text, activities jsonb, logs jsonb)
language plpgsql stable security definer set search_path = public as $$
declare c public.challenges%rowtype;
begin
  select * into c from public.challenges where id = cid;
  if not found then return; end if;
  if not (public.is_admin()
          or exists (select 1 from public.challenge_members where challenge_id = cid and challenge_members.user_id = auth.uid())
          or (not c.cancelled and (now() at time zone 'Etc/GMT-14')::date >= c.start_date)) then
    raise exception 'This leaderboard opens when the challenge starts';
  end if;
  if c.archived_at is not null then
    return query
    select m.user_id, coalesce(p.full_name, 'Member'), p.city, p.country, p.tz,
      case when c.category = 'activity' then coalesce((
        select jsonb_agg(jsonb_build_object('id', x->>0, 'sport', c.sport, 'name', '', 'date', c.start_date + (x->>1)::int, 'time', '00:00',
               'km', (x->>2)::numeric, 'moving_s', coalesce((x->>3)::int, 0), 'elapsed_s', coalesce((x->>3)::int, 0), 'elev_m', null, 'source', 'link', 'steps', (x->>4)::int))
          from jsonb_array_elements(ar.data->'a') x), '[]'::jsonb) else '[]'::jsonb end,
      case when c.category = 'habit' then coalesce((
        select jsonb_agg(jsonb_build_object('challenge_id', cid, 'date', c.start_date + (g.i - 1)::int, 'value', (g.v #>> '{}')::numeric, 'entries', '[]'::jsonb))
          from jsonb_array_elements(ar.data->'v') with ordinality g(v, i) where jsonb_typeof(g.v) = 'number'), '[]'::jsonb) else '[]'::jsonb end
    from public.challenge_members m join public.profiles p on p.id = m.user_id
    left join public.challenge_archive ar on ar.challenge_id = cid and ar.user_id = m.user_id
    where m.challenge_id = cid;
    return;
  end if;
  return query
  select m.user_id, coalesce(p.full_name, 'Member'), p.city, p.country, p.tz,
    case when c.category = 'activity' then coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id::text, 'sport', a.sport, 'name', '', 'date', a.local_date, 'time', to_char(a.local_time, 'HH24:MI'),
             'km', a.distance_m / 1000.0, 'moving_s', a.moving_s, 'elapsed_s', a.elapsed_s, 'elev_m', null, 'source', a.source, 'steps', a.steps))
        from public.activities a
       where a.user_id = m.user_id and a.sport = c.sport and a.local_date between c.start_date and c.end_date
         and public.activity_counts(a.removed_at, c.end_date)), '[]'::jsonb)
    else '[]'::jsonb end,
    case when c.category = 'habit' then coalesce((
      select jsonb_agg(jsonb_build_object('challenge_id', l.challenge_id, 'date', l.day, 'value', l.value, 'entries', '[]'::jsonb))
        from public.habit_logs l where l.user_id = m.user_id and l.challenge_id = cid), '[]'::jsonb)
    else '[]'::jsonb end
  from public.challenge_members m join public.profiles p on p.id = m.user_id
  where m.challenge_id = cid;
end $$;
grant execute on function public.challenge_board(uuid) to authenticated;

-- The member's own packed challenges, so their finished results keep showing after the day rows are gone.
create or replace function public.my_archive()
returns table (challenge_id uuid, category text, sport text, start_date date, data jsonb)
language sql stable security definer set search_path = public as $$
  select ar.challenge_id, c.category, c.sport, c.start_date, ar.data
    from public.challenge_archive ar join public.challenges c on c.id = ar.challenge_id
   where ar.user_id = auth.uid();
$$;
grant execute on function public.my_archive() to authenticated;

-- Everyone dashboard, counted in the database (counts only, never one person's details).
create or replace function public.challenge_overview(cid uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c public.challenges%rowtype;
  n int;
  last date;
  res jsonb;
begin
  select * into c from public.challenges where id = cid;
  if not found then return null; end if;
  if not (public.is_admin()
          or exists (select 1 from public.challenge_members where challenge_id = cid and challenge_members.user_id = auth.uid())
          or (not c.cancelled and (now() at time zone 'Etc/GMT-14')::date >= c.start_date)) then
    raise exception 'This overview opens when the challenge starts';
  end if;

  select count(*) into n from public.challenge_members where challenge_id = cid;
  last := least(c.end_date, (now() at time zone 'Etc/GMT-14')::date);
  res := jsonb_build_object('members', n);

  res := res || jsonb_build_object('places', coalesce((
    select jsonb_agg(jsonb_build_object('name', x.place, 'n', x.k) order by x.k desc)
      from (select coalesce(nullif(p.state, ''), nullif(p.country, ''), 'Other') as place, count(*) as k
              from public.challenge_members m join public.profiles p on p.id = m.user_id
             where m.challenge_id = cid group by 1 order by 2 desc limit 6) x), '[]'::jsonb));

  -- Per member: what they did each day (live challenges only; packed ones use the leaderboard instead).
  if c.archived_at is null and last >= c.start_date then
    if c.category = 'activity' then
      with per as (
        select a.user_id, a.local_date d, sum(a.distance_m) / 1000.0 km
          from public.activities a join public.challenge_members m on m.user_id = a.user_id and m.challenge_id = cid
         where a.sport = c.sport and a.local_date between c.start_date and last and public.activity_counts(a.removed_at, c.end_date)
         group by 1, 2),
      tot as (select m.user_id, coalesce(sum(per.km), 0) v from public.challenge_members m left join per on per.user_id = m.user_id where m.challenge_id = cid group by 1)
      select res
        || jsonb_build_object('daily', (select jsonb_agg((select count(*) from per where per.d = g.d) order by g.d) from generate_series(c.start_date, last, '1 day') g(d)))
        || jsonb_build_object('total', (select round(coalesce(sum(v), 0)::numeric, 1) from tot))
        || jsonb_build_object('stages', (select jsonb_build_array(
             count(*) filter (where v < c.target * .25), count(*) filter (where v >= c.target * .25 and v < c.target * .5),
             count(*) filter (where v >= c.target * .5 and v < c.target * .75), count(*) filter (where v >= c.target * .75 and v < c.target),
             count(*) filter (where v >= c.target)) from tot))
      into res;
    else
      with per as (
        select l.user_id, l.day d from public.habit_logs l
         where l.challenge_id = cid and l.day between c.start_date and last and coalesce(l.met, l.value > 0)),
      tot as (select m.user_id, count(per.d) v from public.challenge_members m left join per on per.user_id = m.user_id where m.challenge_id = cid group by 1)
      select res
        || jsonb_build_object('daily', (select jsonb_agg((select count(*) from per where per.d = g.d) order by g.d) from generate_series(c.start_date, last, '1 day') g(d)))
        || jsonb_build_object('total', (select coalesce(sum(v), 0) from tot))
        || jsonb_build_object('stages', (select jsonb_build_array(
             count(*) filter (where v < c.target * .25), count(*) filter (where v >= c.target * .25 and v < c.target * .5),
             count(*) filter (where v >= c.target * .5 and v < c.target * .75), count(*) filter (where v >= c.target * .75 and v < c.target),
             count(*) filter (where v >= c.target)) from tot))
      into res;
    end if;
  end if;

  if n >= 5 then
    res := res || jsonb_build_object('gender', (
      select jsonb_build_object(
        'male',   count(*) filter (where p.gender = 'male'),
        'female', count(*) filter (where p.gender = 'female'),
        'other',  count(*) filter (where p.gender is null or p.gender not in ('male', 'female')))
        from public.challenge_members m join public.profiles p on p.id = m.user_id where m.challenge_id = cid));
    res := res || jsonb_build_object('ages', (
      select jsonb_build_object(
        'Under 18', count(*) filter (where a < 18),
        '18–29',    count(*) filter (where a between 18 and 29),
        '30–44',    count(*) filter (where a between 30 and 44),
        '45–59',    count(*) filter (where a between 45 and 59),
        '60+',      count(*) filter (where a >= 60),
        'Not given', count(*) filter (where a is null))
        from (select date_part('year', age(current_date, h.dob))::int as a
                from public.challenge_members m left join public.profile_health h on h.user_id = m.user_id
               where m.challenge_id = cid) t));
  end if;
  return res;
end $$;
grant execute on function public.challenge_overview(uuid) to authenticated;

create index if not exists activities_user_sport_date on public.activities (user_id, sport, local_date);
create index if not exists habit_logs_challenge_day on public.habit_logs (challenge_id, day);

notify pgrst, 'reload schema';


-- ===== 20261203000000_feed.sql =====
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
