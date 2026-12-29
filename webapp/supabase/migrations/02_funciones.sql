-- Errores propios: KA001 casa apagada, KA002 limite diario, KA003 dato invalido, KA004 sin permiso, KA005 repetido.
create function private.huella(t text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
create function private.azar(alfabeto text, n int) returns text language plpgsql volatile set search_path = '' as $$
declare b bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'); r text := ''; i int := 0; k int := length(alfabeto); v int;
begin
  while length(r) < n loop
    if i >= 48 then b := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'); i := 0; end if;
    v := get_byte(b, i);
    -- 6 y 8 de cada uuid llevan version fija; el resto se descarta si sesga
    if i % 16 not in (6, 8) and v < 256 - (256 % k) then r := r || substr(alfabeto, 1 + v % k, 1); end if;
    i := i + 1;
  end loop;
  return r;
end $$;
create function private.limpio(t text) returns text language sql immutable set search_path = '' as $$ select nullif(btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), '') $$;
create function private.apunta(f uuid, a text, d text) returns void language sql volatile security definer set search_path = '' as
$$ insert into public.bitacora (fracc_id, user_id, accion, detalle) values (f, (select auth.uid()), a, d) $$;

create function public.mi_sesion() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('rol', u.rol,
      'fracc', jsonb_build_object('id', f.id, 'nombre', f.nombre, 'zona', f.zona, 'registro_manual', f.registro_manual),
      'casa', case when c.id is not null then jsonb_build_object('id', c.id, 'nombre', c.nombre, 'residente', c.residente, 'telefono', c.telefono, 'activo', c.activo) end)
      order by f.nombre, u.rol, c.nombre), '[]')
  from public.usuarios u join public.fraccionamientos f on f.id = u.fracc_id left join public.casas c on c.id = u.casa_id
  where u.user_id = (select auth.uid()) and (u.rol <> 'seguridad' or private.es_caseta(u.fracc_id))
$$;

