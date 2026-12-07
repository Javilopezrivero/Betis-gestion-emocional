-- Administración segura: limita la publicación a profesionales vinculados al equipo.
drop policy if exists "admins manage slots" on public.availability_slots;
create policy "team admins manage linked slots" on public.availability_slots
for all
using (
  public.is_team_admin(team_id)
  and (public.is_super_admin() or exists (
    select 1 from public.team_professionals tp
    where tp.team_id=availability_slots.team_id
      and tp.professional_id=availability_slots.professional_id
  ))
)
with check (
  public.is_team_admin(team_id)
  and (public.is_super_admin() or exists (
    select 1 from public.team_professionals tp
    where tp.team_id=availability_slots.team_id
      and tp.professional_id=availability_slots.professional_id
  ))
);

-- Un profesional no puede tener dos franjas simultáneas, aunque pertenezcan a equipos distintos.
create unique index if not exists availability_professional_start_unique
on public.availability_slots(professional_id, starts_at);

-- La reserva comprueba que el profesional está asociado al equipo de la franja.
create or replace function public.book_slot(p_slot_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
declare s public.availability_slots; bid uuid;
begin
 if auth.uid() is null or not exists(
   select 1 from public.profiles where id=auth.uid() and status='approved'
 ) then
   raise exception 'Tu cuenta aún no está aprobada.';
 end if;
 select * into s from public.availability_slots
 where id=p_slot_id and published for update;
 if not found or s.starts_at <= now() then
   raise exception 'Esta hora ya no está disponible.';
 end if;
 if not exists(select 1 from public.team_professionals tp
   where tp.team_id=s.team_id and tp.professional_id=s.professional_id) then
   raise exception 'El profesional no está habilitado para este equipo.';
 end if;
 insert into public.bookings(slot_id,team_id,professional_id,player_id)
 values(s.id,s.team_id,s.professional_id,auth.uid()) returning id into bid;
 return bid;
exception when unique_violation then
 raise exception 'Esta hora acaba de ser reservada por otra persona.';
end;
$$;
revoke all on function public.book_slot(uuid) from public;
grant execute on function public.book_slot(uuid) to authenticated;
