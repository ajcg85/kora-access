-- Kora Central: equipo con permisos, cambio de administrador, baja con regreso y eliminacion definitiva.
-- Dueno: todo. Operacion: da de alta, edita y manda enlaces; no pausa, no da de baja y no ve ingresos ni precios especiales.
drop table private.equipo;
create table private.equipo (
  usuario text primary key, nombre text not null check (length(nombre) between 2 and 80), permiso text not null check (permiso in ('dueno','operacion')),
  user_id uuid unique references auth.users on delete set null, alta_at timestamptz not null default now()
);
alter table private.equipo enable row level security;
-- Lo unico que queda de un fraccionamiento eliminado: que existio, quien lo borro y cuando.
create table private.eliminados (nombre text not null, por text not null, at timestamptz not null default now());
alter table private.eliminados enable row level security;
alter table public.fraccionamientos add column baja_at timestamptz;

create function private.es_dueno() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.equipo where user_id = (select auth.uid()) and permiso = 'dueno') $$;
create function private.solo_dueno() returns void language plpgsql stable security definer set search_path = '' as $$ begin if not private.es_dueno() then raise exception 'sin_permiso' using errcode = 'KA004'; end if; end $$;

-- De baja: nadie de ese fraccionamiento entra, ni su caseta. Todo lo demas ya depende de estas cuatro.
create or replace function private.es_admin(f uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.usuarios u join public.fraccionamientos x on x.id = u.fracc_id and x.baja_at is null where u.user_id = (select auth.uid()) and u.fracc_id = f and u.rol = 'admin') $$;
create or replace function private.es_caseta(f uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.usuarios u join public.fraccionamientos x on x.id = u.fracc_id and x.baja_at is null where u.user_id = (select auth.uid()) and u.fracc_id = f and u.rol = 'seguridad')
     and exists (select 1 from auth.sessions s where s.id = ((select auth.jwt()) ->> 'session_id')::uuid) $$;
create or replace function private.mis_casas() returns setof uuid language sql stable security definer set search_path = '' as
$$ select u.casa_id from public.usuarios u join public.fraccionamientos x on x.id = u.fracc_id and x.baja_at is null where u.user_id = (select auth.uid()) and u.rol = 'residente' $$;
create or replace function private.mis_fraccs() returns setof uuid language sql stable security definer set search_path = '' as
$$ select u.fracc_id from public.usuarios u join public.fraccionamientos x on x.id = u.fracc_id and x.baja_at is null where u.user_id = (select auth.uid()) $$;
create or replace function public.mi_sesion() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_agg(jsonb_build_object('rol', u.rol,
      'fracc', jsonb_build_object('id', f.id, 'nombre', f.nombre, 'zona', f.zona, 'registro_manual', f.registro_manual, 'activo', f.activo),
      'casa', case when c.id is not null then jsonb_build_object('id', c.id, 'nombre', c.nombre, 'residente', c.residente, 'telefono', c.telefono, 'activo', c.activo) end)
      order by f.nombre, u.rol, c.nombre)
    from public.usuarios u join public.fraccionamientos f on f.id = u.fracc_id and f.baja_at is null left join public.casas c on c.id = u.casa_id
    where u.user_id = (select auth.uid()) and (u.rol <> 'seguridad' or private.es_caseta(u.fracc_id))), '[]')
  || coalesce((select jsonb_build_array(jsonb_build_object('rol', 'kora', 'permiso', e.permiso, 'fracc', jsonb_build_object('id', 'kora', 'nombre', 'Kora'))) from private.equipo e where e.user_id = (select auth.uid())), '[]')
$$;

create or replace function public.srv_invitacion(p_token text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rol', i.rol, 'usuario', i.usuario, 'fracc', coalesce(f.nombre, 'Kora'), 'casa', c.nombre, 'residente', c.residente, 'user_id', u.id,
    'ajena', u.id is not null and (exists (select 1 from public.usuarios x where x.user_id = u.id and (x.fracc_id is distinct from i.fracc_id or x.rol <> i.rol)) or (i.rol <> 'kora' and exists (select 1 from private.equipo e where e.user_id = u.id))))
  from private.invitaciones i left join public.fraccionamientos f on f.id = i.fracc_id left join public.casas c on c.id = i.casa_id
    left join auth.users u on u.email = i.usuario || '@usuarios.kora.invalid'
  where i.hash = private.huella(p_token) and i.vence_at > now() and f.baja_at is null
