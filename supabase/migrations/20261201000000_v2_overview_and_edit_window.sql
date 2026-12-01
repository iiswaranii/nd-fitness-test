-- Version 2 of the app.
-- 1) challenge_overview(cid): totals for the "Everyone" dashboard of a challenge. Only counts leave the
--    database (never a name, birthday or gender of one person). Gender and age split are only given when
--    at least 5 people have joined, so nobody can be picked out of a tiny group.
-- 2) Members may fill in or correct habit days up to 7 days back (was 4).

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
  using (user_id = auth.uid() and day >= (now() at time zone 'Etc/GMT+12')::date - 7)
  with check (
    user_id = auth.uid()
    and day between (now() at time zone 'Etc/GMT+12')::date - 7 and (now() at time zone 'Etc/GMT-14')::date
    and exists (
      select 1 from public.challenge_members m join public.challenges c on c.id = m.challenge_id
       where m.challenge_id = habit_logs.challenge_id and m.user_id = auth.uid()
         and habit_logs.day between c.start_date and c.end_date
    )
  );

notify pgrst, 'reload schema';
