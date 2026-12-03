-- Publish user-owned journal changes. Existing SELECT RLS remains enforced.
alter table public.preview_journal enable row level security;
do $$
begin
 if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
   raise exception 'Supabase Realtime publication missing';
 end if;
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='preview_journal') then
   alter publication supabase_realtime add table public.preview_journal;
 end if;
end $$;
