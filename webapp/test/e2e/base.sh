#!/bin/bash
# Postgres temporal con las migraciones. Nunca toca la base real.
set -e
cd "$(dirname "$0")/../.."
P=/var/tmp/kora-pg; B=/usr/lib/postgresql/16/bin
[ -d $P ] && su postgres -s /bin/bash -c "$B/pg_ctl -D $P/d stop -m immediate" >/dev/null 2>&1 || true
rm -rf $P; mkdir -p $P; chown postgres $P
su postgres -s /bin/bash -c "$B/initdb -D $P/d -A trust >/dev/null && $B/pg_ctl -D $P/d -o '-k $P -p 5545 -c listen_addresses=' -l $P/log -w start >/dev/null"
Q="psql -h $P -p 5545 -U postgres -v ON_ERROR_STOP=1 -q"
$Q -f supabase/tests/stub.sql; $Q -f supabase/migrations/01_base.sql; $Q -f supabase/migrations/02_funciones.sql; $Q -f supabase/migrations/04_pase_imagen.sql; $Q -f supabase/migrations/05_buscador_y_casetas.sql; $Q -f supabase/migrations/06_entrada_sola.sql; $Q -f supabase/migrations/07_enlace_caseta.sql; $Q -f supabase/migrations/08_panel_kora.sql; $Q -f supabase/migrations/09_kora_central.sql; $Q -f supabase/migrations/10_sesion_viva.sql
$Q -At -f supabase/tests/aislamiento.sql | tail -1
$Q -At -f supabase/tests/central.sql | tail -1
