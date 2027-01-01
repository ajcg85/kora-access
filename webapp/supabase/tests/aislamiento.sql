-- Nadie ve ni cambia lo que no es suyo. Corre dentro de una transaccion y no deja datos.
begin;
create temp table t (k text primary key, v uuid); grant select, insert on t to authenticated, anon;
insert into t select k, gen_random_uuid() from unnest(array['adminA','adminB','resA','resA2','resB','gdA','sA','gdB','sB','nadie']) k;
create function pg_temp.id(x text) returns uuid language sql as $$ select v from t where k = x $$;
create function pg_temp.soy(x text, s text default null) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select v from t where k = x), 'session_id', (select v from t where k = coalesce(s, case when x not like 'gd%' then x end)))::text, true) $$;
create function pg_temp.falla(q text, cod text) returns void language plpgsql as $$ begin execute q; raise exception 'DEBIO FALLAR: %', q; exception when others then if sqlstate <> cod then raise exception 'esperaba % y fue % (%): %', cod, sqlstate, sqlerrm, q; end if; end $$;
create function pg_temp.igual(a anyelement, b anyelement, m text) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'FALLA %: % <> %', m, a, b; end if; end $$;
insert into auth.users (id, email) select v, k || '@x.invalid' from t where k not in ('sA','sB');
insert into auth.sessions (id, user_id) select v, v from t where k not in ('sA','sB','gdA','gdB');
insert into auth.sessions (id, user_id) values (pg_temp.id('sA'), pg_temp.id('gdA')), (pg_temp.id('sB'), pg_temp.id('gdB'));
insert into t select 'fA', fracc from private.nuevo_fraccionamiento('Los Pinos', 'admina');
insert into t select 'fB', fracc from private.nuevo_fraccionamiento('Las Palmas', 'adminb');
insert into public.casas (fracc_id, nombre, telefono) values (pg_temp.id('fA'), 'Casa 1', '5500000001'), (pg_temp.id('fA'), 'Casa 2', '5500000002'), (pg_temp.id('fB'), 'Casa 1', '5500000003');
insert into t select 'cA1', id from public.casas where fracc_id = pg_temp.id('fA') and nombre = 'Casa 1' union all select 'cA2', id from public.casas where nombre = 'Casa 2' and fracc_id = pg_temp.id('fA') union all select 'cB1', id from public.casas where fracc_id = pg_temp.id('fB');
insert into public.usuarios (user_id, fracc_id, casa_id, rol) values (pg_temp.id('adminA'), pg_temp.id('fA'), null, 'admin'), (pg_temp.id('adminB'), pg_temp.id('fB'), null, 'admin'), (pg_temp.id('gdA'), pg_temp.id('fA'), null, 'seguridad'), (pg_temp.id('gdB'), pg_temp.id('fB'), null, 'seguridad'),
  (pg_temp.id('resA'), pg_temp.id('fA'), pg_temp.id('cA1'), 'residente'), (pg_temp.id('resA2'), pg_temp.id('fA'), pg_temp.id('cA2'), 'residente'), (pg_temp.id('resB'), pg_temp.id('fB'), pg_temp.id('cB1'), 'residente');
set local role authenticated;

-- Residente: crea en su casa y no en otra
select pg_temp.soy('resA');
create temp table hecho as select public.crear_pase(jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'visita', 'nombre', '  Ana   López ', 'hasta', now() + interval '4 hours', 'frecuente', true)) j;
grant select on hecho to anon; select pg_temp.igual((select j ->> 'nombre' from hecho), 'Ana López', 'nombre limpio');
select pg_temp.igual((select count(*) from public.frecuentes), 1::bigint, 'frecuente');
select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA2'), 'tipo', 'visita', 'nombre', 'Ana', 'hasta', now() + interval '1 hour')), 'KA004');
select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'visita', 'nombre', 'Ana', 'hasta', now() + interval '49 hours')), 'KA003');
select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'proveedor', 'nombre', 'Ana', 'empresa', 'Gas', 'hasta', now() + interval '25 hours')), 'KA003');
select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'proveedor', 'nombre', 'Ana', 'hasta', now() + interval '2 hours')), 'KA003');
select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'personal', 'nombre', 'Ana', 'dias', '[1]'::jsonb, 'h_ini', 480, 'h_fin', 1080, 'hasta', now() + interval '8 days')), 'KA003');
select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'personal', 'nombre', 'Ana', 'dias', '[]'::jsonb, 'h_ini', 480, 'h_fin', 1080, 'hasta', now() + interval '6 days')), 'KA003');
select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'visita', 'nombre', 'Ana', 'hasta', now() - interval '1 hour')), 'KA003');
select pg_temp.falla('insert into public.pases (fracc_id) values (gen_random_uuid())', '42501');
select pg_temp.falla('update public.casas set activo = true', '42501');
select pg_temp.falla('select * from private.claves', '42501');
select pg_temp.falla('select * from private.invitaciones', '42501');
select pg_temp.falla(format('select public.srv_clave(%L)', pg_temp.id('fA')), '42501');
select pg_temp.falla(format('select public.encender_casa(%L, false)', pg_temp.id('cA1')), 'KA004');
select pg_temp.falla(format('select public.invitar_casa(%L)', pg_temp.id('cA1')), 'KA004');
select pg_temp.falla(format('select public.resumen(%L, 7)', pg_temp.id('fA')), 'KA004');
select pg_temp.falla('select public.caseta_datos()', 'KA004');
select pg_temp.falla(format('insert into public.frecuentes (casa_id, tipo, nombre) values (%L, ''visita'', ''Pepe'')', pg_temp.id('cA2')), '42501');
select pg_temp.igual((select count(*) from public.casas), 1::bigint, 'residente ve solo su casa');
select pg_temp.igual((select count(*) from public.guardias), 0::bigint, 'residente no ve guardias');

