create table if not exists public.rsvps (
  id text primary key,
  created_at timestamptz not null default now(),
  name text not null,
  attendance text not null,
  guest_count integer not null default 0 check (guest_count between 0 and 4),
  hot_meal text not null default '—',
  alcohol jsonb not null default '[]'::jsonb,
  soft_drinks jsonb not null default '[]'::jsonb,
  wish text not null default ''
);

alter table public.rsvps enable row level security;

revoke all on table public.rsvps from anon, authenticated;
grant insert on table public.rsvps to anon, authenticated;

drop policy if exists "Guests can submit RSVP" on public.rsvps;
create policy "Guests can submit RSVP"
on public.rsvps
for insert
to anon, authenticated
with check (
  length(trim(name)) between 1 and 150
  and attendance in ('Конечно!', 'К сожалению, не смогу присутствовать')
  and guest_count between 0 and 4
);

create or replace function public.get_rsvps(p_password text)
returns setof public.rsvps
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_password is distinct from 'Adelina123123' then
    raise exception 'Неверный пароль';
  end if;

  return query
    select response.*
    from public.rsvps as response
    order by response.created_at desc;
end;
$$;

create or replace function public.clear_rsvps(p_password text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_password is distinct from 'Adelina123123' then
    raise exception 'Неверный пароль';
  end if;

  delete from public.rsvps;
end;
$$;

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

revoke all on function public.get_rsvps(text) from public;
revoke all on function public.clear_rsvps(text) from public;
revoke all on function public.delete_rsvp(text, text) from public;
grant execute on function public.get_rsvps(text) to anon, authenticated;
grant execute on function public.clear_rsvps(text) to anon, authenticated;
grant execute on function public.delete_rsvp(text, text) to anon, authenticated;
