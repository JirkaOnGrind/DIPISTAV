-- Store attachment metadata only; file contents go directly to the mail transport.
alter table public.entry_messages add column attachments jsonb not null default '[]'
  check (jsonb_typeof(attachments) = 'array');

create table public.entry_notifications (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries(id) on delete restrict,
  kind text not null check (kind in ('customer', 'staff')),
  status text not null default 'pending' check (status in ('pending', 'sending', 'accepted', 'failed', 'unknown')),
  created_at timestamptz not null default now(),
  attempted_at timestamptz,
  unique(entry_id, kind)
);
create index entry_notifications_pending_idx on public.entry_notifications(created_at) where status = 'pending';
create index entry_notifications_attempted_idx on public.entry_notifications(attempted_at);
alter table public.entry_notifications enable row level security;
alter table public.entry_notifications force row level security;
revoke all on public.entry_notifications from anon, authenticated;
grant select on public.entry_notifications to authenticated;
grant all on public.entry_notifications to service_role;
create policy entry_notifications_admin_read on public.entry_notifications for select to authenticated
using ((select public.is_admin()));

-- Queue only newly created entries. Existing customers must not receive retrospective mail.
create function public.queue_entry_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.entry_notifications(entry_id, kind) values(new.id, 'customer'), (new.id, 'staff');
  return new;
end;
$$;
revoke all on function public.queue_entry_notifications() from public, anon, authenticated;
create trigger entries_queue_notifications after insert on public.entries
for each row execute function public.queue_entry_notifications();

create function public.reserve_entry_notification(p_entry_id uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare reserved public.entry_notifications;
begin
  perform pg_advisory_xact_lock(261011001);
  select * into reserved from public.entry_notifications
    where entry_id = p_entry_id and kind = p_kind for update;
  if not found then raise exception 'ENTRY_NOT_FOUND'; end if;
  if reserved.status <> 'pending' then
    return jsonb_build_object('claimed', false, 'message', to_jsonb(reserved));
  end if;
  if (select count(*) from public.entry_messages where created_at > now() - interval '1 hour')
     + (select count(*) from public.entry_notifications where attempted_at > now() - interval '1 hour') >= 50 then
    raise exception 'RATE_LIMIT';
  end if;
  update public.entry_notifications set status = 'sending', attempted_at = now()
    where id = reserved.id returning * into reserved;
  return jsonb_build_object('claimed', true, 'message', to_jsonb(reserved));
end;
$$;
revoke all on function public.reserve_entry_notification(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_entry_notification(uuid, text) to service_role;

drop function public.reserve_admin_message(uuid, uuid, uuid, text, text, text);
create function public.reserve_admin_message(
  p_entry_id uuid, p_request_id uuid, p_author_id uuid, p_author_email text,
  p_subject text, p_body text, p_attachments jsonb default '[]'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  existing public.entry_messages;
  reserved public.entry_messages;
  recipient_email text;
begin
  perform pg_advisory_xact_lock(261011001);
  if not exists (select 1 from public.admin_users where user_id = p_author_id) then raise exception 'FORBIDDEN'; end if;
  if jsonb_typeof(p_attachments) <> 'array' or jsonb_array_length(p_attachments) > 20 then
    raise exception 'INVALID_ATTACHMENTS';
  end if;
  select * into existing from public.entry_messages where request_id = p_request_id;
  if found then
    if existing.entry_id <> p_entry_id or existing.author_id <> p_author_id
       or existing.subject <> p_subject or existing.body <> p_body or existing.attachments <> p_attachments then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return jsonb_build_object('claimed', false, 'message', to_jsonb(existing));
  end if;
  if (select count(*) from public.entry_messages where created_at > now() - interval '1 hour')
     + (select count(*) from public.entry_notifications where attempted_at > now() - interval '1 hour') >= 50
     or (select count(*) from public.entry_messages where author_id = p_author_id
         and created_at > now() - interval '1 minute') >= 3 then raise exception 'RATE_LIMIT'; end if;
  select email into recipient_email from public.entries where id = p_entry_id;
  if not found then raise exception 'ENTRY_NOT_FOUND'; end if;
  insert into public.entry_messages(entry_id, request_id, author_id, author_email, recipient, subject, body, attachments)
  values(p_entry_id, p_request_id, p_author_id, p_author_email, recipient_email, p_subject, p_body, p_attachments)
  returning * into reserved;
  return jsonb_build_object('claimed', true, 'message', to_jsonb(reserved));
end;
$$;
revoke all on function public.reserve_admin_message(uuid, uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.reserve_admin_message(uuid, uuid, uuid, text, text, text, jsonb) to service_role;
