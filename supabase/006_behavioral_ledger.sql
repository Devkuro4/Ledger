-- Keep journal ownership and revision checks while allowing room for personal history.
alter table public.preview_journal
  drop constraint if exists preview_journal_payload_check,
  add constraint preview_journal_payload_check
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 1048576);

-- Invoker privileges and the owner policy govern both the record read and consent.
create or replace function public.lantern_mindset_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'mindsetCheckIns', count(*),
    'highStressCheckIns', count(*) filter (where
      case when jsonb_typeof(entry->'stress') = 'number' then (entry->>'stress')::numeric >= 7 else false end),
    'lowEnergyCheckIns', count(*) filter (where
      case when jsonb_typeof(entry->'energy') = 'number' then (entry->>'energy')::numeric <= 3 else false end)
  )
  from public.preview_journal j
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(j.payload #> '{behavioral,checkIns}') = 'array'
      then j.payload #> '{behavioral,checkIns}' else '[]'::jsonb end
  ) as checks(entry)
  where j.user_id = (select auth.uid())
    and j.payload #> '{behavioral,memory}' = 'true'::jsonb
  having count(*) > 0;
$$;

revoke all on function public.lantern_mindset_summary() from public, anon;
grant execute on function public.lantern_mindset_summary() to authenticated;