-- ---------- Residente ----------
create function public.crear_pase(p jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare c public.casas; x public.pases; t text := p ->> 'tipo'; d timestamptz; h timestamptz; tope interval;
begin
  select * into c from public.casas where id = (p ->> 'casa_id')::uuid and id in (select private.mis_casas()) and baja_at is null for update;
  if c.id is null then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  if not c.activo then raise exception 'casa_apagada' using errcode = 'KA001'; end if;
  if (select count(*) from public.pases where casa_id = c.id and creado_at > now() - interval '1 day') >= 40 then raise exception 'limite' using errcode = 'KA002'; end if;
  d := greatest(coalesce((p ->> 'desde')::timestamptz, now()), now() - interval '1 minute'); h := (p ->> 'hasta')::timestamptz;
  tope := case t when 'visita' then interval '48 hours' when 'proveedor' then interval '24 hours' when 'personal' then interval '7 days' end;
  if tope is null or h is null or h <= greatest(d, now()) or h - d > tope + interval '1 minute' or d > now() + interval '30 days' then raise exception 'horario' using errcode = 'KA003'; end if;
  x.nombre := private.limpio(p ->> 'nombre'); x.empresa := private.limpio(p ->> 'empresa');
  x.placas := nullif(left(upper(regexp_replace(coalesce(p ->> 'placas', ''), '[^A-Za-z0-9]', '', 'g')), 10), '');
  if x.nombre is null or length(x.nombre) not between 3 and 80 or length(x.empresa) > 60 or (t = 'proveedor' and x.empresa is null) then raise exception 'datos' using errcode = 'KA003'; end if;
  if t = 'personal' then
    x.dias := array(select distinct v::smallint from jsonb_array_elements_text(p -> 'dias') v order by 1); x.h_ini := (p ->> 'h_ini')::smallint; x.h_fin := (p ->> 'h_fin')::smallint;
    if cardinality(x.dias) = 0 or not x.dias <@ array[0,1,2,3,4,5,6]::smallint[] or x.h_ini is null or x.h_fin is null or x.h_ini < 0 or x.h_fin > 1440 or x.h_ini >= x.h_fin then raise exception 'dias' using errcode = 'KA003'; end if;
  end if;
  loop
    x.folio := private.azar('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 6);
    exit when not exists (select 1 from public.pases where fracc_id = c.fracc_id and folio = x.folio and hasta > now() - interval '7 days');
  end loop;
  insert into public.pases (fracc_id, casa_id, tipo, nombre, empresa, placas, desde, hasta, dias, h_ini, h_fin, folio, enlace)
    values (c.fracc_id, c.id, t, x.nombre, x.empresa, x.placas, d, h, x.dias, x.h_ini, x.h_fin, x.folio, private.azar('23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ', 14)) returning * into x;
  if (p ->> 'frecuente')::boolean then
    delete from public.frecuentes where casa_id = c.id and lower(nombre) = lower(x.nombre) and tipo = t;
    insert into public.frecuentes (casa_id, tipo, nombre, empresa, placas, dias, h_ini, h_fin) values (c.id, t, x.nombre, x.empresa, x.placas, x.dias, x.h_ini, x.h_fin);
  else update public.frecuentes set usado_at = now() where casa_id = c.id and lower(nombre) = lower(x.nombre) and tipo = t; end if;
  return to_jsonb(x) || jsonb_build_object('casa', c.nombre);
end $$;

create function public.cancelar_pase(p_id uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.pases set cancelado_at = now() where id = p_id and cancelado_at is null and (casa_id in (select private.mis_casas()) or private.es_admin(fracc_id));
  if not found then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
end $$;

-- Lo que ve la visita al abrir su enlace.
create function public.ver_pase(p_enlace text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('codigo', p.codigo, 'folio', p.folio, 'tipo', p.tipo, 'nombre', p.nombre, 'empresa', p.empresa, 'casa', c.nombre, 'fracc', f.nombre, 'zona', f.zona,
    'desde', p.desde, 'hasta', p.hasta, 'dias', p.dias, 'h_ini', p.h_ini, 'h_fin', p.h_fin, 'cancelado', p.cancelado_at is not null)
  from public.pases p join public.casas c on c.id = p.casa_id join public.fraccionamientos f on f.id = p.fracc_id
  where p.enlace = p_enlace and p.codigo is not null and p.hasta > now() - interval '1 day'
$$;

-- ---------- Administracion ----------
create function public.guardar_casa(p_fracc uuid, p_id uuid, p_nombre text, p_residente text, p_telefono text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v uuid; tel text := nullif(regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g'), ''); antes public.casas;
begin
  if not private.es_admin(p_fracc) then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  if length(tel) in (12, 13) and tel like '52%' then tel := right(tel, 10); end if;
  if private.limpio(p_nombre) is null or tel !~ '^[0-9]{10}$' then raise exception 'datos' using errcode = 'KA003'; end if;
  if p_id is null then
    insert into public.casas (fracc_id, nombre, residente, telefono) values (p_fracc, private.limpio(p_nombre), coalesce(private.limpio(p_residente), ''), tel) returning id into v;
    perform private.apunta(p_fracc, 'alta', private.limpio(p_nombre));
  else
    select * into antes from public.casas where id = p_id and fracc_id = p_fracc and baja_at is null for update;
    if antes.id is null then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
    update public.casas set nombre = private.limpio(p_nombre), residente = coalesce(private.limpio(p_residente), ''), telefono = tel where id = p_id returning id into v;
    if antes.telefono is distinct from tel then -- el usuario es el celular: el anterior pierde el acceso
      delete from public.usuarios where casa_id = p_id; delete from private.invitaciones where casa_id = p_id;
      update public.casas set cuenta_at = null, invitada_at = null where id = p_id;
      if antes.cuenta_at is not null and antes.residente <> '' and lower(antes.residente) <> lower(coalesce(private.limpio(p_residente), '')) then -- otro nombre y otro celular: es otra persona
        delete from public.frecuentes where casa_id = p_id; update public.pases set cancelado_at = now() where casa_id = p_id and cancelado_at is null and hasta > now(); update public.casas set vive_desde = now() where id = p_id;
      end if;
    end if;
  end if;
  return v;
exception when unique_violation then raise exception 'repetido' using errcode = 'KA005';
end $$;

create function public.importar_casas(p_fracc uuid, p_filas jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb; ok int := 0; malas jsonb := '[]';
begin
  if not private.es_admin(p_fracc) then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  if jsonb_array_length(p_filas) > 1000 then raise exception 'datos' using errcode = 'KA003'; end if;
  for r in select * from jsonb_array_elements(p_filas) loop
    begin perform public.guardar_casa(p_fracc, null, r ->> 'nombre', r ->> 'residente', r ->> 'telefono'); ok := ok + 1;
    exception when sqlstate 'KA005' then malas := malas || jsonb_build_object('nombre', r ->> 'nombre', 'por', 'ya existe');
      when sqlstate 'KA003' or check_violation then malas := malas || jsonb_build_object('nombre', r ->> 'nombre', 'por', 'dato incorrecto'); end;
  end loop;
  return jsonb_build_object('ok', ok, 'malas', malas);
end $$;

create function public.encender_casa(p_id uuid, p_activo boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
declare c public.casas;
begin
  update public.casas set activo = p_activo where id = p_id and baja_at is null and private.es_admin(fracc_id) returning * into c;
  if c.id is null then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  perform private.apunta(c.fracc_id, case when p_activo then 'encendida' else 'apagada' end, c.nombre);
end $$;

-- Cambio de residente (la casa sigue) o baja completa: se quita el acceso y lo que guardo quien vivia ahi.
create function public.soltar_casa(p_id uuid, p_baja boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
declare c public.casas;
begin
  select * into c from public.casas where id = p_id and baja_at is null and private.es_admin(fracc_id) for update;
  if c.id is null then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  delete from public.usuarios where casa_id = p_id; delete from private.invitaciones where casa_id = p_id; delete from public.frecuentes where casa_id = p_id;
  update public.pases set cancelado_at = now() where casa_id = p_id and cancelado_at is null and hasta > now();
  update public.casas set residente = '', telefono = null, cuenta_at = null, invitada_at = null, activo = true, vive_desde = now(), baja_at = case when p_baja then now() end where id = p_id;
  perform private.apunta(c.fracc_id, case when p_baja then 'baja' else 'cambio de residente' end, c.nombre);
end $$;

create function private.nueva_invitacion(f uuid, casa uuid, r text, usu text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare t text := private.azar('23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ', 28);
begin insert into private.invitaciones (hash, fracc_id, casa_id, rol, usuario) values (private.huella(t), f, casa, r, usu); return t; end $$;

create function public.invitar_casa(p_id uuid) returns text language plpgsql volatile security definer set search_path = '' as $$
declare c public.casas;
begin
  select * into c from public.casas where id = p_id and baja_at is null and private.es_admin(fracc_id) for update;
  if c.id is null then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  if c.telefono is null then raise exception 'telefono' using errcode = 'KA003'; end if;
  delete from private.invitaciones where casa_id = p_id;
  update public.casas set invitada_at = now() where id = p_id;
  return private.nueva_invitacion(c.fracc_id, c.id, 'residente', c.telefono);
end $$;

create function public.guardar_ajustes(p_fracc uuid, p_nombre text, p_manual boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.es_admin(p_fracc) then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  if private.limpio(p_nombre) is null then raise exception 'datos' using errcode = 'KA003'; end if;
  update public.fraccionamientos set nombre = private.limpio(p_nombre), registro_manual = p_manual where id = p_fracc;
end $$;

create function public.cerrar_caseta(p_fracc uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.es_admin(p_fracc) then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  delete from auth.sessions where user_id in (select user_id from public.usuarios where fracc_id = p_fracc and rol = 'seguridad');
  perform private.apunta(p_fracc, 'caseta desconectada', null);
end $$;

create function public.resumen(p_fracc uuid, p_dias int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare z text; ini timestamptz; hoy date; n int := least(greatest(p_dias, 1), 90);
begin
  if not private.es_admin(p_fracc) then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  select zona into z from public.fraccionamientos where id = p_fracc;
  hoy := (now() at time zone z)::date; ini := (hoy - (n - 1))::timestamp at time zone z;
  return (with a as (select *, ocurrio_at at time zone z as l from public.accesos where fracc_id = p_fracc and ocurrio_at >= ini and resultado <> 'salida'),
    e as (select * from a where resultado = 'entrada')
  select jsonb_build_object(
    'hoy', (select jsonb_build_object('entradas', count(*) filter (where resultado = 'entrada'), 'rechazos', count(*) filter (where resultado = 'rechazado')) from a where l::date = hoy),
    'vigentes', (select count(*) from public.pases where fracc_id = p_fracc and cancelado_at is null and desde <= now() and hasta > now()),
    'casas', (select jsonb_build_object('total', count(*), 'con_cuenta', count(cuenta_at), 'apagadas', count(*) filter (where not activo)) from public.casas where fracc_id = p_fracc and baja_at is null),
    'entradas', (select count(*) from e), 'rechazos', (select count(*) from a where resultado = 'rechazado'),
    'noche', (select count(*) from e where extract(hour from l) < 6), 'sin_qr', (select count(*) from e where metodo = 'manual'),
    'por_dia', (select jsonb_agg(jsonb_build_object('dia', g::date, 'n', (select count(*) from e where l::date = g::date)) order by g) from generate_series((hoy - (n - 1))::timestamp, hoy::timestamp, '1 day') g),
    'por_hora', (select jsonb_agg((select count(*) from e where extract(hour from l) = g) order by g) from generate_series(0, 23) g),
    'tipos', (select coalesce(jsonb_object_agg(k, v), '{}') from (select coalesce(tipo, 'visita') k, count(*) v from e group by 1) q),
    'motivos', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', v) order by v desc, k), '[]') from (select coalesce(motivo, 'guardia') k, count(*) v from a where resultado = 'rechazado' group by 1) q),
    'empresas', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', v) order by v desc, k), '[]') from (select min(empresa) k, count(*) v from e where empresa is not null group by lower(empresa) order by 2 desc, 1 limit 5) q),
    'top_casas', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', v) order by v desc, k), '[]') from (select c.nombre k, count(*) v from e join public.casas c on c.id = e.casa_id group by c.id, c.nombre order by 2 desc, 1 limit 5) q)));
end $$;

-- ---------- Caseta ----------
create function private.mi_caseta() returns uuid language sql stable security definer set search_path = '' as
$$ select u.fracc_id from public.usuarios u where u.user_id = (select auth.uid()) and u.rol = 'seguridad' and private.es_caseta(u.fracc_id) limit 1 $$;

-- Todo lo que la caseta necesita para trabajar sin internet.
create function public.caseta_datos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare f uuid := private.mi_caseta();
begin
  if f is null then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  return jsonb_build_object('ahora', now(),
    'fracc', (select jsonb_build_object('id', id, 'nombre', nombre, 'zona', zona, 'registro_manual', registro_manual, 'clave_publica', clave_publica) from public.fraccionamientos where id = f),
    'guardias', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'pin_hash', pin_hash, 'relevo', relevo) order by relevo, nombre), '[]') from public.guardias where fracc_id = f and activo and pin_hash is not null),
    'casetas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre) order by nombre), '[]') from public.casetas where fracc_id = f and activa),
    'casas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'residente', residente, 'telefono', telefono) order by nombre), '[]') from public.casas where fracc_id = f and baja_at is null),
    'pases', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'folio', folio, 'codigo', codigo)), '[]') from public.pases where fracc_id = f and cancelado_at is null and codigo is not null and hasta > now() and desde < now() + interval '48 hours'),
    'cancelados', (select coalesce(jsonb_agg(id), '[]') from public.pases where fracc_id = f and cancelado_at is not null and hasta > now()),
    'accesos', (select coalesce(jsonb_agg(x order by x.ocurrio_at desc), '[]') from (select a.id, a.pase_id, a.casa_id, c.nombre as casa, a.resultado, a.motivo, a.metodo, a.tipo, a.nombre, a.empresa, a.placas, a.ocurrio_at
        from public.accesos a left join public.casas c on c.id = a.casa_id where a.fracc_id = f and a.ocurrio_at > now() - interval '24 hours' order by a.ocurrio_at desc limit 300) x));
end $$;

-- Recibe lo que la caseta fue guardando. Se puede repetir sin duplicar y un dato malo no detiene a los demas.
create function public.caseta_sube(p_turnos jsonb, p_accesos jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
declare f uuid := private.mi_caseta(); r jsonb; ps public.pases; cs uuid;
begin
  if f is null then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_turnos, '[]')) loop
    begin
      insert into public.turnos (id, fracc_id, guardia_id, caseta_id, inicia, termina, cerrado_at)
        values ((r ->> 'id')::uuid, f, (select id from public.guardias where id = (r ->> 'guardia_id')::uuid and fracc_id = f), (select id from public.casetas where id = (r ->> 'caseta_id')::uuid and fracc_id = f),
          (r ->> 'inicia')::timestamptz, (r ->> 'termina')::timestamptz, (r ->> 'cerrado_at')::timestamptz)
        on conflict (id) do update set cerrado_at = coalesce(turnos.cerrado_at, excluded.cerrado_at) where turnos.fracc_id = f;
    exception when others then raise warning 'turno: %', sqlerrm; end;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_accesos, '[]')) loop
    begin
      ps := null; cs := null;
      select * into ps from public.pases where id = (r ->> 'pase_id')::uuid and fracc_id = f;
      cs := coalesce(ps.casa_id, (select id from public.casas where id = (r ->> 'casa_id')::uuid and fracc_id = f));
      insert into public.accesos (id, fracc_id, casa_id, pase_id, turno_id, caseta_id, guardia, resultado, motivo, metodo, tipo, nombre, empresa, placas, ocurrio_at)
        values ((r ->> 'id')::uuid, f, cs, ps.id, (select id from public.turnos where id = (r ->> 'turno_id')::uuid and fracc_id = f), (select id from public.casetas where id = (r ->> 'caseta_id')::uuid and fracc_id = f),
          left(r ->> 'guardia', 80), r ->> 'resultado', left(r ->> 'motivo', 36), r ->> 'metodo', left(r ->> 'tipo', 12), left(private.limpio(r ->> 'nombre'), 80), left(private.limpio(r ->> 'empresa'), 60), left(r ->> 'placas', 12),
          least(greatest((r ->> 'ocurrio_at')::timestamptz, now() - interval '30 days'), now() + interval '2 minutes'))
        on conflict (id) do nothing;
    exception when others then raise warning 'acceso: %', sqlerrm; end;
  end loop;
end $$;

-- ---------- Solo servidor ----------
create function public.srv_clave(p_fracc uuid) returns jsonb language sql stable security definer set search_path = '' as $$ select privada from private.claves where fracc_id = p_fracc $$;
create function public.srv_guarda_clave(p_fracc uuid, p_publica jsonb, p_privada jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into private.claves (fracc_id, privada) values (p_fracc, p_privada) on conflict do nothing;
  if found then update public.fraccionamientos set clave_publica = p_publica where id = p_fracc; end if;
  return (select privada from private.claves where fracc_id = p_fracc);
end $$;
create function public.srv_codigo(p_id uuid, p_codigo text) returns void language sql volatile security definer set search_path = '' as $$ update public.pases set codigo = p_codigo where id = p_id $$;
create function public.srv_borra_pase(p_id uuid) returns void language sql volatile security definer set search_path = '' as $$ delete from public.pases where id = p_id and codigo is null $$;
-- ajena: la cuenta ya existe y tiene acceso en otro lado. Entonces no se cambia su contrasena: debe entrar con la suya.
create function public.srv_invitacion(p_token text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rol', i.rol, 'usuario', i.usuario, 'fracc', f.nombre, 'casa', c.nombre, 'residente', c.residente, 'user_id', u.id,
    'ajena', u.id is not null and exists (select 1 from public.usuarios x where x.user_id = u.id and (x.fracc_id <> i.fracc_id or x.rol <> i.rol)))
  from private.invitaciones i join public.fraccionamientos f on f.id = i.fracc_id left join public.casas c on c.id = i.casa_id
    left join auth.users u on u.email = i.usuario || '@usuarios.kora.invalid'
  where i.hash = private.huella(p_token) and i.vence_at > now()
$$;
create function public.srv_usa_invitacion(p_token text, p_user uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare i private.invitaciones;
begin
  delete from private.invitaciones where hash = private.huella(p_token) and vence_at > now() returning * into i;
  if i.hash is null then raise exception 'vencida' using errcode = 'KA004'; end if;
  -- contrasena nueva: se cierran las sesiones abiertas, por si perdio el telefono (no aplica a quien ya usa Kora en otro lado)
  if not exists (select 1 from public.usuarios where user_id = p_user and (fracc_id <> i.fracc_id or rol <> i.rol)) then delete from auth.sessions where user_id = p_user; end if;
  insert into public.usuarios (user_id, fracc_id, casa_id, rol) values (p_user, i.fracc_id, i.casa_id, i.rol) on conflict do nothing;
  if i.casa_id is not null then update public.casas set cuenta_at = now() where id = i.casa_id; end if;
end $$;
create function public.srv_caseta(p_fracc uuid, p_user uuid) returns uuid language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_user is not null then insert into public.usuarios (user_id, fracc_id, rol) values (p_user, p_fracc, 'seguridad') on conflict do nothing; end if;
  return (select user_id from public.usuarios where fracc_id = p_fracc and rol = 'seguridad' limit 1);
end $$;
create function public.soy_admin(p_fracc uuid) returns boolean language sql stable set search_path = '' as $$ select private.es_admin(p_fracc) $$;
create function public.usuario_caseta(p_fracc uuid) returns text language sql stable security definer set search_path = '' as $$
  select split_part(a.email, '@', 1) from public.usuarios u join auth.users a on a.id = u.user_id where u.fracc_id = p_fracc and u.rol = 'seguridad' and private.es_admin(p_fracc) limit 1 $$;

-- Alta de un fraccionamiento nuevo (la hace Kora). Devuelve el codigo para que el administrador active su cuenta.
create function private.nuevo_fraccionamiento(p_nombre text, p_usuario_admin text, p_zona text default 'America/Mexico_City') returns table (fracc uuid, codigo text) language plpgsql volatile security definer set search_path = '' as $$
declare f uuid;
begin
  insert into public.fraccionamientos (nombre, zona) values (private.limpio(p_nombre), p_zona) returning id into f;
  insert into public.casetas (fracc_id, nombre) values (f, 'Caseta principal');
  insert into public.guardias (fracc_id, nombre, relevo) values (f, 'Administrador', true);
  return query select f, private.nueva_invitacion(f, null, 'admin', lower(p_usuario_admin));
end $$;

-- 90 dias: se borran los datos personales y quedan las cifras.
create function private.limpiar() returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.accesos set nombre = null, placas = null where ocurrio_at < now() - interval '90 days' and (nombre is not null or placas is not null);
  update public.pases set nombre = '', placas = null, codigo = null where hasta < now() - interval '90 days' and nombre <> '';
  delete from public.frecuentes where usado_at < now() - interval '90 days';
  delete from private.invitaciones where vence_at < now();
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.es_admin(uuid), private.es_caseta(uuid), private.mis_casas(), private.mis_fraccs() to authenticated;
grant execute on function public.mi_sesion(), public.crear_pase(jsonb), public.cancelar_pase(uuid), public.guardar_casa(uuid, uuid, text, text, text), public.importar_casas(uuid, jsonb), public.encender_casa(uuid, boolean),
  public.soltar_casa(uuid, boolean), public.invitar_casa(uuid), public.guardar_ajustes(uuid, text, boolean), public.cerrar_caseta(uuid), public.resumen(uuid, int), public.caseta_datos(), public.caseta_sube(jsonb, jsonb), public.soy_admin(uuid), public.usuario_caseta(uuid) to authenticated;
grant execute on function public.ver_pase(text) to anon, authenticated;
grant execute on function public.srv_clave(uuid), public.srv_guarda_clave(uuid, jsonb, jsonb), public.srv_codigo(uuid, text), public.srv_borra_pase(uuid), public.srv_invitacion(text), public.srv_usa_invitacion(text, uuid), public.srv_caseta(uuid, uuid) to service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
