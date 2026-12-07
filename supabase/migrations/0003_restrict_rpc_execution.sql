revoke all on function public.get_availability(uuid,timestamptz,timestamptz) from public;
grant execute on function public.get_availability(uuid,timestamptz,timestamptz) to authenticated;
revoke all on function public.book_slot(uuid) from public;
grant execute on function public.book_slot(uuid) to authenticated;
revoke all on function public.cancel_booking(uuid) from public;
grant execute on function public.cancel_booking(uuid) to authenticated;
