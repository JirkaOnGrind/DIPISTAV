-- Keep existing explicit grants and stop granting access when an Auth user is created.
create or replace function public.sync_admin_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or new.email = '' or coalesce(new.is_anonymous, false) then
    delete from public.admin_users where user_id = new.id;
  else
    update public.admin_users set email = new.email where user_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_admin_account() from public, anon, authenticated;
drop trigger if exists auth_user_sync_admin_account on auth.users;
create trigger auth_user_sync_admin_account
after update of email, is_anonymous on auth.users
for each row execute function public.sync_admin_account();
