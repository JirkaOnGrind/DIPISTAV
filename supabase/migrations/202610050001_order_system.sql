create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  flow text not null check (flow in ('order', 'pergola_inquiry')),
  status text not null default 'new' check (status in ('new', 'in_progress', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  street text not null default '',
  city text not null default '',
  postcode text not null default '' check (postcode = '' or postcode ~ '^[0-9]{5}$'),
  is_business boolean not null default false,
  company jsonb,
  fulfillment text check (fulfillment is null or fulfillment in ('pickup', 'delivery')),
  payment text check (payment is null or payment in ('cash', 'card')),
  title text not null,
  subtotal_czk bigint check (subtotal_czk is null or subtotal_czk >= 0),
  shipping_cost_czk bigint not null default 0 check (shipping_cost_czk >= 0),
  total_czk bigint check (total_czk is null or total_czk >= 0),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  shipping jsonb,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object')
);

create index if not exists entries_created_at_idx on public.entries (created_at desc);
create index if not exists entries_status_created_at_idx on public.entries (status, created_at desc);
create index if not exists entries_flow_created_at_idx on public.entries (flow, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists entries_set_updated_at on public.entries;
create trigger entries_set_updated_at
before update on public.entries
for each row execute function public.set_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.admin_users enable row level security;
alter table public.entries enable row level security;
alter table public.admin_users force row level security;
alter table public.entries force row level security;

revoke all on public.admin_users from anon, authenticated;
revoke all on public.entries from anon, authenticated;
grant select on public.admin_users to authenticated;
grant select on public.entries to authenticated;
grant update (status) on public.entries to authenticated;

drop policy if exists admin_users_read_self on public.admin_users;
create policy admin_users_read_self
on public.admin_users
for select
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists entries_admin_select on public.entries;
create policy entries_admin_select
on public.entries
for select
to authenticated
using ((select public.is_admin()));

drop policy if exists entries_admin_update on public.entries;
create policy entries_admin_update
on public.entries
for update
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

insert into public.admin_users (user_id, email)
select id, email
from auth.users
where lower(email) = lower('jirkanetrh06@gmail.com')
on conflict (user_id) do update set email = excluded.email;
