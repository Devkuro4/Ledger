-- Read-only configuration audit. This is not an authenticated cross-user test.
select n.nspname, c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='preview_journal';
select policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public' and tablename='preview_journal'
order by policyname;
select grantee, privilege_type from information_schema.role_table_grants
where table_schema='public' and table_name='preview_journal' and grantee in ('anon','authenticated','PUBLIC') order by grantee,privilege_type;
select tgname, tgenabled from pg_trigger where tgrelid='public.preview_journal'::regclass and not tgisinternal;
