create table public.email_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  subject text not null check (length(trim(subject)) between 1 and 200 and subject !~ E'[\r\n]'),
  body text not null check (length(trim(body)) between 1 and 20000),
  flow text not null default 'all' check (flow in ('all', 'order', 'pergola_inquiry')),
  updated_at timestamptz not null default now()
);
create trigger email_templates_set_updated_at before update on public.email_templates
for each row execute function public.set_updated_at();
alter table public.email_templates enable row level security;
alter table public.email_templates force row level security;
revoke all on public.email_templates from anon, authenticated;
grant select, insert, update, delete on public.email_templates to authenticated;
create policy email_templates_admin on public.email_templates for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create table public.entry_messages (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries(id) on delete restrict,
  request_id uuid not null unique,
  author_id uuid not null references auth.users(id) on delete restrict,
  author_email text not null,
  recipient text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  message_id text,
  status text not null default 'sending' check (status in ('sending', 'accepted', 'failed', 'unknown'))
);
create index entry_messages_entry_created_idx on public.entry_messages(entry_id, created_at desc);
create index entry_messages_created_idx on public.entry_messages(created_at desc);
create trigger entry_messages_set_updated_at before update on public.entry_messages
for each row execute function public.set_updated_at();
alter table public.entry_messages enable row level security;
alter table public.entry_messages force row level security;
revoke all on public.entry_messages from anon, authenticated;
grant select on public.entry_messages to authenticated;
grant all on public.entry_messages, public.email_templates to service_role;
create policy entry_messages_admin_read on public.entry_messages for select to authenticated
using ((select public.is_admin()));

-- Serialize reservation and rate limits. Only the private mail service can call this.
create function public.reserve_admin_message(
  p_entry_id uuid, p_request_id uuid, p_author_id uuid, p_author_email text,
  p_subject text, p_body text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  existing public.entry_messages;
  reserved public.entry_messages;
  recipient_email text;
begin
  perform pg_advisory_xact_lock(261011001);
  if not exists (select 1 from public.admin_users where user_id = p_author_id) then
    raise exception 'FORBIDDEN';
  end if;
  select * into existing from public.entry_messages where request_id = p_request_id;
  if found then
    if existing.entry_id <> p_entry_id or existing.author_id <> p_author_id
       or existing.subject <> p_subject or existing.body <> p_body then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return jsonb_build_object('claimed', false, 'message', to_jsonb(existing));
  end if;
  if (select count(*) from public.entry_messages where created_at > now() - interval '1 hour') >= 50
     or (select count(*) from public.entry_messages where author_id = p_author_id
         and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'RATE_LIMIT';
  end if;
  select email into recipient_email from public.entries where id = p_entry_id;
  if not found then raise exception 'ENTRY_NOT_FOUND'; end if;
  insert into public.entry_messages(entry_id, request_id, author_id, author_email, recipient, subject, body)
  values(p_entry_id, p_request_id, p_author_id, p_author_email, recipient_email, p_subject, p_body)
  returning * into reserved;
  return jsonb_build_object('claimed', true, 'message', to_jsonb(reserved));
end;
$$;
revoke all on function public.reserve_admin_message(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_admin_message(uuid, uuid, uuid, text, text, text) to service_role;

insert into public.email_templates(id, name, flow, subject, body) values
('9e8f6720-4b8a-4b49-a386-261011000001', 'Přijetí objednávky', 'order', 'Vaše objednávka {{cislo}} · DIPISTAV',
E'Dobrý den,\n\nděkujeme za Vaši objednávku {{cislo}}. Máme ji u nás a rádi s Vámi domluvíme další postup.\n\nPro přehled posíláme objednané položky:\n{{polozky}}\n\nCelkem: {{cena}}\n\nPokud byste chtěli cokoli upravit nebo doplnit, stačí odpovědět na tento e-mail.\n\nPřejeme hezký den,\n{{podpis}}'),
('9e8f6720-4b8a-4b49-a386-261011000002', 'Poptávka pergoly', 'pergola_inquiry', 'Vaše pergola · {{cislo}}',
E'Dobrý den,\n\nděkujeme, že jste se na nás obrátili s poptávkou pergoly. Vycházíme z této konfigurace:\n\n{{predmet}}\n{{polozky}}\n\nMáte už představu, kdy byste chtěli pergolu realizovat? Pomohou nám také fotografie místa, které můžete poslat v odpovědi na tento e-mail.\n\nDěkujeme a přejeme hezký den,\n{{podpis}}'),
('9e8f6720-4b8a-4b49-a386-261011000003', 'Domluva dalšího postupu', 'all', 'Domluva k {{cislo}} · DIPISTAV',
E'Dobrý den,\n\nozýváme se Vám ohledně {{cislo}} ({{predmet}}). Rádi bychom s Vámi domluvili další postup.\n\nKdy se Vám hodí krátce si zavolat? Případně nám potřebné informace napište rovnou do odpovědi.\n\nDěkujeme,\n{{podpis}}');
