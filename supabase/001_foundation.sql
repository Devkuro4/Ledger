-- Draft migration; execute and test on an isolated Supabase project first.
create table public.trading_accounts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 platform text not null check(platform in ('solana','metatrader','simulation')), label text not null,
 public_address text, created_at timestamptz not null default now(), unique(id,user_id)
);
create table public.plans (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 account_id uuid not null, market text not null, side text not null check(side in ('long','short')),
 entry numeric not null check(entry>0), stop numeric not null check(stop>0), target numeric not null check(target>0),
 size numeric not null check(size>0), leverage numeric not null check(leverage>0), rationale text not null,
 committed_at timestamptz not null default now(), supersedes uuid,
 unique(id,user_id), foreign key(account_id,user_id) references public.trading_accounts(id,user_id) on delete cascade,
 foreign key(supersedes,user_id) references public.plans(id,user_id),
 check((side='long' and stop<entry and target>entry) or (side='short' and stop>entry and target<entry))
);
create table public.executions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 account_id uuid not null, source_id text not null, market text not null, side text not null check(side in ('long','short')),
 opened_at timestamptz not null, closed_at timestamptz, entry numeric not null check(entry>0), size numeric not null check(size>0),
 leverage numeric check(leverage>0), exit numeric check(exit>0), pnl numeric, evidence jsonb not null default '{}',
 unique(account_id,source_id), unique(id,user_id), foreign key(account_id,user_id) references public.trading_accounts(id,user_id) on delete cascade
);
create table public.rule_versions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), mode text not null check(mode in ('observer','coach','strict')), rules jsonb not null
);
create table public.evaluations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 plan_id uuid not null, execution_id uuid not null, result jsonb not null, created_at timestamptz not null default now(),
 foreign key(plan_id,user_id) references public.plans(id,user_id) on delete cascade,
 foreign key(execution_id,user_id) references public.executions(id,user_id) on delete cascade
);
create table public.privacy_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 ai_mode text not null default 'disabled' check(ai_mode in ('disabled','standard','personalized')),
 memory_enabled boolean not null default false, mood_analysis boolean not null default false, analytics boolean not null default false
);
do $$ declare t text; begin
 foreach t in array array['trading_accounts','plans','executions','rule_versions','evaluations','privacy_preferences'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy own_read on public.%I for select to authenticated using ((select auth.uid()) = user_id)',t);
 end loop;
end $$;
-- All writes intentionally reserved for a future authenticated server API.
-- Never expose the service role key to a browser. API must enforce ownership,
-- server timestamps, source verification, revision history and idempotency.
