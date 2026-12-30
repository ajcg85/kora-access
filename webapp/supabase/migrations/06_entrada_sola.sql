-- Recibe lo que la caseta fue guardando. Se puede repetir sin duplicar y un dato malo no detiene a los demas.
-- La entrada se guarda sola al salir verde: el guardia puede corregirla (no lo dejo pasar, o placas).
create or replace function public.caseta_sube(p_turnos jsonb, p_accesos jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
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
        on conflict (id) do update set resultado = excluded.resultado, motivo = excluded.motivo, placas = excluded.placas
          where accesos.fracc_id = f and accesos.resultado = 'entrada' and excluded.resultado in ('entrada', 'rechazado') and accesos.recibido_at > now() - interval '1 day';
    exception when others then raise warning 'acceso: %', sqlerrm; end;
  end loop;
end $$;
