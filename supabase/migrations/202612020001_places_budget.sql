-- Owner approved $100/month. Reserve at published undiscounted USD rates,
-- without relying on free allowances; $90 leaves a $10 billing buffer.
-- This ledger covers this backend, not other keys/projects or Google invoices.
begin;
create table public.places_monthly_budget (
  month date primary key,
  reserved_microusd bigint not null default 0 check (reserved_microusd >= 0),
  limit_microusd bigint not null default 90000000 check (limit_microusd > 0)
);
alter table public.places_monthly_budget enable row level security;
revoke all on public.places_monthly_budget from public, anon, authenticated;

-- Before this migration the backend allowed at most 300 calls/day.
-- Conservatively reserve every elapsed UTC day (including today) at the
-- highest possible current rate, $0.04/call, since older day buckets expire.
insert into public.places_monthly_budget(month, reserved_microusd)
values (
  date_trunc('month', now() at time zone 'UTC')::date,
  least(90000000, extract(day from now() at time zone 'UTC')::bigint * 300 * 40000)
);

create function public.reserve_restaurant_request(subject uuid, request_kind text, daily_limit integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  utc_now timestamp := now() at time zone 'UTC';
  month_start date := date_trunc('month', utc_now)::date;
  day_key text := 'day:' || to_char(utc_now, 'YYYYMMDD');
  minute_key text := 'minute:' || subject::text || ':' || to_char(utc_now, 'YYYYMMDDHH24MI');
  minute_count integer;
  day_count integer;
  cost bigint;
  spend bigint;
  spend_limit bigint;
begin
  if subject is null or daily_limit is null or daily_limit < 1 then
    raise exception 'Invalid request quota';
  end if;
  cost := case request_kind
    when 'search' then 35000
    when 'city_lookup' then 32000
    when 'details_basic' then 20000
    when 'details_full' then 25000
    when 'photo' then 7000
    when 'legacy' then 40000
    else null end;
  if cost is null then raise exception 'Unknown request kind'; end if;
  delete from public.request_buckets where expires_at < now();
  insert into public.request_buckets values (minute_key, 1, now() + interval '2 minutes')
  on conflict(bucket) do update set count = public.request_buckets.count + 1
  returning count into minute_count;
  if minute_count > 60 then return 'rate'; end if;

  insert into public.places_monthly_budget(month) values(month_start)
  on conflict(month) do nothing;
  -- All admissions serialize on one monthly row, including legacy callers.
  select reserved_microusd, limit_microusd into spend, spend_limit
    from public.places_monthly_budget where month = month_start for update;
  if spend + cost > spend_limit then return 'budget'; end if;
  select count into day_count from public.request_buckets where bucket = day_key;
  if coalesce(day_count, 0) >= least(daily_limit, 3000) then return 'daily'; end if;

  insert into public.request_buckets values (
    day_key, 1, (date_trunc('day', utc_now) at time zone 'UTC') + interval '1 day'
  ) on conflict(bucket) do update set count = public.request_buckets.count + 1;
  update public.places_monthly_budget set reserved_microusd = spend + cost
    where month = month_start;
  -- No refunds: failed upstream calls can still be billable.
  return 'ok';
end $$;
revoke all on function public.reserve_restaurant_request(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.reserve_restaurant_request(uuid,text,integer) to service_role;

-- Protect in-flight/previous function versions too; keep their boolean contract.
create or replace function public.take_restaurant_quota(subject uuid, daily_limit integer default 100)
returns boolean language sql security definer set search_path = '' as $$
  select public.reserve_restaurant_request(subject, 'legacy', daily_limit) = 'ok';
$$;
revoke all on function public.take_restaurant_quota(uuid,integer) from public, anon, authenticated;
grant execute on function public.take_restaurant_quota(uuid,integer) to service_role;
commit;
