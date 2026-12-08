-- Private optional attachments. Account deletion cascades. No public access.
create table if not exists public.snapshot_attachments (
 user_id uuid not null references auth.users(id) on delete cascade,
 execution_id text not null check(char_length(execution_id) between 1 and 340 and execution_id like 'external:snapshot:%'),
 image text not null check(char_length(image)<=350000 and image ~ '^data:image/jpeg;base64,'),
 primary key(user_id, execution_id)
);
alter table public.snapshot_attachments enable row level security;
revoke all on public.snapshot_attachments from anon,authenticated;
grant select,insert,update,delete on public.snapshot_attachments to authenticated;
create policy snapshot_owner on public.snapshot_attachments for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
