-- Kora Central: quien puede que. Corre dentro de una transaccion y no deja datos.
begin;
create function pg_temp.soy(x text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = x || '@usuarios.kora.invalid'), 'session_id', (select s.id from auth.sessions s join auth.users a on a.id = s.user_id where a.email = x || '@usuarios.kora.invalid'))::text, true) $$;
create function pg_temp.falla(q text, cod text) returns void language plpgsql as $$ begin execute q; raise exception 'DEBIO FALLAR: %', q; exception when others then if sqlstate <> cod then raise exception 'esperaba % y fue % (%): %', cod, sqlstate, sqlerrm, q; end if; end $$;
create function pg_temp.igual(a anyelement, b anyelement, m text) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'FALLA %: % <> %', m, a, b; end if; end $$;
alter function pg_temp.soy(text) security definer;
insert into auth.users (email) select k || '@usuarios.kora.invalid' from unnest(array['duena','opera','admina','adminb','5500000001','5500000003','caseta-b','nadie']) k;
insert into auth.sessions (user_id) select id from auth.users;
create function pg_temp.u(x text) returns uuid language sql security definer as $$ select id from auth.users where email = x || '@usuarios.kora.invalid' $$;
create temp table t as select 'A' k, fracc id from private.nuevo_fraccionamiento('Los Pinos', 'admina') union all select 'B', fracc from private.nuevo_fraccionamiento('Las Palmas', 'adminb'); grant select on t to authenticated;
create function pg_temp.f(x text) returns uuid language sql as $$ select id from t where k = x $$;
insert into public.casas (fracc_id, nombre) select id, 'Casa 1' from t;
insert into public.usuarios (user_id, fracc_id, casa_id, rol) select pg_temp.u('admina'), pg_temp.f('A'), null::uuid, 'admin' union all select pg_temp.u('adminb'), pg_temp.f('B'), null, 'admin' union all select pg_temp.u('caseta-b'), pg_temp.f('B'), null, 'seguridad'
  union all select pg_temp.u('5500000001'), fracc_id, id, 'residente' from public.casas where fracc_id = pg_temp.f('A') union all select pg_temp.u('5500000003'), fracc_id, id, 'residente' from public.casas where fracc_id = pg_temp.f('B');
insert into private.equipo (usuario, nombre, permiso, user_id) values ('duena', 'Dueña', 'dueno', pg_temp.u('duena')), ('opera', 'Opera', 'operacion', pg_temp.u('opera'));
insert into private.contratos (fracc_id, usuario, precio) values (pg_temp.f('A'), 'admina', 777), (pg_temp.f('B'), 'adminb', 888); delete from private.invitaciones;
set local role authenticated;