$$;
create or replace function public.srv_enlace_caseta(p_token text, p_usar boolean) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare f uuid;
begin
  select i.fracc_id into f from private.invitaciones i join public.fraccionamientos x on x.id = i.fracc_id and x.baja_at is null where i.hash = private.huella(p_token) and i.rol = 'seguridad' and i.vence_at > now();
  if p_usar and f is not null then delete from private.invitaciones where hash = private.huella(p_token); if not found then f := null; end if; end if;
  return case when f is not null then jsonb_build_object('fracc', f, 'correo', (select a.email from public.usuarios u join auth.users a on a.id = u.user_id where u.fracc_id = f and u.rol = 'seguridad' limit 1)) end;
end $$;
create or replace function public.srv_usa_invitacion(p_token text, p_user uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare i private.invitaciones;
begin
  delete from private.invitaciones where hash = private.huella(p_token) and vence_at > now() returning * into i;
  if i.hash is null then raise exception 'vencida' using errcode = 'KA004'; end if;
  -- contrasena nueva: se cierran las sesiones abiertas, por si perdio el telefono (no aplica a quien ya usa Kora en otro lado)
  if not exists (select 1 from public.usuarios where user_id = p_user and (fracc_id is distinct from i.fracc_id or rol <> i.rol)) then delete from auth.sessions where user_id = p_user; end if;
  if i.rol = 'kora' then
    update private.equipo set user_id = p_user where usuario = i.usuario;
    if not found then raise exception 'vencida' using errcode = 'KA004'; end if;
    return;
  end if;
  insert into public.usuarios (user_id, fracc_id, casa_id, rol) values (p_user, i.fracc_id, i.casa_id, i.rol) on conflict do nothing;
  if i.casa_id is not null then update public.casas set cuenta_at = now() where id = i.casa_id; end if;
end $$;

-- Un usuario esta libre si no lo tiene nadie. Una cuenta que ya no entra a ningun lado se puede volver a usar.
create function private.usuario_libre(u text) returns boolean language sql stable security definer set search_path = '' as $$
  select u ~ '^[a-z][a-z0-9.-]{3,39}$' and u not like 'caseta-%' and not exists (select 1 from private.contratos where usuario = u) and not exists (select 1 from private.equipo where usuario = u) and not exists (select 1 from private.invitaciones where usuario = u)
    and not exists (select 1 from auth.users a join public.usuarios x on x.user_id = a.id where a.email = u || '@usuarios.kora.invalid') $$;
-- Borra las cuentas que ya no entran a ningun lado (el celular del residente es dato personal).
create function private.borra_cuentas(ids uuid[]) returns void language sql volatile security definer set search_path = '' as $$
  delete from auth.users a where a.id = any(ids) and a.email like '%@usuarios.kora.invalid' and not exists (select 1 from public.usuarios u where u.user_id = a.id) and not exists (select 1 from private.equipo e where e.user_id = a.id) $$;

create or replace function public.kora_lista() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d boolean := private.es_dueno();
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'zona', f.zona, 'activo', f.activo, 'baja_at', f.baja_at, 'creado_at', f.creado_at,
      'usuario', k.usuario, 'contacto', k.contacto, 'telefono', k.telefono, 'casas', k.casas, 'paga', k.paga, 'prueba_hasta', k.prueba_hasta, 'notas', k.notas,
      'entro', exists (select 1 from public.usuarios u where u.fracc_id = f.id and u.rol = 'admin'),
      'registradas', (select count(*) from public.casas c where c.fracc_id = f.id and c.baja_at is null), 'con_cuenta', (select count(*) from public.casas c where c.fracc_id = f.id and c.baja_at is null and c.cuenta_at is not null),
      'entradas', (select count(*) from public.accesos a where a.fracc_id = f.id and a.resultado = 'entrada' and a.ocurrio_at > now() - interval '30 days'))
      || case when d then jsonb_build_object('precio', k.precio, 'anual', k.anual) else '{}' end order by f.nombre), '[]')
    from public.fraccionamientos f left join private.contratos k on k.fracc_id = f.id);
