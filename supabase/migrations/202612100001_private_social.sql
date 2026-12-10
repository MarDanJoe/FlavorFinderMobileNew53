-- Private social foundation. Prepared locally; deploy only after permission tests.
create table public.social_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (length(trim(display_name)) between 1 and 40),
  created_at timestamptz not null default now()
);
create table public.friendships (
  requester uuid not null references public.social_profiles on delete cascade,
  recipient uuid not null references public.social_profiles on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (requester, recipient), check(requester <> recipient)
);
create unique index friendship_pair on public.friendships(least(requester,recipient),greatest(requester,recipient));
create table public.social_blocks (
  blocker uuid not null references public.social_profiles on delete cascade,
  blocked uuid not null references public.social_profiles on delete cascade,
  primary key(blocker,blocked), check(blocker <> blocked)
);
create function public.social_blocked(a uuid,b uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.social_blocks where (blocker=a and blocked=b) or (blocker=b and blocked=a))
$$;
create function public.social_friends(a uuid,b uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not public.social_blocked(a,b) and exists(select 1 from public.friendships where accepted and ((requester=a and recipient=b) or(requester=b and recipient=a)))
$$;
create function public.registered_social_user() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=auth.uid() and is_anonymous=false)
$$;
create table public.dining_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.social_profiles on delete cascade,
  place_id text not null check(length(place_id) between 1 and 256 and place_id ~ '^[A-Za-z0-9_-]+$'),
  -- User-authored label; never copy provider photos or reviews into social storage.
  place_label text not null check(length(trim(place_label)) between 1 and 120),
  visited_on date not null default current_date,
  share_with_friends boolean not null default false,
  ambiance smallint check(ambiance between 1 and 5),
  service smallint check(service between 1 and 5),
  food_quality smallint check(food_quality between 1 and 5),
  value_for_money smallint check(value_for_money between 1 and 5),
  overall smallint check(overall between 1 and 5),
  created_at timestamptz not null default now()
);
-- No free-text posts in the first iteration; reporting is still available.
create table public.social_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references auth.users on delete cascade,
  visit_id uuid references public.dining_visits on delete set null,
  reported_user uuid references auth.users on delete set null,
  reason text not null check(length(trim(reason)) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.social_profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.social_blocks enable row level security;
alter table public.dining_visits enable row level security;
alter table public.social_reports enable row level security;
revoke all on public.social_profiles,public.friendships,public.social_blocks,public.dining_visits,public.social_reports from anon,authenticated;
grant select,insert,update,delete on public.social_profiles,public.friendships,public.social_blocks,public.dining_visits to authenticated;
grant select,insert on public.social_reports to authenticated;
create policy profile_read on public.social_profiles for select to authenticated using(user_id=auth.uid() or (not public.social_blocked(auth.uid(),user_id) and exists(select 1 from public.friendships f where (f.requester=auth.uid() and f.recipient=user_id) or (f.recipient=auth.uid() and f.requester=user_id))));
create policy profile_write on public.social_profiles for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and public.registered_social_user());
create policy friendship_read on public.friendships for select to authenticated using(auth.uid() in(requester,recipient));
create policy friendship_request on public.friendships for insert to authenticated with check(requester=auth.uid() and not accepted and public.registered_social_user() and not public.social_blocked(requester,recipient));
create policy friendship_accept on public.friendships for update to authenticated using(recipient=auth.uid()) with check(recipient=auth.uid() and not public.social_blocked(requester,recipient));
-- Participants cannot retarget a relationship via updates.
create function public.freeze_friendship_pair() returns trigger language plpgsql set search_path='' as $$
 begin if new.requester<>old.requester or new.recipient<>old.recipient then raise exception 'Cannot change friendship participants'; end if; return new; end
$$;
create trigger freeze_friendship before update on public.friendships for each row execute function public.freeze_friendship_pair();
create policy friendship_delete on public.friendships for delete to authenticated using(auth.uid() in(requester,recipient));
create policy block_own on public.social_blocks for all to authenticated using(blocker=auth.uid()) with check(blocker=auth.uid() and public.registered_social_user());
create policy visit_read on public.dining_visits for select to authenticated using(user_id=auth.uid() or (share_with_friends and public.social_friends(auth.uid(),user_id)));
create policy visit_write on public.dining_visits for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and public.registered_social_user());
create policy report_read on public.social_reports for select to authenticated using(reporter=auth.uid());
create policy report_insert on public.social_reports for insert to authenticated with check(reporter=auth.uid() and public.registered_social_user() and (visit_id is null or exists(select 1 from public.dining_visits where id=visit_id)));
-- Exact-handle lookup only; never expose email addresses or enumerate all profiles.
create function public.find_social_profile(query_handle text) returns table(user_id uuid,handle text,display_name text) language sql stable security definer set search_path='' as $$
 select p.user_id,p.handle,p.display_name from public.social_profiles p where public.registered_social_user() and p.handle=lower(trim(query_handle)) and not public.social_blocked(auth.uid(),p.user_id) limit 1
$$;
revoke all on function public.find_social_profile(text),public.social_blocked(uuid,uuid),public.social_friends(uuid,uuid),public.registered_social_user() from public;
grant execute on function public.find_social_profile(text),public.social_blocked(uuid,uuid),public.social_friends(uuid,uuid),public.registered_social_user() to authenticated;

-- Blocking also ends pending/accepted connections; unblocking never restores sharing.
create function public.end_blocked_friendship() returns trigger language plpgsql security definer set search_path='' as $$
 begin delete from public.friendships where (requester=new.blocker and recipient=new.blocked) or (requester=new.blocked and recipient=new.blocker); return new; end
$$;
create trigger end_blocked_friendship after insert on public.social_blocks for each row execute function public.end_blocked_friendship();
