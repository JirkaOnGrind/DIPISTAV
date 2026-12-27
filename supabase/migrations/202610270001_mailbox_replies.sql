-- Independent mailbox replies; existing inquiries and their communication are unchanged.
create table public.mailbox_replies (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  source_key text not null check (source_key ~ '^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$'),
  author_id uuid not null references auth.users(id) on delete restrict,
  author_email text not null,
  recipient text not null,
  subject text not null check (length(trim(subject)) between 1 and 200 and subject !~ E'[\r\n]'),
  body text not null check (length(trim(body)) between 1 and 20000),
  attachments jsonb not null default '[]' check (jsonb_typeof(attachments) = 'array'),
  status text not null default 'sending' check (status in ('sending', 'accepted', 'failed', 'unknown')),
  created_at timestamptz not null default now()
);
create index mailbox_replies_source_idx on public.mailbox_replies(source_key, created_at desc);
create index mailbox_replies_created_idx on public.mailbox_replies(created_at);
alter table public.mailbox_replies enable row level security;
alter table public.mailbox_replies force row level security;
revoke all on public.mailbox_replies from anon, authenticated;
grant select on public.mailbox_replies to authenticated;
grant all on public.mailbox_replies to service_role;
create policy mailbox_replies_admin_read on public.mailbox_replies for select to authenticated
using ((select public.is_admin()));

create function public.reserve_mailbox_reply(
  p_request_id uuid, p_source_key text, p_author_id uuid, p_author_email text,
  p_recipient text, p_subject text, p_body text, p_attachments jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare existing public.mailbox_replies; reserved public.mailbox_replies;
begin
  perform pg_advisory_xact_lock(261027001);
  if not exists (select 1 from public.admin_users where user_id = p_author_id) then raise exception 'FORBIDDEN'; end if;
  if jsonb_typeof(p_attachments) <> 'array' or jsonb_array_length(p_attachments) > 20 then raise exception 'INVALID_ATTACHMENTS'; end if;
  select * into existing from public.mailbox_replies where request_id = p_request_id;
  if found then
    if existing.source_key <> p_source_key or existing.author_id <> p_author_id or existing.recipient <> p_recipient
      or existing.subject <> p_subject or existing.body <> p_body or existing.attachments <> p_attachments then raise exception 'REQUEST_CONFLICT'; end if;
    return jsonb_build_object('claimed', false, 'message', to_jsonb(existing));
  end if;
  -- Separate conservative mailbox budget; does not change inquiry mail reservations.
  if (select count(*) from public.mailbox_replies where created_at > now() - interval '1 hour') >= 10
    or (select count(*) from public.mailbox_replies where author_id = p_author_id and created_at > now() - interval '1 minute') >= 3 then raise exception 'RATE_LIMIT'; end if;
  insert into public.mailbox_replies(request_id, source_key, author_id, author_email, recipient, subject, body, attachments)
    values(p_request_id, p_source_key, p_author_id, p_author_email, p_recipient, p_subject, p_body, p_attachments) returning * into reserved;
  return jsonb_build_object('claimed', true, 'message', to_jsonb(reserved));
end;
$$;
revoke all on function public.reserve_mailbox_reply(uuid, text, uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.reserve_mailbox_reply(uuid, text, uuid, text, text, text, text, jsonb) to service_role;