end $$;
-- Operacion no cambia lo que se cobra: esos campos se quedan como estaban.
create or replace function private.kora_datos(f uuid, p jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
declare tel text := nullif(right(regexp_replace(coalesce(p ->> 'telefono', ''), '[^0-9]', '', 'g'), 10), ''); d boolean := private.es_dueno();
begin
  if private.limpio(p ->> 'nombre') is null then raise exception 'datos' using errcode = 'KA003'; end if;
  update public.fraccionamientos set nombre = private.limpio(p ->> 'nombre') where id = f;
  update private.contratos set contacto = coalesce(private.limpio(p ->> 'contacto'), ''), telefono = tel, casas = (p ->> 'casas')::int, notas = left(coalesce(p ->> 'notas', ''), 1000),
    precio = case when d then nullif(p ->> 'precio', '')::int else precio end, anual = case when d then (p ->> 'anual')::boolean else anual end, paga = case when d then (p ->> 'paga')::boolean else paga end,
    prueba_hasta = case when d then coalesce(nullif(p ->> 'prueba_hasta', '')::date, prueba_hasta) else prueba_hasta end where fracc_id = f;
exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format then raise exception 'datos' using errcode = 'KA003';
end $$;
create or replace function public.kora_crea(p jsonb) returns text language plpgsql volatile security definer set search_path = '' as $$
declare u text := lower(btrim(coalesce(p ->> 'usuario', ''))); r record;
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  if u !~ '^[a-z][a-z0-9.-]{3,39}$' then raise exception 'datos' using errcode = 'KA003'; end if;
  if not private.usuario_libre(u) then raise exception 'repetido' using errcode = 'KA007'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p ->> 'zona') then raise exception 'datos' using errcode = 'KA003'; end if;
  select * into r from private.nuevo_fraccionamiento(p ->> 'nombre', u, p ->> 'zona');
  insert into private.contratos (fracc_id, usuario) values (r.fracc, u);
  perform private.kora_datos(r.fracc, p); perform private.apunta(r.fracc, 'alta por Kora', null);
  return r.codigo;