-- Solo un dueno pausa, da de baja, elimina o maneja al equipo
do $$ declare f text; q text; a uuid := pg_temp.f('A'); begin foreach f in array array['admina','5500000003','nadie','caseta-b','opera'] loop perform pg_temp.soy(f);
  foreach q in array array[format('select public.kora_enciende(%L, false)', a), format('select public.kora_baja(%L, true)', a), format('select public.kora_elimina(%L, ''Los Pinos'')', a), 'select public.kora_equipo()', 'select public.kora_agrega(''nuevo'', ''Nuevo'', ''dueno'')', 'select public.kora_enlace(''duena'')', 'select public.kora_permiso(''opera'', ''dueno'')', 'select public.kora_quita(''duena'')'] loop perform pg_temp.falla(q, 'KA004'); end loop;
  if f <> 'opera' then perform pg_temp.falla(format('select public.kora_cambia_admin(%L, ''otro-admin'', '''', null)', a), 'KA004'); end if; end loop; end $$;
select pg_temp.falla('select * from private.equipo', '42501'); select pg_temp.falla('select private.borra_cuentas(null)', '42501');
-- Operacion no ve ni cambia lo que se cobra
select pg_temp.soy('opera');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.kora_lista()) x where x ? 'precio' or x ? 'anual'), 0::bigint, 'operacion no ve precios');
select public.kora_guarda(pg_temp.f('A'), '{"nombre":"Los Pinos","casas":10,"precio":"1","anual":true,"paga":true,"prueba_hasta":"2030-01-01"}');
reset role; select pg_temp.igual((select (precio, anual, paga, casas)::text from private.contratos where usuario = 'admina'), '(777,f,f,10)', 'operacion solo cambia las casas'); set local role authenticated;
-- Siempre queda un dueno que ya entro
select pg_temp.soy('duena'); select pg_temp.igual((select count(*) from jsonb_array_elements(public.kora_lista()) x where x ? 'precio'), 2::bigint, 'duena ve precios');
select pg_temp.falla('select public.kora_quita(''duena'')', 'KA008'); select pg_temp.falla('select public.kora_permiso(''duena'', ''operacion'')', 'KA008');
select public.kora_agrega('tercera', 'Tercera', 'dueno'); select pg_temp.falla('select public.kora_quita(''duena'')', 'KA008');
select pg_temp.falla('select public.kora_agrega(''admina'', ''Otra'', ''dueno'')', 'KA007'); select pg_temp.falla('select public.kora_agrega(''cuarta'', ''Cuarta'', ''jefe'')', 'KA003');
-- De baja: nadie entra ni ve nada, y al recuperarlo todo sigue
select pg_temp.falla(format('select public.kora_elimina(%L, ''Las Palmas'')', pg_temp.f('B')), 'KA003'); select public.kora_baja(pg_temp.f('B'), true);
select pg_temp.soy('adminb'); select pg_temp.igual(public.mi_sesion(), '[]'::jsonb, 'de baja no entra'); select pg_temp.igual((select count(*) from public.casas), 0::bigint, 'de baja no ve casas'); select pg_temp.falla(format('select public.resumen(%L, 7)', pg_temp.f('B')), 'KA004');
select pg_temp.soy('caseta-b'); select pg_temp.falla('select public.caseta_datos()', 'KA004');
select pg_temp.soy('5500000003'); select pg_temp.igual(public.mi_sesion(), '[]'::jsonb, 'residente de baja no entra');
select pg_temp.soy('admina'); select pg_temp.igual((select count(*) from public.casas), 1::bigint, 'el otro fraccionamiento sigue');
select pg_temp.soy('duena'); select public.kora_baja(pg_temp.f('B'), false);
select pg_temp.soy('caseta-b'); select pg_temp.igual(public.caseta_datos() -> 'fracc' ->> 'nombre', 'Las Palmas', 'recuperado: caseta'); select pg_temp.soy('adminb'); select pg_temp.igual((select count(*) from public.casas), 1::bigint, 'recuperado: casas');
-- Cambio de administrador
select pg_temp.soy('opera'); select pg_temp.falla(format('select public.kora_cambia_admin(%L, ''admina'', '''', null)', pg_temp.f('B')), 'KA007'); select pg_temp.igual(length(public.kora_cambia_admin(pg_temp.f('B'), 'nueva-admin', 'Eva', '5511112222')), 28, 'enlace');
reset role; select pg_temp.igual(pg_temp.u('adminb'), null::uuid, 'cuenta anterior borrada'); set local role authenticated;
select pg_temp.soy('5500000003'); select pg_temp.igual((select count(*) from public.casas), 1::bigint, 'residente sigue igual');
-- Eliminar: pide el nombre y no deja cuentas
select pg_temp.soy('duena'); select public.kora_baja(pg_temp.f('B'), true); select pg_temp.falla(format('select public.kora_elimina(%L, ''Los Pinos'')', pg_temp.f('B')), 'KA003'); select public.kora_elimina(pg_temp.f('B'), ' las  palmas ');
reset role; select pg_temp.igual((select count(*) from public.casas), 1::bigint, 'eliminado sin casas'); select pg_temp.igual(pg_temp.u('5500000003'), null::uuid, 'eliminado sin cuentas'); select pg_temp.igual((select nombre || por from private.eliminados), 'Las Palmasduena', 'queda quien elimino'); select pg_temp.igual((select count(*) from auth.users where email like 'admina@%' or email like '5500000001@%'), 2::bigint, 'las demas cuentas siguen');
select 'CENTRAL: TODO BIEN';
rollback;