-- Vecino y otro fraccionamiento
select pg_temp.soy('resA2'); select pg_temp.igual((select count(*) from public.pases), 0::bigint, 'vecino no ve pases');
select pg_temp.falla(format('select public.cancelar_pase(%L)', (select j ->> 'id' from hecho)), 'KA004');
select pg_temp.soy('adminB'); select pg_temp.igual((select count(*) from public.pases), 0::bigint, 'otro admin no ve pases'); select pg_temp.igual((select count(*) from public.casas), 1::bigint, 'otro admin ve sus casas');
select pg_temp.falla(format('select public.guardar_casa(%L, null, ''X'', ''Y'', null)', pg_temp.id('fA')), 'KA004');
select pg_temp.falla(format('select public.guardar_casa(%L, %L, ''X'', ''Y'', null)', pg_temp.id('fB'), pg_temp.id('cA1')), 'KA004');
select pg_temp.falla(format('select public.soltar_casa(%L, true)', pg_temp.id('cA1')), 'KA004');
select pg_temp.falla(format('select public.cerrar_caseta(%L)', pg_temp.id('fA')), 'KA004');
select pg_temp.falla(format('insert into public.guardias (fracc_id, nombre) values (%L, ''Intruso'')', pg_temp.id('fA')), '42501');
select pg_temp.igual(public.usuario_caseta(pg_temp.id('fA')), null::text, 'otro admin no ve usuario de caseta');
select pg_temp.soy('nadie'); select pg_temp.igual(public.mi_sesion(), '[]'::jsonb, 'cuenta sin acceso'); select pg_temp.igual((select count(*) from public.fraccionamientos), 0::bigint, 'cuenta sin acceso no ve nada');

-- Caseta: con sesion viva trabaja, y no puede apuntar a otro fraccionamiento
reset role; select public.srv_codigo((j ->> 'id')::uuid, 'K1.x.y') from hecho; set local role authenticated;
select pg_temp.soy('gdA', 'sA');
select pg_temp.igual(jsonb_array_length(public.caseta_datos() -> 'pases'), 1, 'caseta ve el pase');
select public.caseta_sube('[]', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-4000-8000-000000000001', 'pase_id', (select j ->> 'id' from hecho), 'resultado', 'entrada', 'metodo', 'qr', 'nombre', 'Ana López', 'tipo', 'visita', 'ocurrio_at', now()),
  jsonb_build_object('id', 'esto-no-es-un-id', 'resultado', 'entrada', 'metodo', 'qr', 'ocurrio_at', now()),
  jsonb_build_object('id', '00000000-0000-4000-8000-000000000002', 'casa_id', pg_temp.id('cB1'), 'resultado', 'rechazado', 'motivo', 'vencido', 'metodo', 'manual', 'ocurrio_at', now())));
select public.caseta_sube('[]', jsonb_build_array(jsonb_build_object('id', '00000000-0000-4000-8000-000000000001', 'resultado', 'entrada', 'metodo', 'qr', 'ocurrio_at', now())));
select pg_temp.igual((select count(*) from public.casas), 0::bigint, 'caseta no lee tablas directo');
select pg_temp.soy('gdB', 'sA'); select pg_temp.igual(jsonb_array_length(public.caseta_datos() -> 'pases'), 0, 'otra caseta no ve el pase');
select pg_temp.soy('adminA');
select pg_temp.igual((select count(*) from public.accesos), 2::bigint, 'repetidos y malos no entran');
select pg_temp.igual((select casa_id from public.accesos where resultado = 'rechazado'), null::uuid, 'casa ajena se ignora');
select pg_temp.igual((public.resumen(pg_temp.id('fA'), 7) ->> 'entradas')::int, 1, 'resumen');
select pg_temp.igual(jsonb_array_length(public.resumen(pg_temp.id('fA'), 7) -> 'por_dia'), 7, 'siete dias');
select pg_temp.igual(length(public.invitar_caseta(pg_temp.id('fA'))), 28, 'enlace de caseta'); select pg_temp.falla(format('select public.invitar_caseta(%L)', pg_temp.id('fB')), 'KA004'); select pg_temp.falla('select public.srv_enlace_caseta(''x'', false)', '42501');
select pg_temp.soy('resA'); select pg_temp.falla(format('select public.invitar_caseta(%L)', pg_temp.id('fA')), 'KA004'); select pg_temp.soy('gdA', 'sA'); select pg_temp.falla(format('select public.invitar_caseta(%L)', pg_temp.id('fA')), 'KA004'); select pg_temp.soy('adminA');
select public.cerrar_caseta(pg_temp.id('fA')); reset role; select pg_temp.igual((select count(*) from private.invitaciones where rol = 'seguridad'), 0::bigint, 'desconectar anula enlaces'); set local role authenticated;
select pg_temp.soy('gdA', 'sA'); select pg_temp.falla('select public.caseta_datos()', 'KA004'); select pg_temp.igual(public.mi_sesion(), '[]'::jsonb, 'caseta desconectada');

