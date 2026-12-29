-- Kora: control de acceso por QR. Cada tabla lleva fracc_id y RLS; las escrituras pasan por funciones.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create table public.fraccionamientos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 2 and 80),
  zona text not null default 'America/Mexico_City',
  registro_manual boolean not null default true,
  clave_publica jsonb,
  creado_at timestamptz not null default now()
);
-- La llave que firma los pases nunca sale del servidor.
create table private.claves (fracc_id uuid primary key references public.fraccionamientos on delete cascade, privada jsonb not null);

create table public.casas (
  id uuid primary key default gen_random_uuid(),
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  residente text not null default '' check (length(residente) <= 120),
  telefono text check (telefono ~ '^[0-9]{10}$'),
  activo boolean not null default true,
  invitada_at timestamptz, cuenta_at timestamptz, baja_at timestamptz,
  vive_desde timestamptz not null default now(), -- el residente solo ve lo ocurrido desde que vive ahi
  creado_at timestamptz not null default now()
);
create unique index casas_nombre on public.casas (fracc_id, lower(btrim(nombre))) where baja_at is null;

create table public.usuarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  casa_id uuid references public.casas on delete cascade,
  rol text not null check (rol in ('residente','seguridad','admin')),
  aviso_at timestamptz not null default now(),
  check ((rol = 'residente') = (casa_id is not null)),
  unique nulls not distinct (user_id, fracc_id, rol, casa_id)
);
create index usuarios_fracc on public.usuarios (fracc_id);
create index usuarios_casa on public.usuarios (casa_id);

create table private.invitaciones (
  hash text primary key,
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  casa_id uuid references public.casas on delete cascade,
  rol text not null check (rol in ('residente','admin')),
  usuario text not null,
  vence_at timestamptz not null default now() + interval '7 days'
);
create index invitaciones_casa on private.invitaciones (casa_id);
create index invitaciones_fracc on private.invitaciones (fracc_id);

create table public.casetas (
  id uuid primary key default gen_random_uuid(),
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 40),
  activa boolean not null default true
);
create index casetas_fracc on public.casetas (fracc_id);

create table public.guardias (
  id uuid primary key default gen_random_uuid(),
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 2 and 80),
  pin_hash text check (pin_hash ~ '^[0-9a-f]{64}$'), -- PBKDF2 con el id como sal: la caseta lo comprueba sin internet
  relevo boolean not null default false,             -- el usuario "Administrador", para cuando no llega el relevo
  activo boolean not null default true
);
create index guardias_fracc on public.guardias (fracc_id);

create table public.turnos (
  id uuid primary key,
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  guardia_id uuid references public.guardias on delete set null,
  caseta_id uuid references public.casetas on delete set null,
  inicia timestamptz not null, termina timestamptz not null, cerrado_at timestamptz
);
create index turnos_fracc on public.turnos (fracc_id, inicia desc);
create index turnos_guardia on public.turnos (guardia_id);
create index turnos_caseta on public.turnos (caseta_id);

create table public.frecuentes (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas on delete cascade,
  tipo text not null check (tipo in ('visita','proveedor','personal')),
  nombre text not null check (length(btrim(nombre)) between 3 and 80),
  empresa text check (length(empresa) <= 60),
  placas text check (length(placas) <= 12),
  dias smallint[], h_ini smallint, h_fin smallint,
  usado_at timestamptz not null default now()
);
create index frecuentes_casa on public.frecuentes (casa_id);

create table public.pases (
  id uuid primary key default gen_random_uuid(),
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  casa_id uuid not null references public.casas on delete cascade,
  tipo text not null check (tipo in ('visita','proveedor','personal')),
  nombre text not null, empresa text, placas text,
  desde timestamptz not null, hasta timestamptz not null,
  dias smallint[], h_ini smallint, h_fin smallint, -- solo personal: dias 0-6 (domingo = 0) y minutos del dia
  folio text not null, enlace text not null unique, codigo text,
  cancelado_at timestamptz,
  creado_at timestamptz not null default now()
);
create index pases_casa on public.pases (casa_id, creado_at desc);
create index pases_vigentes on public.pases (fracc_id, hasta);

