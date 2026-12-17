-- Nómina · Etapa 1 (4/6): políticas RLS y GRANT explícitos.
-- Este proyecto no da acceso automático a tablas nuevas: sin GRANT, la API no las ve.
-- anon: NADA. authenticated: sólo SELECT/INSERT/UPDATE donde corresponde. Nadie tiene DELETE ni TRUNCATE
-- y ninguna tabla tiene política DELETE.
--
-- Configuración (sólo socio escribe; admin y nominista leen lo que pueden ver): perfiles, empresas,
--   asignaciones, registros patronales, vigencias, documentos, avisos, nóminas, parámetros y días inhábiles.
-- Operación (socio, admin y el nominista asignado): padrón, cálculos, calendario y atender solicitudes.
-- Cliente: lee lo de sus empresas; llena solicitudes y registra vacaciones con puede_solicitar; responde
--   cálculos con puede_aprobar (sólo por la función nom_responder_calculo).

-- ── Perfiles: cada quien el suyo; el personal de SISLA ve todos; sólo un socio da de alta o edita ─
CREATE POLICY "nom_perfiles select" ON public.nom_perfiles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.nom_es_sisla()));
CREATE POLICY "nom_perfiles insert" ON public.nom_perfiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_socio()));
CREATE POLICY "nom_perfiles update" ON public.nom_perfiles FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_socio())) WITH CHECK ((SELECT private.nom_es_socio()));

-- ── Empresas ──────────────────────────────────────────────────────────────
CREATE POLICY "nom_empresas select" ON public.nom_empresas FOR SELECT TO authenticated
  USING (private.nom_puede_ver_empresa(id));
CREATE POLICY "nom_empresas insert" ON public.nom_empresas FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_socio()));
CREATE POLICY "nom_empresas update" ON public.nom_empresas FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_socio())) WITH CHECK ((SELECT private.nom_es_socio()));

-- ── Asignaciones: socio/admin ven todas; el nominista las de sus empresas; cada quien las suyas ─
CREATE POLICY "nom_empresa_usuarios select" ON public.nom_empresa_usuarios FOR SELECT TO authenticated
  USING ((SELECT private.nom_es_global())
         OR (user_id = (SELECT auth.uid()) AND (SELECT private.nom_tiene_perfil()))
         OR private.nom_puede_operar(empresa_id));
CREATE POLICY "nom_empresa_usuarios insert" ON public.nom_empresa_usuarios FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_socio()));
CREATE POLICY "nom_empresa_usuarios update" ON public.nom_empresa_usuarios FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_socio())) WITH CHECK ((SELECT private.nom_es_socio()));

-- ── Configuración por empresa (lee quien ve la empresa; escribe un socio) ─
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nom_registros_patronales', 'nom_empresa_vigencias', 'nom_empresa_documentos', 'nom_nominas']
  LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (private.nom_puede_ver_empresa(empresa_id))',
                   t || ' select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT private.nom_es_socio()))',
                   t || ' insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT private.nom_es_socio())) '
                   'WITH CHECK ((SELECT private.nom_es_socio()))', t || ' update', t);
  END LOOP;
END $$;

-- ── Avisos: generales (empresa_id NULL) o de una empresa que se ve ────────
CREATE POLICY "nom_avisos select" ON public.nom_avisos FOR SELECT TO authenticated
  USING ((SELECT private.nom_es_socio())
         OR ((SELECT private.nom_tiene_perfil()) AND activo
             AND (empresa_id IS NULL OR private.nom_puede_ver_empresa(empresa_id))));
CREATE POLICY "nom_avisos insert" ON public.nom_avisos FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_socio()));
CREATE POLICY "nom_avisos update" ON public.nom_avisos FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_socio())) WITH CHECK ((SELECT private.nom_es_socio()));

-- ── Operación por empresa: padrón y calendario ────────────────────────────
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nom_empleados', 'nom_calendario']
  LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (private.nom_puede_ver_empresa(empresa_id))',
                   t || ' select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (private.nom_puede_operar(empresa_id))',
                   t || ' insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (private.nom_puede_operar(empresa_id)) '
                   'WITH CHECK (private.nom_puede_operar(empresa_id))', t || ' update', t);
  END LOOP;
END $$;

-- ── Vacaciones: se leen; sólo cambian por movimiento ──────────────────────
CREATE POLICY "nom_vacaciones select" ON public.nom_vacaciones FOR SELECT TO authenticated
  USING (private.nom_puede_ver_empresa(empresa_id));
CREATE POLICY "nom_vacaciones_movimientos select" ON public.nom_vacaciones_movimientos FOR SELECT TO authenticated
  USING (private.nom_puede_ver_empresa(empresa_id));
