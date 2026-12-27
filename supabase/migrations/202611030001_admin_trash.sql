alter table public.entries add column if not exists deleted_at timestamptz;
grant update (deleted_at) on public.entries to authenticated;

-- UI trash only: the original messages stay untouched in IMAP INBOX.
create table public.mailbox_message_state (
  source_key text primary key check (source_key ~ '^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$'),
  deleted_at timestamptz
);
alter table public.mailbox_message_state enable row level security;
alter table public.mailbox_message_state force row level security;
revoke all on public.mailbox_message_state from anon, authenticated;
grant select, insert, update on public.mailbox_message_state to service_role;

create function public.set_mailbox_deleted(p_source_key text, p_deleted boolean)
returns jsonb language sql security invoker set search_path = '' as $$
  insert into public.mailbox_message_state(source_key, deleted_at)
  values (p_source_key, case when p_deleted then now() else null end)
  on conflict (source_key) do update set deleted_at = excluded.deleted_at
  returning jsonb_build_object('key', source_key, 'deleted', deleted_at is not null);
$$;
revoke all on function public.set_mailbox_deleted(text, boolean) from public, anon, authenticated;
grant execute on function public.set_mailbox_deleted(text, boolean) to service_role;
