-- Read state is shared by administrators and survives reloads/devices.
alter table public.entries add column read_at timestamptz;
grant update (read_at) on public.entries to authenticated;
alter table public.mailbox_message_state add column read_at timestamptz;

create function public.mark_mailbox_read(p_source_key text)
returns jsonb language sql security invoker set search_path = '' as $$
  insert into public.mailbox_message_state(source_key, read_at)
  values (p_source_key, now())
  on conflict (source_key) do update set read_at = coalesce(public.mailbox_message_state.read_at, excluded.read_at)
  returning jsonb_build_object('key', source_key);
$$;
revoke all on function public.mark_mailbox_read(text) from public, anon, authenticated;
grant execute on function public.mark_mailbox_read(text) to service_role;
