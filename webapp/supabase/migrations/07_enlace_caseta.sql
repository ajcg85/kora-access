-- Enlace directo para la caseta: conecta un dispositivo sin pasar por el panel de administracion. Sirve una vez y vence en 24 horas.
alter table private.invitaciones drop constraint invitaciones_rol_check, add constraint invitaciones_rol_check check (rol in ('residente','admin','seguridad'));
create function public.invitar_caseta(p_fracc uuid) returns text language plpgsql volatile security definer set search_path = '' as $$
declare t text;
begin
  if not private.es_admin(p_fracc) then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  t := private.nueva_invitacion(p_fracc, null, 'seguridad', 'caseta');
  update private.invitaciones set vence_at = now() + interval '24 hours' where hash = private.huella(t);
  perform private.apunta(p_fracc, 'enlace de caseta', null);
  return t;
end $$;
-- Primero se consulta y solo al final se gasta: si algo falla en medio, el enlace sigue sirviendo.
create function public.srv_enlace_caseta(p_token text, p_usar boolean) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare f uuid;
begin
  if p_usar then delete from private.invitaciones where hash = private.huella(p_token) and rol = 'seguridad' and vence_at > now() returning fracc_id into f;
  else select fracc_id into f from private.invitaciones where hash = private.huella(p_token) and rol = 'seguridad' and vence_at > now(); end if;
  return case when f is not null then jsonb_build_object('fracc', f, 'correo', (select a.email from public.usuarios u join auth.users a on a.id = u.user_id where u.fracc_id = f and u.rol = 'seguridad' limit 1)) end;
end $$;
-- Al desconectar todo, tambien se anulan los enlaces que nadie ha usado.
create or replace function public.cerrar_caseta(p_fracc uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.es_admin(p_fracc) then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  delete from auth.sessions where user_id in (select user_id from public.usuarios where fracc_id = p_fracc and rol = 'seguridad');
  delete from private.invitaciones where fracc_id = p_fracc and rol = 'seguridad';
  perform private.apunta(p_fracc, 'caseta desconectada', null);
end $$;
revoke execute on function public.invitar_caseta(uuid), public.srv_enlace_caseta(text, boolean) from public, anon, authenticated;
grant execute on function public.invitar_caseta(uuid) to authenticated;
grant execute on function public.srv_enlace_caseta(text, boolean) to service_role;
