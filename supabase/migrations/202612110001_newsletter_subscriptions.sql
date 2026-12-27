create table public.newsletter_subscriptions (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  consent_version text not null,
  consent_text text not null,
  consented_at timestamptz not null,
  revoked_at timestamptz check (revoked_at >= consented_at)
);

alter table public.newsletter_subscriptions enable row level security;
revoke all on public.newsletter_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.newsletter_subscriptions to service_role;

alter table public.entries
  add column newsletter_consent_version text
    check (
      newsletter_consent_version is null
      or (flow = 'order' and newsletter_consent_version = 'checkout-v1')
    );

-- Record the optional consent in the same transaction as the order.
create function public.capture_order_newsletter_consent()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.newsletter_subscriptions as subscription
    (email, consent_version, consent_text, consented_at)
  values (
    lower(btrim(new.email)),
    new.newsletter_consent_version,
    'Souhlasím se zasíláním novinek a nabídek DIPISTAV na uvedený e-mail. Souhlas můžu kdykoli odvolat.',
    new.created_at
  )
  on conflict (email) do update
  set consent_version = excluded.consent_version,
      consent_text = excluded.consent_text,
      consented_at = excluded.consented_at,
      revoked_at = null
  where excluded.consented_at > greatest(subscription.consented_at, subscription.revoked_at);
  return new;
end;
$$;

revoke all on function public.capture_order_newsletter_consent() from public, anon, authenticated;
grant execute on function public.capture_order_newsletter_consent() to service_role;

create trigger capture_order_newsletter_consent
after insert on public.entries
for each row
when (new.flow = 'order' and new.newsletter_consent_version is not null)
execute function public.capture_order_newsletter_consent();
