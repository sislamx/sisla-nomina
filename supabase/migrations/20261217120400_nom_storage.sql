-- Nómina · Etapa 1 (5/6): bucket privado "nomina" y sus políticas. Misma regla por empresa que las tablas.
-- Rutas:
--   {empresa_id}/solicitudes/…  constancias (CSF) del alta y documento del cálculo de una baja
--                               (sube quien puede solicitar; el documento del cálculo lo sube SISLA)
--   {empresa_id}/imss/…         acuses del IMSS y cartas firmadas (SISLA)
--   {empresa_id}/calculos/…     archivos de cálculos de nómina (SISLA)
--   {empresa_id}/documentos/…   tarjeta patronal, constancias y acuses de la empresa (socio)
-- Descargas siempre por signed URL. Sin UPDATE ni DELETE (nada se borra).
-- El CASE evita convertir a uuid una carpeta que no lo sea (negaría con error en vez de negar).
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('nomina', 'nomina', false, 26214400) -- 25 MB
ON CONFLICT (id) DO NOTHING;

CREATE FUNCTION private.nom_carpeta_empresa(_name text)
RETURNS uuid LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE WHEN split_part(_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              THEN split_part(_name, '/', 1)::uuid END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_carpeta_empresa(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_carpeta_empresa(text) TO authenticated, service_role;

CREATE POLICY "nomina select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'nomina'
         AND coalesce(private.nom_puede_ver_empresa(private.nom_carpeta_empresa(name)), false)
         -- Archivos de cálculos de nómina: el cliente sólo ve los de cálculos que ya no son borrador.
         AND (split_part(name, '/', 2) <> 'calculos'
              OR private.nom_puede_operar(private.nom_carpeta_empresa(name))
              OR EXISTS (SELECT 1 FROM public.nom_calculos c
                          WHERE c.archivo_path = storage.objects.name AND c.estado <> 'borrador')));

CREATE POLICY "nomina insert solicitudes" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nomina' AND split_part(name, '/', 2) = 'solicitudes'
              AND coalesce(private.nom_puede_solicitar(private.nom_carpeta_empresa(name)), false));

CREATE POLICY "nomina insert sisla" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nomina' AND split_part(name, '/', 2) IN ('imss', 'calculos')
              AND coalesce(private.nom_puede_operar(private.nom_carpeta_empresa(name)), false));

CREATE POLICY "nomina insert documentos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nomina' AND split_part(name, '/', 2) = 'documentos'
              AND private.nom_carpeta_empresa(name) IS NOT NULL AND (SELECT private.nom_es_socio()));
