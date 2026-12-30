-- El pase se manda como imagen: ya no hay pagina publica, asi que nadie sin cuenta consulta la base.
revoke execute on function public.ver_pase(text) from public, anon, authenticated;
