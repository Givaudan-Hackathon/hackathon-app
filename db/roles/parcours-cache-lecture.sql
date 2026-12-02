-- Le rôle applicatif doit exister et être distinct du propriétaire des tables.
-- psql -v ON_ERROR_STOP=1 -v reader_role=app_reader -f db/roles/parcours-cache-lecture.sql
BEGIN;
GRANT USAGE ON SCHEMA public TO :"reader_role";
REVOKE ALL PRIVILEGES ON TABLE public.parcours_cache_versions,
  public.parcours_cache_entries FROM :"reader_role";
GRANT SELECT ON TABLE public.parcours_cache_versions,
  public.parcours_cache_entries TO :"reader_role";
COMMIT;
