-- Una sesion cerrada deja de servir al momento para todos, no solo para la caseta. Antes su llave seguia valiendo hasta una hora.
create function private.sesion_viva() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from auth.sessions s where s.id = ((select auth.jwt()) ->> 'session_id')::uuid and s.user_id = (select auth.uid())) $$;
revoke execute on function private.sesion_viva() from public, anon, authenticated;

create or replace function private.es_admin(f uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.usuarios u join public.fraccionamientos x on x.id = u.fracc_id and x.baja_at is null where u.user_id = (select auth.uid()) and u.fracc_id = f and u.rol = 'admin') and (select private.sesion_viva()) $$;
create or replace function private.mis_casas() returns setof uuid language sql stable security definer set search_path = '' as
$$ select u.casa_id from public.usuarios u join public.fraccionamientos x on x.id = u.fracc_id and x.baja_at is null where u.user_id = (select auth.uid()) and u.rol = 'residente' and (select private.sesion_viva()) $$;
create or replace function private.mis_fraccs() returns setof uuid language sql stable security definer set search_path = '' as
$$ select u.fracc_id from public.usuarios u join public.fraccionamientos x on x.id = u.fracc_id and x.baja_at is null where u.user_id = (select auth.uid()) and (select private.sesion_viva()) $$;
create or replace function private.es_kora() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.equipo where user_id = (select auth.uid())) and (select private.sesion_viva()) $$;
create or replace function private.es_dueno() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.equipo where user_id = (select auth.uid()) and permiso = 'dueno') and (select private.sesion_viva()) $$;
