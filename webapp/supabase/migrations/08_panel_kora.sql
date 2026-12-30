-- Panel de Kora: dar de alta fraccionamientos, ver su plan y pausarlos. No muestra datos de residentes ni de visitas, solo cuentas.
alter table public.fraccionamientos add column activo boolean not null default true;
create table private.equipo (user_id uuid primary key references auth.users on delete cascade, alta_at timestamptz not null default now());
create table private.contratos (
  fracc_id uuid primary key references public.fraccionamientos on delete cascade,
  usuario text not null unique,
  contacto text not null default '' check (length(contacto) <= 80), telefono text check (telefono ~ '^[0-9]{10}$'),
  casas int not null default 0 check (casas between 0 and 5000), precio int check (precio between 0 and 1000000),
  anual boolean not null default false, paga boolean not null default false, prueba_hasta date not null default current_date + 30,
  notas text not null default '' check (length(notas) <= 1000), creado_at timestamptz not null default now()
);
alter table private.equipo enable row level security; alter table private.contratos enable row level security;
insert into private.contratos (fracc_id, usuario) select f.id, split_part(a.email, '@', 1) from public.fraccionamientos f join public.usuarios u on u.fracc_id = f.id and u.rol = 'admin' join auth.users a on a.id = u.user_id on conflict do nothing;

create function private.es_kora() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.equipo where user_id = (select auth.uid())) $$;

-- Invitaciones tambien para el equipo de Kora, que no pertenece a ningun fraccionamiento
alter table private.invitaciones alter column fracc_id drop not null;
alter table private.invitaciones drop constraint invitaciones_rol_check, add constraint invitaciones_rol_check check (rol in ('residente','admin','seguridad','kora') and (rol = 'kora') = (fracc_id is null));
create function private.invitar_kora(p_usuario text) returns text language sql volatile security definer set search_path = '' as $$ select private.nueva_invitacion(null, null, 'kora', lower(p_usuario)) $$;

create or replace function public.srv_invitacion(p_token text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rol', i.rol, 'usuario', i.usuario, 'fracc', coalesce(f.nombre, 'Kora'), 'casa', c.nombre, 'residente', c.residente, 'user_id', u.id,
    'ajena', u.id is not null and (exists (select 1 from public.usuarios x where x.user_id = u.id and (x.fracc_id is distinct from i.fracc_id or x.rol <> i.rol)) or (i.rol <> 'kora' and exists (select 1 from private.equipo e where e.user_id = u.id))))
  from private.invitaciones i left join public.fraccionamientos f on f.id = i.fracc_id left join public.casas c on c.id = i.casa_id
    left join auth.users u on u.email = i.usuario || '@usuarios.kora.invalid'
  where i.hash = private.huella(p_token) and i.vence_at > now()
$$;
create or replace function public.srv_usa_invitacion(p_token text, p_user uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare i private.invitaciones;
begin
  delete from private.invitaciones where hash = private.huella(p_token) and vence_at > now() returning * into i;
  if i.hash is null then raise exception 'vencida' using errcode = 'KA004'; end if;
  -- contrasena nueva: se cierran las sesiones abiertas, por si perdio el telefono (no aplica a quien ya usa Kora en otro lado)
  if not exists (select 1 from public.usuarios where user_id = p_user and (fracc_id is distinct from i.fracc_id or rol <> i.rol)) then delete from auth.sessions where user_id = p_user; end if;
  if i.rol = 'kora' then insert into private.equipo (user_id) values (p_user) on conflict do nothing; return; end if;
  insert into public.usuarios (user_id, fracc_id, casa_id, rol) values (p_user, i.fracc_id, i.casa_id, i.rol) on conflict do nothing;
  if i.casa_id is not null then update public.casas set cuenta_at = now() where id = i.casa_id; end if;
end $$;

create or replace function public.mi_sesion() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_agg(jsonb_build_object('rol', u.rol,
      'fracc', jsonb_build_object('id', f.id, 'nombre', f.nombre, 'zona', f.zona, 'registro_manual', f.registro_manual, 'activo', f.activo),
      'casa', case when c.id is not null then jsonb_build_object('id', c.id, 'nombre', c.nombre, 'residente', c.residente, 'telefono', c.telefono, 'activo', c.activo) end)
      order by f.nombre, u.rol, c.nombre)
    from public.usuarios u join public.fraccionamientos f on f.id = u.fracc_id left join public.casas c on c.id = u.casa_id
    where u.user_id = (select auth.uid()) and (u.rol <> 'seguridad' or private.es_caseta(u.fracc_id))), '[]')
  || case when private.es_kora() then '[{"rol":"kora","fracc":{"id":"kora","nombre":"Kora"}}]'::jsonb else '[]'::jsonb end
$$;

-- En pausa no se crean pases nuevos. Los enviados y la caseta siguen: nadie se queda afuera de golpe.
create function private.fracc_en_pausa() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not (select activo from public.fraccionamientos where id = new.fracc_id) then raise exception 'pausa' using errcode = 'KA006'; end if;
  return new;