create table public.accesos (
  id uuid primary key,
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  casa_id uuid references public.casas on delete set null,
  pase_id uuid references public.pases on delete set null,
  turno_id uuid references public.turnos on delete set null,
  caseta_id uuid references public.casetas on delete set null,
  guardia text,
  resultado text not null check (resultado in ('entrada','salida','rechazado')),
  motivo text, metodo text not null check (metodo in ('qr','folio','manual')),
  tipo text, nombre text, empresa text, placas text,
  ocurrio_at timestamptz not null, recibido_at timestamptz not null default now()
);
create index accesos_fracc on public.accesos (fracc_id, ocurrio_at desc);
create index accesos_casa on public.accesos (casa_id, ocurrio_at desc);
create index accesos_pase on public.accesos (pase_id);
create index accesos_turno on public.accesos (turno_id);
create index accesos_caseta on public.accesos (caseta_id);

-- Quien encendio, apago o dio de baja una casa.
create table public.bitacora (
  id bigint generated always as identity primary key,
  fracc_id uuid not null references public.fraccionamientos on delete cascade,
  user_id uuid, accion text not null, detalle text, at timestamptz not null default now()
);
create index bitacora_fracc on public.bitacora (fracc_id, at desc);

-- ---------- Permisos ----------
create function private.es_admin(f uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.usuarios u where u.user_id = (select auth.uid()) and u.fracc_id = f and u.rol = 'admin') $$;
-- La caseta ademas necesita una sesion que siga abierta: al cerrarla a distancia deja de ver datos al momento.
create function private.es_caseta(f uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.usuarios u where u.user_id = (select auth.uid()) and u.fracc_id = f and u.rol = 'seguridad')
     and exists (select 1 from auth.sessions s where s.id = ((select auth.jwt()) ->> 'session_id')::uuid) $$;
create function private.mis_casas() returns setof uuid language sql stable security definer set search_path = '' as
$$ select u.casa_id from public.usuarios u where u.user_id = (select auth.uid()) and u.rol = 'residente' $$;
create function private.mis_fraccs() returns setof uuid language sql stable security definer set search_path = '' as
$$ select u.fracc_id from public.usuarios u where u.user_id = (select auth.uid()) $$;

alter table public.fraccionamientos enable row level security;
alter table public.casas enable row level security;
alter table public.usuarios enable row level security;
alter table public.casetas enable row level security;
alter table public.guardias enable row level security;
alter table public.turnos enable row level security;
alter table public.frecuentes enable row level security;
alter table public.pases enable row level security;
alter table public.accesos enable row level security;
alter table public.bitacora enable row level security;
alter table private.claves enable row level security;
alter table private.invitaciones enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant insert (casa_id, tipo, nombre, empresa, placas, dias, h_ini, h_fin), delete on public.frecuentes to authenticated;
grant insert (fracc_id, nombre), update (nombre, activa) on public.casetas to authenticated;
grant insert (id, fracc_id, nombre, pin_hash), update (nombre, pin_hash, activo) on public.guardias to authenticated;
grant all on all tables in schema public to service_role;

create policy ver on public.fraccionamientos for select to authenticated using (id in (select private.mis_fraccs()));
create policy ver on public.usuarios for select to authenticated using (user_id = (select auth.uid()));
create policy ver on public.casas for select to authenticated using (id in (select private.mis_casas()) or private.es_admin(fracc_id));
create policy ver on public.casetas for select to authenticated using (private.es_admin(fracc_id));
create policy crear on public.casetas for insert to authenticated with check (private.es_admin(fracc_id));
create policy editar on public.casetas for update to authenticated using (private.es_admin(fracc_id)) with check (private.es_admin(fracc_id));
create policy ver on public.guardias for select to authenticated using (private.es_admin(fracc_id));
create policy crear on public.guardias for insert to authenticated with check (private.es_admin(fracc_id));
create policy editar on public.guardias for update to authenticated using (private.es_admin(fracc_id)) with check (private.es_admin(fracc_id));
create policy ver on public.turnos for select to authenticated using (private.es_admin(fracc_id));
create policy ver on public.frecuentes for select to authenticated using (casa_id in (select private.mis_casas()));
create policy crear on public.frecuentes for insert to authenticated with check (casa_id in (select private.mis_casas()));
create policy quitar on public.frecuentes for delete to authenticated using (casa_id in (select private.mis_casas()));
create policy ver on public.pases for select to authenticated using ((casa_id in (select private.mis_casas()) and creado_at >= (select c.vive_desde from public.casas c where c.id = casa_id)) or private.es_admin(fracc_id));
create policy ver on public.accesos for select to authenticated using ((casa_id in (select private.mis_casas()) and ocurrio_at >= (select c.vive_desde from public.casas c where c.id = casa_id)) or private.es_admin(fracc_id));
create policy ver on public.bitacora for select to authenticated using (private.es_admin(fracc_id));
