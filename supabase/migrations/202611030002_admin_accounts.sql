-- This project has administrator accounts only. Disable public signups in Auth
-- before applying this migration (supabase config push).
-- Keep admin_users as the shared authority for RLS, PHP mail and Node mail.
create or replace function public.sync_admin_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.email <> '' and not coalesce(new.is_anonymous, false) then
    insert into public.admin_users (user_id, email)
    values (new.id, new.email)
    on conflict (user_id) do update set email = excluded.email;
  else
    delete from public.admin_users where user_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_admin_account() from public, anon, authenticated;

drop trigger if exists auth_user_sync_admin_account on auth.users;
create trigger auth_user_sync_admin_account
after insert or update of email, is_anonymous on auth.users
for each row execute function public.sync_admin_account();

-- Repair accounts already created through the Supabase dashboard.
insert into public.admin_users (user_id, email)
select id, email
from auth.users
where email is not null and email <> '' and not coalesce(is_anonymous, false)
on conflict (user_id) do update set email = excluded.email;