-- El cliente (puede_solicitar) registra días tomados y corrige; lo que le corresponde lo fija SISLA.
CREATE POLICY "nom_vacaciones_movimientos insert" ON public.nom_vacaciones_movimientos FOR INSERT TO authenticated
  WITH CHECK (creado_por = (SELECT auth.uid())
              AND (private.nom_puede_operar(empresa_id)
                   OR (tipo IN ('tomados', 'correccion') AND private.nom_puede_solicitar(empresa_id))));

-- ── Solicitudes ───────────────────────────────────────────────────────────
-- Quien solicita crea y edita; el trigger nom_solicitudes_reglas decide qué puede cambiar cada quien
-- (el cliente: sus datos mientras es borrador, preaviso o le falta información; enviar; cancelar; confirmar
-- el pago. SISLA: tomar, regresar con nota, documentos e IMSS).
CREATE POLICY "nom_solicitudes select" ON public.nom_solicitudes FOR SELECT TO authenticated
  USING (private.nom_puede_ver_empresa(empresa_id));
CREATE POLICY "nom_solicitudes insert" ON public.nom_solicitudes FOR INSERT TO authenticated
  WITH CHECK (private.nom_puede_solicitar(empresa_id)
              AND creada_por = (SELECT auth.uid())
              AND estado IN ('borrador', 'preavisada', 'recibida'));
CREATE POLICY "nom_solicitudes update" ON public.nom_solicitudes FOR UPDATE TO authenticated
  USING (private.nom_puede_solicitar(empresa_id)) WITH CHECK (private.nom_puede_solicitar(empresa_id));

-- ── Cálculos: SISLA los sube; el cliente ve sólo lo que ya se le mandó a aprobación (la versión vigente y,
-- como historial, las reemplazadas; nunca un borrador) y responde por función ─
CREATE POLICY "nom_calculos select" ON public.nom_calculos FOR SELECT TO authenticated
  USING (private.nom_puede_operar(empresa_id)
         OR (enviado_at IS NOT NULL AND estado <> 'borrador' AND private.nom_puede_ver_empresa(empresa_id)));
CREATE POLICY "nom_calculos insert" ON public.nom_calculos FOR INSERT TO authenticated
  WITH CHECK (private.nom_puede_operar(empresa_id));
CREATE POLICY "nom_calculos update" ON public.nom_calculos FOR UPDATE TO authenticated
  USING (private.nom_puede_operar(empresa_id)) WITH CHECK (private.nom_puede_operar(empresa_id));

-- ── Parámetros y días inhábiles: todos los usuarios activos leen; sólo un socio escribe ─
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nom_parametros', 'nom_dias_inhabiles']
  LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT private.nom_tiene_perfil()))',
                   t || ' select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT private.nom_es_socio()))',
                   t || ' insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT private.nom_es_socio())) '
                   'WITH CHECK ((SELECT private.nom_es_socio()))', t || ' update', t);
  END LOOP;
END $$;

-- ── Bitácora y accesos: lee quien opera la empresa ────────────────────────
CREATE POLICY "nom_bitacora select" ON public.nom_bitacora FOR SELECT TO authenticated
  USING (CASE WHEN empresa_id IS NULL THEN (SELECT private.nom_es_global()) ELSE private.nom_puede_operar(empresa_id) END);
CREATE POLICY "nom_accesos select" ON public.nom_accesos FOR SELECT TO authenticated
  USING (private.nom_puede_operar(empresa_id));
CREATE POLICY "nom_accesos insert" ON public.nom_accesos FOR INSERT TO authenticated
  WITH CHECK (private.nom_puede_ver_empresa(empresa_id) AND usuario_id = (SELECT auth.uid()));

-- ── GRANT explícitos ──────────────────────────────────────────────────────
-- (La migración 2/6 ya hizo REVOKE ALL a PUBLIC, anon, authenticated y service_role.)
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.nom_perfiles, public.nom_empresas, public.nom_empresa_usuarios, public.nom_registros_patronales,
  public.nom_empresa_vigencias, public.nom_empresa_documentos, public.nom_avisos, public.nom_nominas,
  public.nom_empleados, public.nom_solicitudes, public.nom_calculos, public.nom_calendario,
  public.nom_parametros, public.nom_dias_inhabiles
TO authenticated, service_role;
GRANT SELECT ON TABLE public.nom_vacaciones, public.nom_bitacora TO authenticated;
GRANT SELECT, INSERT ON TABLE public.nom_vacaciones_movimientos, public.nom_accesos TO authenticated;
-- service_role (Edge Functions y la futura carga de Nominpaq): nunca borra y NUNCA escribe vacaciones
-- directamente (sección 3.4): sólo puede registrar movimientos.
GRANT SELECT ON TABLE public.nom_vacaciones TO service_role;
GRANT SELECT, INSERT ON TABLE public.nom_vacaciones_movimientos, public.nom_bitacora, public.nom_accesos TO service_role;
