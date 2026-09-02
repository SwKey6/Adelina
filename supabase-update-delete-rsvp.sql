create or replace function public.delete_rsvp(p_id text, p_password text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_password is distinct from 'Adelina123123' then
    raise exception 'Неверный пароль';
  end if;

  delete from public.rsvps where id = p_id;
end;
$$;

revoke all on function public.delete_rsvp(text, text) from public;
grant execute on function public.delete_rsvp(text, text) to anon, authenticated;
