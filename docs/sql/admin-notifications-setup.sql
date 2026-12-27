-- Run this whole file in Supabase SQL Editor. Safe to rerun.
begin;

alter table public.entries add column if not exists deleted_at timestamptz;
grant update (deleted_at) on public.entries to authenticated;

-- UI trash only: the original messages stay untouched in IMAP INBOX.
create table if not exists public.mailbox_message_state (
  source_key text primary key check (source_key ~ '^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$'),
  deleted_at timestamptz
);
alter table public.mailbox_message_state enable row level security;
alter table public.mailbox_message_state force row level security;
revoke all on public.mailbox_message_state from anon, authenticated;
grant select, insert, update on public.mailbox_message_state to service_role;

create or replace function public.set_mailbox_deleted(p_source_key text, p_deleted boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  insert into public.mailbox_message_state(source_key, deleted_at)
  values (p_source_key, case when p_deleted then now() else null end)
  on conflict (source_key) do update set deleted_at = excluded.deleted_at
  returning jsonb_build_object('key', source_key, 'deleted', deleted_at is not null);
$$;
revoke all on function public.set_mailbox_deleted(text, boolean) from public, anon, authenticated;
grant execute on function public.set_mailbox_deleted(text, boolean) to service_role;

-- Read state is shared by administrators and survives reloads/devices.
alter table public.entries add column if not exists read_at timestamptz;
grant update (read_at) on public.entries to authenticated;
alter table public.mailbox_message_state add column if not exists read_at timestamptz;

create or replace function public.mark_mailbox_read(p_source_key text)
returns jsonb language sql security invoker set search_path = '' as $$
  insert into public.mailbox_message_state(source_key, read_at)
  values (p_source_key, now())
  on conflict (source_key) do update set read_at = coalesce(public.mailbox_message_state.read_at, excluded.read_at)
  returning jsonb_build_object('key', source_key);
$$;
revoke all on function public.mark_mailbox_read(text) from public, anon, authenticated;
grant execute on function public.mark_mailbox_read(text) to service_role;

commit;
