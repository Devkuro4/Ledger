-- User-owned, explicitly saved preview journal only; not verified on-chain evidence.
create table if not exists public.preview_journal (
 user_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=262144),
 updated_at timestamptz not null default now()
);
alter table public.preview_journal enable row level security;
revoke all on public.preview_journal from anon, authenticated;
grant select, insert, update, delete on public.preview_journal to authenticated;
create policy preview_read on public.preview_journal for select to authenticated using ((select auth.uid())=user_id);
create policy preview_insert on public.preview_journal for insert to authenticated with check ((select auth.uid())=user_id);
create policy preview_update on public.preview_journal for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy preview_delete on public.preview_journal for delete to authenticated using ((select auth.uid())=user_id);