-- Apagado: no crea nuevos y los ya enviados siguen
select pg_temp.soy('adminA'); select public.encender_casa(pg_temp.id('cA1'), false);
select pg_temp.soy('resA'); select pg_temp.falla(format('select public.crear_pase(%L)', jsonb_build_object('casa_id', pg_temp.id('cA1'), 'tipo', 'visita', 'nombre', 'Ana', 'hasta', now() + interval '1 hour')), 'KA001');
select pg_temp.igual((select count(*) from public.pases where cancelado_at is null), 1::bigint, 'pase previo sigue vigente');
-- Cambio de celular: la cuenta anterior pierde acceso
select pg_temp.soy('adminA'); select public.guardar_casa(pg_temp.id('fA'), pg_temp.id('cA1'), 'Casa 1', 'Nueva', '+52 55 9999 0000');
select pg_temp.soy('resA'); select pg_temp.igual((select count(*) from public.pases), 0::bigint, 'residente anterior sin acceso');
select pg_temp.soy('adminA'); select public.soltar_casa(pg_temp.id('cA1'), true);
select pg_temp.igual((select count(*) from public.pases where cancelado_at is null), 0::bigint, 'baja cancela pases');
select pg_temp.falla(format('select public.guardar_casa(%L, null, '' casa 2 '', '''', null)', pg_temp.id('fA')), 'KA005');
-- Panel de Kora: solo el equipo
do $$ declare f text; begin foreach f in array array['adminA','resB','nadie'] loop perform pg_temp.soy(f); perform pg_temp.falla('select public.kora_lista()', 'KA004'); perform pg_temp.falla('select public.kora_crea(''{}'')', 'KA004'); perform pg_temp.falla(format('select public.kora_enciende(%L, false)', pg_temp.id('fA')), 'KA004'); perform pg_temp.falla(format('select public.kora_invita(%L)', pg_temp.id('fA')), 'KA004'); perform pg_temp.falla(format('select public.kora_guarda(%L, ''{}'')', pg_temp.id('fA')), 'KA004'); perform pg_temp.falla('select private.invitar_kora(''yo'')', '42501'); end loop; end $$;
-- Visita sin cuenta
-- Sesion cerrada: la llave que quedo guardada en un telefono ya no abre nada
select pg_temp.soy('adminA'); select pg_temp.igual(private.es_admin(pg_temp.id('fA')), true, 'sesion abierta');
reset role; delete from auth.sessions where id in (pg_temp.id('adminA'), pg_temp.id('resB')); set local role authenticated;
select pg_temp.igual(private.es_admin(pg_temp.id('fA')), false, 'admin con sesion cerrada'); select pg_temp.igual((select count(*) from public.casas), 0::bigint, 'casas con sesion cerrada'); select pg_temp.igual((select count(*) from public.accesos), 0::bigint, 'historial con sesion cerrada');
select pg_temp.soy('resB'); select pg_temp.igual((select count(*) from public.pases), 0::bigint, 'residente con sesion cerrada');
select pg_temp.soy('resA2', 'resA'); select pg_temp.igual((select count(*) from private.mis_casas()), 0::bigint, 'sesion de otra persona');
reset role; set local role anon; select set_config('request.jwt.claims', '{}', true);
select pg_temp.falla('select public.ver_pase(''x'')', '42501');
select pg_temp.falla('select * from public.pases', '42501'); select pg_temp.falla('select public.mi_sesion()', '42501');
-- 90 dias
reset role; update public.accesos set ocurrio_at = now() - interval '91 days'; update public.pases set hasta = now() - interval '91 days', desde = now() - interval '92 days'; select private.limpiar();
select pg_temp.igual((select count(*) from public.accesos where nombre is not null), 0::bigint, 'nombres borrados'); select pg_temp.igual((select count(*) from public.accesos), 2::bigint, 'cifras quedan'); select pg_temp.igual((select count(*) from public.pases where codigo is not null or nombre <> ''), 0::bigint, 'pases sin datos');
select 'AISLAMIENTO: TODO BIEN' as resultado;
rollback;
