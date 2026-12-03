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

-- Nightly at 21:40 UTC = 03:10 IST. Skipped quietly if pg_cron isn't available on this project.
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'ndf-compact-old-data';
  perform cron.schedule('ndf-compact-old-data', '40 21 * * *', 'select public.compact_old_data()');
exception when others then raise notice 'pg_cron not available: run select public.compact_old_data() by hand monthly';
end $$;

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
