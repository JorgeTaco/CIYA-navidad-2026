begin;

-- El importador de la primera versión ya no se usa ni se expone en la interfaz.
revoke all on function public.ciya_import_v1(jsonb,text[],uuid) from public, anon, authenticated;
drop function if exists public.ciya_import_v1(jsonb,text[],uuid);

commit;