end $$;
create or replace function public.kora_enciende(p_id uuid, p_activo boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.solo_dueno();
  update public.fraccionamientos set activo = p_activo where id = p_id;
  perform private.apunta(p_id, case when p_activo then 'reactivado por Kora' else 'en pausa por Kora' end, null);
end $$;
-- El administrador anterior pierde el acceso al momento. Casas, residentes y pases no se tocan.
create function public.kora_cambia_admin(p_id uuid, p_usuario text, p_contacto text, p_telefono text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare u text := lower(btrim(coalesce(p_usuario, ''))); tel text := nullif(right(regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g'), 10), ''); ids uuid[];
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  perform 1 from public.fraccionamientos where id = p_id and baja_at is null for update;
  if not found or u !~ '^[a-z][a-z0-9.-]{3,39}$' or tel !~ '^[0-9]{10}$' then raise exception 'datos' using errcode = 'KA003'; end if;
  if not private.usuario_libre(u) then raise exception 'repetido' using errcode = 'KA007'; end if;
  with x as (delete from public.usuarios where fracc_id = p_id and rol = 'admin' returning user_id) select array_agg(user_id) into ids from x;
  delete from private.invitaciones where fracc_id = p_id and rol = 'admin';
  insert into private.contratos (fracc_id, usuario, contacto, telefono) values (p_id, u, coalesce(left(private.limpio(p_contacto), 80), ''), tel)
    on conflict (fracc_id) do update set usuario = excluded.usuario, contacto = excluded.contacto, telefono = excluded.telefono;
  perform private.borra_cuentas(ids); perform private.apunta(p_id, 'cambio de administrador por Kora', u);
  return private.nueva_invitacion(p_id, null, 'admin', u);
end $$;
create function public.kora_baja(p_id uuid, p_baja boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.solo_dueno();
  update public.fraccionamientos set baja_at = case when p_baja then now() end where id = p_id;
  if not found then raise exception 'datos' using errcode = 'KA003'; end if;
  perform private.apunta(p_id, case when p_baja then 'baja por Kora' else 'recuperado por Kora' end, null);
end $$;
create function public.kora_elimina(p_id uuid, p_nombre text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare n text; ids uuid[];
begin
  perform private.solo_dueno();
  select nombre into n from public.fraccionamientos where id = p_id and baja_at is not null for update;
  if n is null or lower(private.limpio(p_nombre)) is distinct from lower(n) then raise exception 'datos' using errcode = 'KA003'; end if;
  select array_agg(distinct user_id) into ids from public.usuarios where fracc_id = p_id;
  delete from public.fraccionamientos where id = p_id;
  perform private.borra_cuentas(ids);
  insert into private.eliminados (nombre, por) select n, usuario from private.equipo where user_id = (select auth.uid());
end $$;

-- ---------- Equipo ----------
-- Siempre queda un dueno que ya entro, para no quedarse fuera.
create function private.queda_dueno() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not exists (select 1 from private.equipo where permiso = 'dueno' and user_id is not null) then raise exception 'ultimo' using errcode = 'KA008'; end if; end $$;
create function public.kora_equipo() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.solo_dueno();
  return (select jsonb_agg(jsonb_build_object('usuario', usuario, 'nombre', nombre, 'permiso', permiso, 'entro', user_id is not null, 'yo', user_id is not distinct from (select auth.uid())) order by nombre) from private.equipo);
end $$;
create function public.kora_agrega(p_usuario text, p_nombre text, p_permiso text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare u text := lower(btrim(coalesce(p_usuario, '')));
begin
  perform private.solo_dueno();
  if u !~ '^[a-z][a-z0-9.-]{3,39}$' then raise exception 'datos' using errcode = 'KA003'; end if;
  if not private.usuario_libre(u) then raise exception 'repetido' using errcode = 'KA007'; end if;
  insert into private.equipo (usuario, nombre, permiso) values (u, private.limpio(p_nombre), p_permiso);
  return private.nueva_invitacion(null, null, 'kora', u);
exception when check_violation or not_null_violation then raise exception 'datos' using errcode = 'KA003';
end $$;
create function public.kora_enlace(p_usuario text) returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.solo_dueno();
  if not exists (select 1 from private.equipo where usuario = p_usuario) then raise exception 'datos' using errcode = 'KA003'; end if;
  delete from private.invitaciones where rol = 'kora' and usuario = p_usuario;
  return private.nueva_invitacion(null, null, 'kora', p_usuario);
end $$;
create function public.kora_permiso(p_usuario text, p_permiso text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.solo_dueno(); lock table private.equipo in share row exclusive mode; perform private.solo_dueno();
  update private.equipo set permiso = p_permiso where usuario = p_usuario; perform private.queda_dueno();
exception when check_violation then raise exception 'datos' using errcode = 'KA003';
end $$;
create function public.kora_quita(p_usuario text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare id uuid;
begin
  perform private.solo_dueno(); lock table private.equipo in share row exclusive mode; perform private.solo_dueno();
  delete from private.equipo where usuario = p_usuario returning user_id into id; perform private.queda_dueno();
  delete from private.invitaciones where rol = 'kora' and usuario = p_usuario; perform private.borra_cuentas(array[id]);
end $$;
-- Primer dueno: se crea desde la base, no desde la pantalla.
create or replace function private.invitar_kora(p_usuario text) returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into private.equipo (usuario, nombre, permiso) values (lower(p_usuario), initcap(p_usuario), 'dueno') on conflict (usuario) do nothing;
  delete from private.invitaciones where rol = 'kora' and usuario = lower(p_usuario);
  return private.nueva_invitacion(null, null, 'kora', lower(p_usuario));
end $$;
revoke execute on function private.es_dueno(), private.solo_dueno(), private.usuario_libre(text), private.borra_cuentas(uuid[]), private.queda_dueno(), private.invitar_kora(text), public.kora_cambia_admin(uuid, text, text, text), public.kora_baja(uuid, boolean), public.kora_elimina(uuid, text), public.kora_equipo(), public.kora_agrega(text, text, text), public.kora_enlace(text), public.kora_permiso(text, text), public.kora_quita(text) from public, anon, authenticated;
grant execute on function public.kora_cambia_admin(uuid, text, text, text), public.kora_baja(uuid, boolean), public.kora_elimina(uuid, text), public.kora_equipo(), public.kora_agrega(text, text, text), public.kora_enlace(text), public.kora_permiso(text, text), public.kora_quita(text) to authenticated;
