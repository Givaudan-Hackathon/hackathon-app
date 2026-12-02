-- Cache immuable des réponses précalculées du parcours. Appliquer explicitement
-- avec le rôle de migration, avant l'import. N'est pas exécuté par NestJS.
BEGIN;

CREATE TABLE IF NOT EXISTS public.parcours_cache_versions (
  version text PRIMARY KEY CHECK (version ~ '^[a-zA-Z0-9][-a-zA-Z0-9._]{0,119}$'),
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  generated_at timestamptz NOT NULL,
  manifest jsonb NOT NULL CHECK (jsonb_typeof(manifest) = 'object'),
  imported_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.parcours_cache_entries (
  version text NOT NULL REFERENCES public.parcours_cache_versions(version),
  cache_key text NOT NULL,
  demande jsonb NOT NULL CHECK (jsonb_typeof(demande) = 'object'),
  reponse jsonb NOT NULL CHECK (jsonb_typeof(reponse) = 'object'),
  niveau text NOT NULL CHECK (niveau IN ('N0', 'N1', 'N2', 'N3', 'N4')),
  copie_de text,
  PRIMARY KEY (version, cache_key),
  FOREIGN KEY (version, copie_de)
    REFERENCES public.parcours_cache_entries(version, cache_key),
  CHECK (copie_de IS NULL OR copie_de <> cache_key)
);

REVOKE ALL PRIVILEGES ON TABLE public.parcours_cache_versions,
  public.parcours_cache_entries FROM PUBLIC;

COMMIT;
