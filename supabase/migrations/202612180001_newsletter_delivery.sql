alter table public.newsletter_subscriptions
  add column unsubscribe_token uuid not null default gen_random_uuid() unique;

create table public.newsletter_campaigns (
  id uuid primary key,
  author_id uuid not null,
  subject text not null,
  body text not null,
  audience_hash text not null,
  created_at timestamptz not null default now()
);
create index newsletter_campaigns_author_idx on public.newsletter_campaigns(author_id, created_at desc);

create table public.newsletter_deliveries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.newsletter_campaigns(id) on delete cascade,
  email text not null,
  subscription_token uuid not null,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'accepted', 'failed', 'unknown', 'skipped')),
  attempted_at timestamptz,
  unique (campaign_id, email)
);
create index newsletter_deliveries_pending_idx on public.newsletter_deliveries(campaign_id, id)
  where status = 'pending';
create index newsletter_deliveries_attempted_idx on public.newsletter_deliveries(attempted_at)
  where attempted_at is not null;

alter table public.newsletter_campaigns enable row level security;
alter table public.newsletter_deliveries enable row level security;
revoke all on public.newsletter_campaigns, public.newsletter_deliveries from public, anon, authenticated;
grant select, insert on public.newsletter_campaigns to service_role;
grant select, insert, update on public.newsletter_deliveries to service_role;

create function public.queue_newsletter_campaign(
  p_id uuid, p_author_id uuid, p_subject text, p_body text, p_emails text[]
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  audience text;
  existing public.newsletter_campaigns;
begin
  if not exists (select 1 from public.admin_users where user_id = p_author_id) then
    raise exception 'FORBIDDEN';
  end if;
  audience := case when p_emails is null then 'all'
    else encode(sha256(convert_to(to_json(p_emails)::text, 'UTF8')), 'hex') end;
  insert into public.newsletter_campaigns(id, author_id, subject, body, audience_hash)
  values (p_id, p_author_id, p_subject, p_body, audience)
  on conflict (id) do nothing;
  if not found then
    select * into existing from public.newsletter_campaigns where id = p_id;
    if existing.author_id <> p_author_id or existing.subject <> p_subject
       or existing.body <> p_body or existing.audience_hash <> audience then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return;
  end if;

  insert into public.newsletter_deliveries(campaign_id, email, subscription_token)
  select p_id, email, unsubscribe_token from public.newsletter_subscriptions
  where revoked_at is null and (p_emails is null or email = any(p_emails));
  if not found then raise exception 'NO_NEWSLETTER_RECIPIENTS'; end if;
end;
$$;

create function public.newsletter_campaign_status(p_author_id uuid, p_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'subject', c.subject, 'created_at', c.created_at, 'total', count(*),
    'pending', count(*) filter (where d.status = 'pending'),
    'sending', count(*) filter (where d.status = 'sending' and d.attempted_at > now() - interval '5 minutes'),
    'accepted', count(*) filter (where d.status = 'accepted'),
    'failed', count(*) filter (where d.status = 'failed'),
    'unknown', count(*) filter (where d.status = 'unknown' or
      (d.status = 'sending' and d.attempted_at <= now() - interval '5 minutes')),
    'skipped', count(*) filter (where d.status = 'skipped')
  )
  from (
    select id, subject, created_at from public.newsletter_campaigns
    where author_id = p_author_id and (p_id is null or id = p_id)
    order by created_at desc, id desc limit 1
  ) c
  join public.newsletter_deliveries d on d.campaign_id = c.id
  group by c.id, c.subject, c.created_at;
$$;

create function public.mail_attempts_last_hour()
returns bigint language sql stable security invoker set search_path = '' as $$
  select (select count(*) from public.entry_messages where created_at > now() - interval '1 hour')
    + (select count(*) from public.entry_notifications where attempted_at > now() - interval '1 hour')
    + (select count(*) from public.newsletter_deliveries where attempted_at > now() - interval '1 hour');
$$;

create function public.claim_newsletter_delivery(p_campaign_id uuid default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  delivery public.newsletter_deliveries;
  campaign public.newsletter_campaigns;
begin
  perform pg_advisory_xact_lock(261011001);

  -- Leave capacity in the shared hourly budget for order confirmations and replies.
  if public.mail_attempts_last_hour() >= 45 then raise exception 'RATE_LIMIT'; end if;

  update public.newsletter_deliveries d set status = 'skipped'
  where d.status = 'pending' and (p_campaign_id is null or d.campaign_id = p_campaign_id)
    and not exists (
      select 1 from public.newsletter_subscriptions s where s.email = d.email
        and s.unsubscribe_token = d.subscription_token and s.revoked_at is null
    );

  select d.* into delivery
  from public.newsletter_deliveries d
  join public.newsletter_campaigns c on c.id = d.campaign_id
  join public.newsletter_subscriptions s on s.email = d.email and s.unsubscribe_token = d.subscription_token
  where d.status = 'pending' and s.revoked_at is null and (p_campaign_id is null or c.id = p_campaign_id)
  order by c.created_at, d.campaign_id, d.id
  limit 1 for update of d, s;
  if not found then return null; end if;

  update public.newsletter_deliveries set status = 'sending', attempted_at = now() where id = delivery.id;
  select * into campaign from public.newsletter_campaigns where id = delivery.campaign_id;
  return jsonb_build_object('id', delivery.id, 'email', delivery.email, 'token', delivery.subscription_token,
    'subject', campaign.subject, 'body', campaign.body);
end;
$$;

create function public.revoke_newsletter_subscription(p_token uuid)
returns void language sql security invoker set search_path = '' as $$
  update public.newsletter_subscriptions
  set revoked_at = greatest(clock_timestamp(), consented_at), unsubscribe_token = gen_random_uuid()
  where unsubscribe_token = p_token and revoked_at is null;
$$;

revoke all on function public.queue_newsletter_campaign(uuid, uuid, text, text, text[]),
  public.newsletter_campaign_status(uuid, uuid), public.mail_attempts_last_hour(),
  public.claim_newsletter_delivery(uuid), public.revoke_newsletter_subscription(uuid)
  from public, anon, authenticated;
grant execute on function public.queue_newsletter_campaign(uuid, uuid, text, text, text[]),
  public.newsletter_campaign_status(uuid, uuid), public.mail_attempts_last_hour(),
  public.claim_newsletter_delivery(uuid), public.revoke_newsletter_subscription(uuid) to service_role;

-- Existing order mail must see newsletter attempts in the same budget.
create or replace function public.reserve_entry_notification(p_entry_id uuid, p_kind text) returns jsonb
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
  if public.mail_attempts_last_hour() >= 50 then
    raise exception 'RATE_LIMIT';
  end if;
  update public.entry_notifications set status = 'sending', attempted_at = now()
    where id = reserved.id returning * into reserved;
  return jsonb_build_object('claimed', true, 'message', to_jsonb(reserved));
end;
$$;

create or replace function public.reserve_admin_message(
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
  if public.mail_attempts_last_hour() >= 50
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
