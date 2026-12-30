-- Buscador del historial sin acentos ni guiones. Se recalcula solo, tambien al borrar datos a los 90 dias.
alter table public.accesos add column busca text generated always as (translate(lower(coalesce(nombre, '') || ' ' || coalesce(empresa, '') || ' ' || coalesce(placas, '') || ' ' || coalesce(guardia, '')), 'áéíóúüñÁÉÍÓÚÜÑ-', 'aeiouunaeiouun ')) stored;
create unique index casetas_nombre on public.casetas (fracc_id, lower(btrim(nombre)));
