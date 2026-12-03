-- User-editable onboarding preferences only. Trading tables remain read-only until ingestion API.
create table public.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(char_length(display_name) between 1 and 80),
 trading_mode text not null check(trading_mode in ('native','connected','both')),
 experience text not null check(experience in ('beginner','intermediate','advanced')),
 goal text not null default '' check(char_length(goal)<=1000)
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon,authenticated;
grant select,insert,update,delete on public.profiles to authenticated;
create policy own_select on public.profiles for select to authenticated using(auth.uid()=user_id);
create policy own_insert on public.profiles for insert to authenticated with check(auth.uid()=user_id);
create policy own_update on public.profiles for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy own_delete on public.profiles for delete to authenticated using(auth.uid()=user_id);
