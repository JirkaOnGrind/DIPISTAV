-- Run with: supabase db query --linked --file supabase/tests/admin_accounts.sql
-- All fixture accounts and changes are rolled back; no Auth emails are sent.
begin;

do $$
declare
  test_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, is_anonymous)
  values (test_id, test_id::text || '@example.invalid', false);
  if exists (select 1 from public.admin_users where user_id = test_id) then
    raise exception 'A new Auth account received administrator access automatically';
  end if;

  insert into public.admin_users (user_id, email)
  values (test_id, test_id::text || '@example.invalid');
  perform set_config('request.jwt.claim.sub', test_id::text, true);
  if not public.is_admin() then
    raise exception 'Explicit administrator grant was not recognized';
  end if;

  update auth.users set email = 'changed-' || test_id::text || '@example.invalid' where id = test_id;
  if not exists (
    select 1 from public.admin_users
    where user_id = test_id and email = 'changed-' || test_id::text || '@example.invalid'
  ) then
    raise exception 'Administrator email was not synchronized';
  end if;

  update auth.users set is_anonymous = true where id = test_id;
  if exists (select 1 from public.admin_users where user_id = test_id) then
    raise exception 'Anonymous account retained administrator access';
  end if;

  update auth.users set is_anonymous = false where id = test_id;
  if public.is_admin() then
    raise exception 'A revoked administrator grant was recreated';
  end if;
  insert into public.admin_users (user_id, email)
  values (test_id, 'changed-' || test_id::text || '@example.invalid');
  delete from auth.users where id = test_id;
  if exists (select 1 from public.admin_users where user_id = test_id) then
    raise exception 'Deleted account retained administrator access';
  end if;

  if has_function_privilege('authenticated', 'public.sync_admin_account()', 'execute')
     or has_function_privilege('anon', 'public.sync_admin_account()', 'execute') then
    raise exception 'Clients must not invoke the synchronization function';
  end if;
  if has_table_privilege('anon', 'public.entries', 'select') then
    raise exception 'Anonymous visitors must not read orders';
  end if;

  insert into auth.users (id, email, is_anonymous)
  values (test_id, test_id::text || '@example.invalid', false);
  insert into public.admin_users (user_id, email)
  values (test_id, test_id::text || '@example.invalid');
end;
$$;

set local role authenticated;
do $$
begin
  if not public.is_admin() then raise exception 'Authenticated account is not an administrator'; end if;
  perform id from public.entries limit 1;
  perform id from public.email_templates limit 1;
  perform id from public.entry_messages limit 1;
  perform id from public.mailbox_replies limit 1;
end;
$$;
reset role;

rollback;
