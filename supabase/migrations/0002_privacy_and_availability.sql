-- Correcciones de privacidad y disponibilidad pública sin identidad.
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='super_admin'); $$;

drop policy if exists "profile self or super admin read" on public.profiles;
create policy "profile self or admins read" on public.profiles for select
using (id=auth.uid() or public.is_super_admin()
 or exists(select 1 from public.team_admins ta join public.bookings b on b.team_id=ta.team_id
           where ta.user_id=auth.uid() and b.player_id=profiles.id));

create or replace function public.get_availability(p_team_id uuid,p_from timestamptz,p_to timestamptz)
returns table(id uuid,team_id uuid,professional_id uuid,starts_at timestamptz,ends_at timestamptz,is_booked boolean)
language sql stable security definer set search_path=public
as $$
 select s.id,s.team_id,s.professional_id,s.starts_at,s.ends_at,
        exists(select 1 from public.bookings b where b.slot_id=s.id) as is_booked
 from public.availability_slots s
 where s.team_id=p_team_id and s.published and s.starts_at>=p_from and s.starts_at<p_to
 and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved')
 order by s.starts_at;
$$;
grant execute on function public.get_availability(uuid,timestamptz,timestamptz) to authenticated;
