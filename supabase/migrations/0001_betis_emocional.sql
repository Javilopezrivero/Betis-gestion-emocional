-- Betis Emocional: esquema inicial. Ejecutar en Supabase SQL Editor.
create extension if not exists pgcrypto;

create type public.account_status as enum ('pending','approved','rejected');
create type public.app_role as enum ('player','team_admin','super_admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  status public.account_status not null default 'pending',
  role public.app_role not null default 'player',
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.team_admins (
  team_id uuid references public.teams(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key(team_id,user_id)
);
create table public.professionals (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  active boolean not null default true
);
create table public.team_professionals (
  team_id uuid references public.teams(id) on delete cascade,
  professional_id uuid references public.professionals(id) on delete cascade,
  primary key(team_id,professional_id)
);
create table public.availability_slots (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  published boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (ends_at = starts_at + interval '15 minutes'),
  unique(professional_id, starts_at)
);
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null unique references public.availability_slots(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index availability_week_idx on public.availability_slots(team_id, starts_at);
create index bookings_player_idx on public.bookings(player_id);

create or replace function public.is_team_admin(tid uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.team_admins where team_id=tid and user_id=auth.uid())
 or exists(select 1 from public.profiles where id=auth.uid() and role='super_admin'); $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.profiles(id,first_name,last_name,email,phone)
 values(new.id,
 coalesce(new.raw_user_meta_data->>'first_name',''),
 coalesce(new.raw_user_meta_data->>'last_name',''),
 coalesce(new.email,''),
 coalesce(new.raw_user_meta_data->>'phone',''));
 return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_admins enable row level security;
alter table public.professionals enable row level security;
alter table public.team_professionals enable row level security;
alter table public.availability_slots enable row level security;
alter table public.bookings enable row level security;

create policy "profile self or super admin read" on public.profiles for select
using (id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='super_admin')
 or exists(select 1 from public.team_admins ta join public.bookings b on b.team_id=ta.team_id where ta.user_id=auth.uid() and b.player_id=profiles.id));
create policy "profile admins update" on public.profiles for update
using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='super_admin'))
with check (true);
create policy "teams visible to approved users" on public.teams for select
using (active and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved') or public.is_team_admin(id));
create policy "team admins read" on public.team_admins for select using (user_id=auth.uid() or public.is_team_admin(team_id));
create policy "professionals visible" on public.professionals for select using (active);
create policy "team professionals visible" on public.team_professionals for select using (public.is_team_admin(team_id) or exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved'));
create policy "published slots visible" on public.availability_slots for select
using ((published and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved')) or public.is_team_admin(team_id));
create policy "admins manage slots" on public.availability_slots for all
using (public.is_team_admin(team_id)) with check (public.is_team_admin(team_id));
create policy "players and admins see bookings" on public.bookings for select
using (player_id=auth.uid() or public.is_team_admin(team_id));
create policy "admins manage bookings" on public.bookings for delete using (public.is_team_admin(team_id));

create or replace function public.book_slot(p_slot_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
declare s public.availability_slots; bid uuid;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and status='approved') then
   raise exception 'Tu cuenta aún no está aprobada.';
 end if;
 select * into s from public.availability_slots where id=p_slot_id and published for update;
 if not found or s.starts_at <= now() then raise exception 'Esta hora ya no está disponible.'; end if;
 insert into public.bookings(slot_id,team_id,professional_id,player_id)
 values(s.id,s.team_id,s.professional_id,auth.uid()) returning id into bid;
 return bid;
exception when unique_violation then raise exception 'Esta hora acaba de ser reservada por otra persona.';
end; $$;

create or replace function public.cancel_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path=public
as $$
begin
 delete from public.bookings b where b.id=p_booking_id
 and (b.player_id=auth.uid() or public.is_team_admin(b.team_id));
 if not found then raise exception 'No se ha podido cancelar la reserva.'; end if;
end; $$;

grant usage on schema public to authenticated;
grant select on public.profiles,public.teams,public.team_admins,public.professionals,public.team_professionals,public.availability_slots,public.bookings to authenticated;
grant update(status,role) on public.profiles to authenticated;
grant insert,update,delete on public.availability_slots to authenticated;
grant delete on public.bookings to authenticated;
grant execute on function public.book_slot(uuid), public.cancel_booking(uuid) to authenticated;

-- Configuración inicial: crear equipo y profesional desde SQL Editor.
insert into public.teams(name) values ('Primer Equipo Femenino') on conflict(name) do nothing;