end $$;
create trigger pausa before insert on public.pases for each row execute function private.fracc_en_pausa();

create function public.kora_lista() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'zona', f.zona, 'activo', f.activo, 'creado_at', f.creado_at,
      'usuario', k.usuario, 'contacto', k.contacto, 'telefono', k.telefono, 'casas', k.casas, 'precio', k.precio, 'anual', k.anual, 'paga', k.paga, 'prueba_hasta', k.prueba_hasta, 'notas', k.notas,
      'entro', exists (select 1 from public.usuarios u where u.fracc_id = f.id and u.rol = 'admin'),
      'registradas', (select count(*) from public.casas c where c.fracc_id = f.id and c.baja_at is null), 'con_cuenta', (select count(*) from public.casas c where c.fracc_id = f.id and c.baja_at is null and c.cuenta_at is not null),
      'entradas', (select count(*) from public.accesos a where a.fracc_id = f.id and a.resultado = 'entrada' and a.ocurrio_at > now() - interval '30 days')) order by f.nombre), '[]')
    from public.fraccionamientos f left join private.contratos k on k.fracc_id = f.id);
end $$;

create function private.kora_datos(f uuid, p jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
declare tel text := nullif(right(regexp_replace(coalesce(p ->> 'telefono', ''), '[^0-9]', '', 'g'), 10), '');
begin
  if private.limpio(p ->> 'nombre') is null then raise exception 'datos' using errcode = 'KA003'; end if;
  update public.fraccionamientos set nombre = private.limpio(p ->> 'nombre') where id = f;
  update private.contratos set contacto = coalesce(private.limpio(p ->> 'contacto'), ''), telefono = tel, casas = (p ->> 'casas')::int, precio = nullif(p ->> 'precio', '')::int, anual = (p ->> 'anual')::boolean, paga = (p ->> 'paga')::boolean,
    prueba_hasta = coalesce(nullif(p ->> 'prueba_hasta', '')::date, prueba_hasta), notas = left(coalesce(p ->> 'notas', ''), 1000) where fracc_id = f;
exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format then raise exception 'datos' using errcode = 'KA003';
end $$;

create function public.kora_crea(p jsonb) returns text language plpgsql volatile security definer set search_path = '' as $$
declare u text := lower(btrim(coalesce(p ->> 'usuario', ''))); r record;
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  if u !~ '^[a-z][a-z0-9.-]{3,39}$' or u like 'caseta-%' then raise exception 'datos' using errcode = 'KA003'; end if;
  if exists (select 1 from auth.users where email = u || '@usuarios.kora.invalid') or exists (select 1 from private.invitaciones where usuario = u) or exists (select 1 from private.contratos where usuario = u) then raise exception 'repetido' using errcode = 'KA007'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p ->> 'zona') then raise exception 'datos' using errcode = 'KA003'; end if;
  select * into r from private.nuevo_fraccionamiento(p ->> 'nombre', u, p ->> 'zona');
  insert into private.contratos (fracc_id, usuario) values (r.fracc, u);
  perform private.kora_datos(r.fracc, p); perform private.apunta(r.fracc, 'alta por Kora', null);
  return r.codigo;
end $$;
create function public.kora_guarda(p_id uuid, p jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  perform private.kora_datos(p_id, p);
end $$;
create function public.kora_enciende(p_id uuid, p_activo boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  update public.fraccionamientos set activo = p_activo where id = p_id;
  perform private.apunta(p_id, case when p_activo then 'reactivado por Kora' else 'en pausa por Kora' end, null);
end $$;
-- Enlace para el administrador: el primero, o uno nuevo si olvido su contrasena. Queda anotado en la bitacora del fraccionamiento.
create function public.kora_invita(p_id uuid) returns text language plpgsql volatile security definer set search_path = '' as $$
declare u text;
begin
  if not private.es_kora() then raise exception 'sin_permiso' using errcode = 'KA004'; end if;
  select usuario into u from private.contratos where fracc_id = p_id; if u is null then raise exception 'datos' using errcode = 'KA003'; end if;
  delete from private.invitaciones where fracc_id = p_id and rol = 'admin';
  perform private.apunta(p_id, 'enlace de administrador por Kora', null);
  return private.nueva_invitacion(p_id, null, 'admin', u);
end $$;
revoke execute on function private.es_kora(), private.invitar_kora(text), private.fracc_en_pausa(), private.kora_datos(uuid, jsonb), public.kora_lista(), public.kora_crea(jsonb), public.kora_guarda(uuid, jsonb), public.kora_enciende(uuid, boolean), public.kora_invita(uuid) from public, anon, authenticated;
grant execute on function public.kora_lista(), public.kora_crea(jsonb), public.kora_guarda(uuid, jsonb), public.kora_enciende(uuid, boolean), public.kora_invita(uuid) to authenticated;
