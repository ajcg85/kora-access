create extension if not exists pg_cron;
select cron.schedule('kora-limpieza', '0 9 * * *', 'select private.limpiar()');
