-- Nómina · Etapa 1 (3/6): funciones de acceso, reglas del servidor y bitácora.
-- Las SECURITY DEFINER viven en private (no expuesto por la API); en public quedan envolturas
-- SECURITY INVOKER con el mismo nombre para llamarlas por RPC. Nada se ejecuta como anon.
--
-- Roles: socio ve todo y configura. admin ve todo y opera (configuración en lectura). nominista opera sólo
-- sus empresas asignadas. cliente sólo sus empresas asignadas; solicita con puede_solicitar y aprueba
-- cálculos con puede_aprobar.

-- ══ Acceso ═══════════════════════════════════════════════════════════════
CREATE FUNCTION private.nom_rol_actual()
RETURNS public.nom_rol
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.rol FROM public.nom_perfiles p WHERE p.user_id = (SELECT auth.uid()) AND p.activo;
$$;

CREATE FUNCTION private.nom_tiene_perfil()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT private.nom_rol_actual() IS NOT NULL; $$;

CREATE FUNCTION private.nom_es_socio()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce(private.nom_rol_actual() = 'socio', false); $$;

-- Ve todas las empresas: socio o admin.
CREATE FUNCTION private.nom_es_global()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce(private.nom_rol_actual() IN ('socio', 'admin'), false); $$;

-- Personal de SISLA: socio, admin o nominista.
CREATE FUNCTION private.nom_es_sisla()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce(private.nom_rol_actual() IN ('socio', 'admin', 'nominista'), false); $$;

-- Asignación activa del usuario a una empresa activa.
CREATE FUNCTION private.nom_liga(_empresa uuid)
RETURNS public.nom_empresa_usuarios
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT eu.*
    FROM public.nom_empresa_usuarios eu
    JOIN public.nom_empresas e ON e.id = eu.empresa_id AND e.activa
   WHERE eu.user_id = (SELECT auth.uid()) AND eu.empresa_id = _empresa AND eu.activo
     AND private.nom_tiene_perfil();
$$;

CREATE FUNCTION private.nom_puede_ver_empresa(_empresa uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT private.nom_es_global() OR (private.nom_liga(_empresa)).id IS NOT NULL; $$;

-- Opera la empresa (Bandeja, padrón, cálculos, calendario): socio, admin, o nominista asignado.
CREATE FUNCTION private.nom_puede_operar(_empresa uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT private.nom_es_global()
      OR (private.nom_rol_actual() = 'nominista' AND (private.nom_liga(_empresa)).id IS NOT NULL);
$$;

-- Crear y llenar solicitudes: quien opera la empresa, o un cliente con puede_solicitar en ella.
CREATE FUNCTION private.nom_puede_solicitar(_empresa uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT private.nom_puede_operar(_empresa)
      OR (private.nom_rol_actual() = 'cliente' AND coalesce((private.nom_liga(_empresa)).puede_solicitar, false));
$$;

-- Aprobar cálculos: SÓLO un usuario con puede_aprobar en esa empresa (ni el rol socio lo salta:
-- la aprobación es del cliente; si alguien de SISLA debe aprobar, se le da puede_aprobar en la empresa).
CREATE FUNCTION private.nom_puede_aprobar(_empresa uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce((private.nom_liga(_empresa)).puede_aprobar, false); $$;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['private.nom_rol_actual()', 'private.nom_tiene_perfil()', 'private.nom_es_socio()',
    'private.nom_es_global()', 'private.nom_es_sisla()', 'private.nom_liga(uuid)', 'private.nom_puede_ver_empresa(uuid)',
    'private.nom_puede_operar(uuid)', 'private.nom_puede_solicitar(uuid)', 'private.nom_puede_aprobar(uuid)']
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
END $$;

-- Envolturas públicas (RPC desde el front y las Edge Functions), SECURITY INVOKER.
CREATE FUNCTION public.nom_es_socio() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_es_socio(); $$;
CREATE FUNCTION public.nom_es_sisla() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_es_sisla(); $$;
CREATE FUNCTION public.nom_puede_ver_empresa(_empresa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_puede_ver_empresa(_empresa); $$;
CREATE FUNCTION public.nom_puede_operar(_empresa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_puede_operar(_empresa); $$;
CREATE FUNCTION public.nom_puede_solicitar(_empresa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_puede_solicitar(_empresa); $$;
CREATE FUNCTION public.nom_puede_aprobar(_empresa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_puede_aprobar(_empresa); $$;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.nom_es_socio()', 'public.nom_es_sisla()', 'public.nom_puede_ver_empresa(uuid)',
    'public.nom_puede_operar(uuid)', 'public.nom_puede_solicitar(uuid)', 'public.nom_puede_aprobar(uuid)']
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
END $$;

-- ══ Parámetros, plazos y jornada ═════════════════════════════════════════

-- Valor vigente de un parámetro en una fecha (el de vigente_desde más reciente que no la pase).
CREATE FUNCTION private.nom_parametro(_clave text, _fecha date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p.valor FROM public.nom_parametros p
   WHERE p.clave = _clave AND p.vigente_desde <= _fecha
   ORDER BY p.vigente_desde DESC LIMIT 1;
$$;

-- Suma días hábiles: sin sábados, domingos ni días de nom_dias_inhabiles.
CREATE FUNCTION private.nom_sumar_dias_habiles(_desde date, _dias integer)
RETURNS date LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  d date := _desde;
  n integer := 0;
BEGIN
  WHILE n < _dias LOOP
    d := d + 1;
    IF extract(isodow FROM d) < 6
       AND NOT EXISTS (SELECT 1 FROM public.nom_dias_inhabiles i WHERE i.fecha = d AND i.activo) THEN
      n := n + 1;
    END IF;
  END LOOP;
  RETURN d;
END;
$$;

-- Días por periodo para pasar el sueldo a diario (supuesto: quincena 15 y mes 30 días).
CREATE FUNCTION private.nom_dias_periodo(_p text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE _p WHEN 'semanal' THEN 7 WHEN 'catorcenal' THEN 14 WHEN 'quincenal' THEN 15
                 WHEN 'veintiochenal' THEN 28 WHEN 'mensual' THEN 30 END;
$$;

-- Horas por semana de un horario {"dias": [{"dia": "lun", "entrada": "09:00", "salida": "18:00"}, …],
-- "comida_minutos": 60}. La comida se descuenta sólo si sale a comer fuera del lugar de trabajo; si no
-- sale, cuenta como jornada (art. 64 LFT).
CREATE FUNCTION private.nom_horas_semanales(_horario jsonb, _sale_a_comer boolean)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
  d jsonb;
  minutos numeric := 0;
  m numeric;
  comida numeric := greatest(coalesce((_horario->>'comida_minutos')::numeric, 0), 0);
BEGIN
  IF jsonb_typeof(_horario->'dias') <> 'array' THEN
    RETURN NULL;
  END IF;
  FOR d IN SELECT * FROM jsonb_array_elements(_horario->'dias') LOOP
    m := extract(epoch FROM ((d->>'salida')::time - (d->>'entrada')::time)) / 60;
    IF m < 0 THEN m := m + 24 * 60; END IF; -- turno que cruza la medianoche
    IF _sale_a_comer THEN m := greatest(m - comida, 0); END IF;
    minutos := minutos + m;
  END LOOP;
  RETURN round(minutos / 60, 2);
END;
$$;

-- ══ Solicitudes: qué falta para avanzar (sección 11: nada se envía incompleto) ═
-- Devuelve las claves de `datos` que faltan o no son válidas (las mismas que marca la app en cada campo,
-- src/lib/faltantes.ts). Vacío = completa.
CREATE FUNCTION private.nom_tiene(_d jsonb, _k text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT coalesce(_d ? _k AND jsonb_typeof(_d->_k) <> 'null' AND btrim(_d->>_k) <> '', false); $$;

CREATE FUNCTION private.nom_es_fecha(_d jsonb, _k text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT coalesce(_d->>_k ~ '^\d{4}-\d{2}-\d{2}$', false); $$;

CREATE FUNCTION private.nom_es_bool(_d jsonb, _k text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT coalesce(jsonb_typeof(_d->_k) = 'boolean', false); $$;

CREATE FUNCTION private.nom_es_monto(_d jsonb, _k text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT coalesce(jsonb_typeof(_d->_k) = 'number' AND (_d->>_k)::numeric > 0, false); $$;

CREATE FUNCTION private.nom_faltantes(_tipo public.nom_tipo_solicitud, _preaviso boolean, _datos jsonb,
                                      _empleado uuid, _empresa uuid)
RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  f text[] := '{}';
  c text;
  minimo numeric;
  maximo numeric;
  horas numeric;
  zona text;
BEGIN
  IF _tipo = 'baja' THEN
    -- Bloque 1: quién (de la lista o «no está en la lista»).
    IF _empleado IS NULL AND _datos->>'no_en_lista' IS DISTINCT FROM 'true' THEN f := array_append(f, 'empleado'); END IF;
    IF NOT private.nom_tiene(_datos, 'nombre_completo') THEN f := array_append(f, 'nombre_completo'); END IF;
    IF NOT private.nom_es_fecha(_datos, 'ultimo_dia') THEN f := array_append(f, 'ultimo_dia'); END IF;
    IF _preaviso THEN
      RETURN f;
    END IF;
    IF NOT private.nom_es_fecha(_datos, 'fecha_inicio') THEN f := array_append(f, 'fecha_inicio'); END IF;
    IF NOT private.nom_es_monto(_datos, 'sueldo') THEN f := array_append(f, 'sueldo'); END IF;
    IF private.nom_dias_periodo(_datos->>'periodicidad') IS NULL THEN f := array_append(f, 'periodicidad'); END IF;
    IF _empleado IS NULL AND coalesce(_datos->>'sueldo_es', '') NOT IN ('neto', 'bruto') THEN f := array_append(f, 'sueldo_es'); END IF;
    -- Bloque 2: lo que recibe hoy.
    IF NOT private.nom_es_bool(_datos, 'sueldo_confirmado') THEN
      f := array_append(f, 'sueldo_confirmado');
    ELSIF _datos->>'sueldo_confirmado' = 'false' THEN
      IF NOT private.nom_es_monto(_datos, 'sueldo_real_monto') THEN f := array_append(f, 'sueldo_real_monto'); END IF;
      IF NOT private.nom_es_fecha(_datos, 'sueldo_real_desde') THEN f := array_append(f, 'sueldo_real_desde'); END IF;
    END IF;
    -- Bloque 3: la baja.
    IF private.nom_es_fecha(_datos, 'ultimo_dia') AND private.nom_es_fecha(_datos, 'fecha_inicio')
       AND (_datos->>'ultimo_dia')::date < (_datos->>'fecha_inicio')::date THEN
      f := array_append(f, 'ultimo_dia');
    END IF;
    IF coalesce(_datos->>'motivo', '') NOT IN ('renuncia', 'despido_injustificado', 'terminacion_contrato', 'abandono',
                                              'rescision_justificada') THEN
      f := array_append(f, 'motivo');
    ELSIF _datos->>'motivo' <> 'renuncia' AND NOT private.nom_tiene(_datos, 'observaciones') THEN
      f := array_append(f, 'observaciones');
    END IF;
    -- Bloque 4: lo que se le debe; cada concepto con sí o no explícito.
    FOREACH c IN ARRAY ARRAY['dias_pendientes', 'propinas', 'extras', 'reembolsos', 'adeudos'] LOOP
      IF NOT private.nom_es_bool(_datos->c, 'aplica') THEN
        f := array_append(f, c);
      ELSIF (_datos->c->>'aplica')::boolean THEN
        IF c = 'extras' THEN
          IF NOT private.nom_tiene(_datos->c, 'detalle') THEN f := array_append(f, c); END IF;
        ELSIF c = 'dias_pendientes' THEN
          IF NOT private.nom_es_monto(_datos->c, 'dias') THEN f := array_append(f, c); END IF;
        ELSIF NOT private.nom_es_monto(_datos->c, 'monto') THEN
          f := array_append(f, c);
        END IF;
      END IF;
    END LOOP;
    IF NOT private.nom_es_bool(_datos, 'vacaciones_confirmadas') THEN
      f := array_append(f, 'vacaciones_confirmadas');
    ELSIF _datos->>'vacaciones_confirmadas' = 'false'
          AND coalesce(jsonb_typeof(_datos->'vacaciones_tomadas'), '') <> 'number' THEN
      f := array_append(f, 'vacaciones_tomadas');
    END IF;
    -- Bloque 5: cierre.
    IF NOT private.nom_es_fecha(_datos, 'para_cuando') THEN f := array_append(f, 'para_cuando'); END IF;

  ELSIF _tipo = 'alta' THEN
    IF NOT private.nom_tiene(_datos, 'nombre_completo') THEN f := array_append(f, 'nombre_completo'); END IF;
    IF NOT coalesce(_datos->>'nss' ~ '^[0-9]{11}$' OR _datos->>'nss_en_tramite' = 'true', false) THEN
      f := array_append(f, 'nss');
    END IF;
    IF NOT coalesce(_datos->>'csf_path' LIKE _empresa::text || '/solicitudes/%', false) THEN f := array_append(f, 'csf_path'); END IF;
    IF NOT private.nom_tiene(_datos, 'domicilio') THEN f := array_append(f, 'domicilio'); END IF;
    IF NOT private.nom_es_fecha(_datos, 'primer_dia') THEN f := array_append(f, 'primer_dia'); END IF;
    IF NOT private.nom_tiene(_datos, 'puesto') THEN f := array_append(f, 'puesto'); END IF;
    IF NOT private.nom_es_bool(_datos, 'sale_a_comer') THEN f := array_append(f, 'sale_a_comer'); END IF;
    IF NOT private.nom_es_monto(_datos, 'sueldo') THEN f := array_append(f, 'sueldo'); END IF;
    IF private.nom_dias_periodo(_datos->>'periodicidad') IS NULL THEN f := array_append(f, 'periodicidad'); END IF;
    IF coalesce(_datos->>'monto_es', '') NOT IN ('neto', 'bruto') THEN f := array_append(f, 'monto_es'); END IF;
    IF NOT private.nom_es_bool(_datos, 'prestaciones_superiores') THEN
      f := array_append(f, 'prestaciones_superiores');
    ELSIF _datos->>'prestaciones_superiores' = 'true' AND NOT private.nom_tiene(_datos, 'prestaciones_detalle') THEN
      f := array_append(f, 'prestaciones_detalle');
    END IF;
    FOREACH c IN ARRAY ARRAY['infonavit', 'fonacot', 'pension'] LOOP
      IF NOT private.nom_es_bool(_datos, c) THEN f := array_append(f, c); END IF;
    END LOOP;
    -- Jornada (sección 9): bloquea si rebasa el máximo semanal del año.
    BEGIN
      horas := private.nom_horas_semanales(_datos->'horario', (_datos->>'sale_a_comer')::boolean);
    EXCEPTION WHEN others THEN
      horas := NULL;
    END;
    IF horas IS NULL OR horas <= 0 THEN
      f := array_append(f, 'horario');
    ELSIF private.nom_es_fecha(_datos, 'primer_dia') THEN
      maximo := (private.nom_parametro('jornada_maxima_semanal', (_datos->>'primer_dia')::date))::numeric;
      IF maximo IS NOT NULL AND horas > maximo THEN f := array_append(f, 'horario'); END IF;
    END IF;
    -- Salario mínimo vigente (art. 28 LSS): el diario no puede quedar abajo.
    IF private.nom_es_monto(_datos, 'sueldo') AND private.nom_es_fecha(_datos, 'primer_dia')
       AND private.nom_dias_periodo(_datos->>'periodicidad') IS NOT NULL THEN
      SELECT e.zona_salario_minimo INTO zona FROM public.nom_empresas e WHERE e.id = _empresa;
      minimo := (private.nom_parametro('salario_minimo', (_datos->>'primer_dia')::date)->>coalesce(zona, 'general'))::numeric;
      IF minimo IS NOT NULL
         AND (_datos->>'sueldo')::numeric / private.nom_dias_periodo(_datos->>'periodicidad') < minimo THEN
        f := array_append(f, 'sueldo');
      END IF;
    END IF;

  ELSIF _tipo = 'cambio_salario' THEN
    -- TODO(Nóminas): confirmar los campos del cambio de salario.
    IF _empleado IS NULL THEN f := array_append(f, 'empleado'); END IF;
    IF NOT private.nom_es_monto(_datos, 'nuevo_sueldo') THEN f := array_append(f, 'nuevo_sueldo'); END IF;
    IF NOT private.nom_es_fecha(_datos, 'desde') THEN f := array_append(f, 'desde'); END IF;

  ELSIF _tipo = 'otra' THEN
    IF NOT private.nom_tiene(_datos, 'descripcion') THEN f := array_append(f, 'descripcion'); END IF;
  END IF;
  RETURN f;
END;
$$;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['private.nom_parametro(text, date)', 'private.nom_sumar_dias_habiles(date, integer)',
    'private.nom_dias_periodo(text)', 'private.nom_horas_semanales(jsonb, boolean)', 'private.nom_tiene(jsonb, text)',
    'private.nom_es_fecha(jsonb, text)', 'private.nom_es_bool(jsonb, text)', 'private.nom_es_monto(jsonb, text)',
    'private.nom_faltantes(public.nom_tipo_solicitud, boolean, jsonb, uuid, uuid)']
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
END $$;

-- Para la app: plazo IMSS de una fecha (5 días hábiles) y qué le falta a unos datos.
CREATE FUNCTION public.nom_fecha_limite_imss(_fecha date) RETURNS date LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_sumar_dias_habiles(_fecha, 5); $$;
CREATE FUNCTION public.nom_faltantes(_tipo public.nom_tipo_solicitud, _preaviso boolean, _datos jsonb, _empleado uuid, _empresa uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT CASE WHEN private.nom_puede_ver_empresa(_empresa)
                  THEN private.nom_faltantes(_tipo, _preaviso, _datos, _empleado, _empresa) END; $$;
REVOKE EXECUTE ON FUNCTION public.nom_fecha_limite_imss(date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.nom_faltantes(public.nom_tipo_solicitud, boolean, jsonb, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nom_fecha_limite_imss(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.nom_faltantes(public.nom_tipo_solicitud, boolean, jsonb, uuid, uuid) TO authenticated, service_role;

-- ══ Solicitudes: estados (sección 10) ════════════════════════════════════
-- Cambios que puede hacer quien solicita (cliente con puede_solicitar) y, además, quien opera la empresa.
-- Cancelar sólo mientras no se haya presentado nada ante el IMSS.
CREATE FUNCTION private.nom_transicion_valida(_tipo public.nom_tipo_solicitud, _de public.nom_estado_solicitud,
                                              _a public.nom_estado_solicitud, _opera boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE
    -- Quien solicita (y quien opera).
    WHEN _a = 'recibida' AND _de IN ('borrador', 'preavisada', 'falta_informacion') THEN true
    WHEN _de = 'borrador' AND _a = 'preavisada' THEN _tipo = 'baja'
    WHEN _a = 'cancelada' THEN _de IN ('preavisada', 'borrador', 'recibida', 'falta_informacion', 'en_calculo', 'pendiente_pago')
    WHEN NOT _opera THEN false
    -- Sólo quien opera la empresa (Bandeja).
    WHEN _de = 'recibida' AND _a = 'en_calculo' THEN true
    WHEN _a = 'falta_informacion' THEN _de IN ('recibida', 'en_calculo', 'pendiente_pago')
    WHEN _de = 'en_calculo' AND _a = 'pendiente_pago' THEN _tipo = 'baja'
    WHEN _de = 'en_calculo' AND _a = 'presentada_imss' THEN _tipo IN ('alta', 'cambio_salario')
    WHEN _de = 'pendiente_pago' AND _a = 'presentada_imss' THEN _tipo = 'baja'
    WHEN _de = 'presentada_imss' AND _a = 'cerrada' THEN true
    WHEN _de = 'en_calculo' AND _a = 'cerrada' THEN _tipo = 'otra'
    ELSE false
  END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_transicion_valida(public.nom_tipo_solicitud, public.nom_estado_solicitud,
  public.nom_estado_solicitud, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_transicion_valida(public.nom_tipo_solicitud, public.nom_estado_solicitud,
  public.nom_estado_solicitud, boolean) TO authenticated, service_role;

-- Reglas del servidor en cada alta y cambio de solicitud.
CREATE FUNCTION private.nom_solicitudes_reglas()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_opera boolean;
  v_faltan text[];
  v_cambia_datos boolean;
BEGIN
  v_opera := v_uid IS NULL OR private.nom_puede_operar(NEW.empresa_id);

  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo = 'incidencias' THEN
      RAISE EXCEPTION 'Las incidencias llegan en la fase 2 (Próximamente)' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.estado NOT IN ('borrador', 'preavisada', 'recibida') THEN
      RAISE EXCEPTION 'Una solicitud nueva nace como borrador, preaviso o enviada' USING ERRCODE = 'check_violation';
    END IF;
    NEW.folio := nextval('private.nom_folio_solicitud');
    NEW.creada_por := coalesce(v_uid, NEW.creada_por);
    NEW.created_at := now();
    NEW.extemporanea := false;
    NEW.nota_sisla := NULL;
    NEW.documento_path := NULL;
    NEW.acuse_imss_path := NULL;
    NEW.carta_firmada_path := NULL;
    NEW.atendida_por := NULL; NEW.atendida_at := NULL;
    NEW.pago_confirmado_por := NULL; NEW.pago_confirmado_at := NULL;
    NEW.presentada_imss_por := NULL; NEW.presentada_imss_at := NULL;
    NEW.cerrada_at := NULL; NEW.cancelada_por := NULL; NEW.cancelada_at := NULL;
    NEW.enviada_at := NULL;
  ELSE
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.folio IS DISTINCT FROM OLD.folio
       OR NEW.empresa_id IS DISTINCT FROM OLD.empresa_id OR NEW.tipo IS DISTINCT FROM OLD.tipo
       OR NEW.creada_por IS DISTINCT FROM OLD.creada_por OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'No se puede cambiar el folio, la empresa, el tipo ni el autor de una solicitud'
        USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.estado IN ('cerrada', 'cancelada') THEN
      RAISE EXCEPTION 'La solicitud ya está %; no se modifica', OLD.estado USING ERRCODE = 'check_violation';
    END IF;

    -- Ya enviada, nadie edita lo que pidió el cliente (queda como evidencia). Se edita en borrador,
    -- preaviso o cuando SISLA la regresó con nota.
    v_cambia_datos := NEW.datos IS DISTINCT FROM OLD.datos OR NEW.empleado_id IS DISTINCT FROM OLD.empleado_id
                      OR NEW.nomina_id IS DISTINCT FROM OLD.nomina_id;
    IF v_cambia_datos AND OLD.estado NOT IN ('borrador', 'preavisada', 'falta_informacion') THEN
      RAISE EXCEPTION 'Una solicitud enviada ya no se edita; SISLA la regresa con nota si falta algo'
        USING ERRCODE = 'check_violation';
    END IF;

    -- Lo de SISLA (nota y documentos) sólo lo cambia quien opera la empresa.
    IF NOT v_opera AND (NEW.nota_sisla IS DISTINCT FROM OLD.nota_sisla
        OR NEW.documento_path IS DISTINCT FROM OLD.documento_path
        OR NEW.acuse_imss_path IS DISTINCT FROM OLD.acuse_imss_path
        OR NEW.carta_firmada_path IS DISTINCT FROM OLD.carta_firmada_path) THEN
      RAISE EXCEPTION 'Sólo SISLA cambia la nota y los documentos de una solicitud' USING ERRCODE = 'insufficient_privilege';
    END IF;

    -- Los sellos sólo los pone el servidor.
    NEW.extemporanea := OLD.extemporanea;
    NEW.enviada_at := OLD.enviada_at;
    NEW.atendida_por := OLD.atendida_por; NEW.atendida_at := OLD.atendida_at;
    NEW.presentada_imss_por := OLD.presentada_imss_por; NEW.presentada_imss_at := OLD.presentada_imss_at;
    NEW.cerrada_at := OLD.cerrada_at;
    NEW.cancelada_por := OLD.cancelada_por; NEW.cancelada_at := OLD.cancelada_at;

    -- Confirmación de pago (paso 4 de la baja): requisito, no cortesía. La marca el cliente (o SISLA la
    -- registra) mientras está pendiente de pago; el servidor sella quién y cuándo.
    IF NEW.pago_confirmado_at IS NOT NULL AND OLD.pago_confirmado_at IS NULL THEN
      IF OLD.estado <> 'pendiente_pago' OR NEW.estado <> 'pendiente_pago' THEN
        RAISE EXCEPTION 'El pago se confirma cuando la solicitud está pendiente de pago' USING ERRCODE = 'check_violation';
      END IF;
      NEW.pago_confirmado_at := now();
      NEW.pago_confirmado_por := v_uid;
    ELSE
      NEW.pago_confirmado_at := OLD.pago_confirmado_at;
      NEW.pago_confirmado_por := OLD.pago_confirmado_por;
    END IF;

    IF NEW.estado IS DISTINCT FROM OLD.estado THEN
      IF NOT private.nom_transicion_valida(NEW.tipo, OLD.estado, NEW.estado, v_opera) THEN
        RAISE EXCEPTION 'No se puede pasar de % a %', OLD.estado, NEW.estado
          USING ERRCODE = CASE WHEN private.nom_transicion_valida(NEW.tipo, OLD.estado, NEW.estado, true)
                               THEN 'insufficient_privilege' ELSE 'check_violation' END;
      END IF;
      CASE NEW.estado
        WHEN 'en_calculo' THEN
          NEW.atendida_por := v_uid;
          NEW.atendida_at := now();
        WHEN 'pendiente_pago' THEN
          IF NEW.documento_path IS NULL THEN
            RAISE EXCEPTION 'Sube el documento del cálculo antes de pedir la confirmación de pago'
              USING ERRCODE = 'check_violation';
          END IF;
        WHEN 'presentada_imss' THEN
          IF NEW.tipo = 'baja' AND NEW.pago_confirmado_at IS NULL THEN
            RAISE EXCEPTION 'El aviso al IMSS se presenta sólo después de que el cliente confirme el pago'
              USING ERRCODE = 'check_violation';
          END IF;
          NEW.presentada_imss_por := v_uid;
          NEW.presentada_imss_at := now();
        WHEN 'cerrada' THEN
          IF NEW.tipo IN ('alta', 'baja', 'cambio_salario') AND NEW.acuse_imss_path IS NULL THEN
            RAISE EXCEPTION 'Para cerrar falta el acuse del IMSS' USING ERRCODE = 'check_violation';
          END IF;
          IF NEW.tipo = 'baja' AND NEW.carta_firmada_path IS NULL THEN
            RAISE EXCEPTION 'Para cerrar una baja falta la carta firmada' USING ERRCODE = 'check_violation';
          END IF;
          NEW.cerrada_at := now();
        WHEN 'cancelada' THEN
          NEW.cancelada_por := v_uid;
          NEW.cancelada_at := now();
        ELSE
          NULL;
      END CASE;
    END IF;
    -- Al reenviarse, la nota de SISLA se conserva como antecedente.
  END IF;

  -- Fecha del movimiento y plazo IMSS de 5 días hábiles (art. 15 fr. I LSS).
  NEW.fecha_movimiento := CASE
    WHEN NEW.tipo = 'alta' AND private.nom_es_fecha(NEW.datos, 'primer_dia') THEN (NEW.datos->>'primer_dia')::date
    WHEN NEW.tipo = 'baja' AND private.nom_es_fecha(NEW.datos, 'ultimo_dia') THEN (NEW.datos->>'ultimo_dia')::date
    WHEN NEW.tipo = 'cambio_salario' AND private.nom_es_fecha(NEW.datos, 'desde') THEN (NEW.datos->>'desde')::date
  END;
  NEW.fecha_limite_imss := CASE WHEN NEW.fecha_movimiento IS NOT NULL
                                THEN private.nom_sumar_dias_habiles(NEW.fecha_movimiento, 5) END;

  -- Nada se envía incompleto (sección 11).
  IF NEW.estado IN ('preavisada', 'recibida')
     AND (TG_OP = 'INSERT' OR NEW.estado IS DISTINCT FROM OLD.estado OR NEW.datos IS DISTINCT FROM OLD.datos
          OR NEW.empleado_id IS DISTINCT FROM OLD.empleado_id) THEN
    v_faltan := private.nom_faltantes(NEW.tipo, NEW.estado = 'preavisada', NEW.datos, NEW.empleado_id, NEW.empresa_id);
    IF cardinality(v_faltan) > 0 THEN
      RAISE EXCEPTION 'Faltan datos: %', array_to_string(v_faltan, ', ')
        USING ERRCODE = 'check_violation', DETAIL = array_to_string(v_faltan, ',');
    END IF;
  END IF;

  -- Al enviarse por primera vez: sello y, si el plazo ya venció, entra marcada extemporánea.
  IF NEW.estado = 'recibida' AND NEW.enviada_at IS NULL THEN
    NEW.enviada_at := now();
    NEW.extemporanea := NEW.fecha_limite_imss IS NOT NULL AND private.nom_hoy() > NEW.fecha_limite_imss;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_solicitudes_reglas() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_solicitudes_reglas
  BEFORE INSERT OR UPDATE ON public.nom_solicitudes
  FOR EACH ROW EXECUTE FUNCTION private.nom_solicitudes_reglas();

-- Al cerrarse una baja, la persona pasa al histórico del padrón. Si no estaba en la lista, se agrega
-- (sección 3.3), con su número de empleado de Nominpaq si lo dieron.
-- Al cerrarse un alta, la persona entra al padrón como activa, origen 'portal', con los datos de la solicitud
-- (RFC y CURP si vienen y son válidos). Si en la empresa ya hay alguien activo con el mismo NSS, RFC o CURP
-- (p. ej. ya llegó por Nominpaq), no se duplica. La futura carga de Nominpaq la empata por número de
-- empleado, RFC o CURP.
CREATE FUNCTION private.nom_solicitudes_cierre()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  d jsonb := NEW.datos;
  v_nss text;
  v_rfc text;
  v_curp text;
BEGIN
  IF NEW.estado <> 'cerrada' OR OLD.estado = 'cerrada' THEN
    RETURN NULL;
  END IF;
  IF NEW.tipo = 'alta' THEN
    v_nss := CASE WHEN d->>'nss' ~ '^[0-9]{11}$' THEN d->>'nss' END;
    v_rfc := CASE WHEN upper(btrim(d->>'rfc')) ~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$' THEN upper(btrim(d->>'rfc')) END;
    v_curp := CASE WHEN upper(btrim(d->>'curp')) ~ '^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[A-Z0-9][0-9]$' THEN upper(btrim(d->>'curp')) END;
    IF NOT EXISTS (
      SELECT 1 FROM public.nom_empleados e
       WHERE e.empresa_id = NEW.empresa_id AND e.estatus = 'activo'
         AND (e.nss = v_nss OR e.rfc = v_rfc OR e.curp = v_curp OR e.solicitud_alta_id = NEW.id)
    ) THEN
      INSERT INTO public.nom_empleados (empresa_id, nomina_id, nombre, nss, rfc, curp, puesto, fecha_ingreso, sueldo,
                                        periodicidad, estatus, origen, solicitud_alta_id)
      VALUES (NEW.empresa_id, NEW.nomina_id, btrim(d->>'nombre_completo'), v_nss, v_rfc, v_curp,
              nullif(btrim(d->>'puesto'), ''), (d->>'primer_dia')::date, (d->>'sueldo')::numeric,
              (d->>'periodicidad')::public.nom_periodicidad, 'activo', 'portal', NEW.id);
    END IF;
    RETURN NULL;
  END IF;
  IF NEW.tipo <> 'baja' THEN
    RETURN NULL;
  END IF;
  IF NEW.empleado_id IS NOT NULL THEN
    UPDATE public.nom_empleados
       SET estatus = 'baja', fecha_baja = (d->>'ultimo_dia')::date, motivo_baja = (d->>'motivo')::public.nom_motivo_baja,
           acuse_baja_path = NEW.acuse_imss_path, carta_baja_path = NEW.carta_firmada_path, solicitud_baja_id = NEW.id
     WHERE id = NEW.empleado_id;
  ELSE
    INSERT INTO public.nom_empleados (empresa_id, nomina_id, numero_empleado, nombre, puesto, fecha_ingreso, sueldo,
                                      periodicidad, estatus, origen, fecha_baja, motivo_baja, acuse_baja_path,
                                      carta_baja_path, solicitud_baja_id)
    VALUES (NEW.empresa_id, NEW.nomina_id, nullif(btrim(d->>'numero_nominpaq'), ''), d->>'nombre_completo',
            nullif(btrim(d->>'puesto'), ''), (d->>'fecha_inicio')::date, (d->>'sueldo')::numeric,
            (d->>'periodicidad')::public.nom_periodicidad, 'baja', 'portal', (d->>'ultimo_dia')::date,
            (d->>'motivo')::public.nom_motivo_baja, NEW.acuse_imss_path, NEW.carta_firmada_path, NEW.id);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_solicitudes_cierre() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_solicitudes_cierre
  AFTER UPDATE OF estado ON public.nom_solicitudes
  FOR EACH ROW EXECUTE FUNCTION private.nom_solicitudes_cierre();

-- Confirmación de pago desde la app (cliente con puede_solicitar o SISLA).
CREATE FUNCTION public.nom_confirmar_pago(_solicitud uuid)
RETURNS void LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$ UPDATE public.nom_solicitudes SET pago_confirmado_at = now() WHERE id = _solicitud; $$;
REVOKE EXECUTE ON FUNCTION public.nom_confirmar_pago(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nom_confirmar_pago(uuid) TO authenticated;

-- ══ Vacaciones: sólo cambian por movimiento ══════════════════════════════
CREATE FUNCTION private.nom_vacaciones_guardia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('nom.vacaciones', true) IS DISTINCT FROM 'movimiento' THEN
    RAISE EXCEPTION 'Las vacaciones sólo cambian con un movimiento registrado en el portal; una carga de Nominpaq no las sobrescribe'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_vacaciones_guardia() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_vacaciones_guardia
  BEFORE INSERT OR UPDATE ON public.nom_vacaciones
  FOR EACH ROW EXECUTE FUNCTION private.nom_vacaciones_guardia();

CREATE FUNCTION private.nom_vacaciones_movimiento()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND TG_WHEN = 'BEFORE' THEN
    NEW.creado_por := coalesce(auth.uid(), NEW.creado_por);
    NEW.created_at := now();
    RETURN NEW;
  END IF;
  PERFORM set_config('nom.vacaciones', 'movimiento', true);
  INSERT INTO public.nom_vacaciones AS v (empleado_id, empresa_id, dias_corresponden, dias_tomados, actualizado_por)
  VALUES (NEW.empleado_id, NEW.empresa_id,
          CASE WHEN NEW.tipo = 'corresponden' THEN NEW.dias ELSE 0 END,
          CASE WHEN NEW.tipo = 'corresponden' THEN 0 ELSE NEW.dias END,
          NEW.creado_por)
  ON CONFLICT (empleado_id) DO UPDATE
    SET dias_corresponden = CASE WHEN NEW.tipo = 'corresponden' THEN NEW.dias ELSE v.dias_corresponden END,
        dias_tomados = CASE WHEN NEW.tipo = 'corresponden' THEN v.dias_tomados ELSE v.dias_tomados + NEW.dias END,
        actualizado_por = NEW.creado_por;
  PERFORM set_config('nom.vacaciones', '', true);
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_vacaciones_movimiento() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_vacaciones_movimiento_sello
  BEFORE INSERT ON public.nom_vacaciones_movimientos
  FOR EACH ROW EXECUTE FUNCTION private.nom_vacaciones_movimiento();
CREATE TRIGGER nom_vacaciones_movimiento_total
  AFTER INSERT ON public.nom_vacaciones_movimientos
  FOR EACH ROW EXECUTE FUNCTION private.nom_vacaciones_movimiento();
-- Los movimientos son evidencia: no se modifican.
CREATE TRIGGER nom_vacaciones_movimientos_sin_cambios
  BEFORE UPDATE ON public.nom_vacaciones_movimientos
  FOR EACH ROW EXECUTE FUNCTION private.nom_no_borrar();

-- ══ Cálculos: versiones y aprobación ═════════════════════════════════════
-- Alta: la versión la pone el servidor (siguiente del mismo periodo de la nómina); nace sin aprobación.
-- Una nueva versión no borra ni cambia las anteriores.
-- Aprobar / pedir cambios: sólo desde 'pendiente_aprobacion' y sólo quien tiene puede_aprobar en la
-- empresa; al aprobar el servidor sella aprobado_por = auth.uid() y aprobado_at = now(). Pedir cambios
-- exige comentario. Un cálculo aprobado ya no se modifica.
-- Sin auth.uid() (service role / SQL del panel) se pueden pedir cambios, pero nunca aprobar.
CREATE FUNCTION private.nom_calculos_reglas()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Un candado por nómina para que dos versiones simultáneas no tomen el mismo número.
    PERFORM pg_advisory_xact_lock(hashtext('nom_calculos:' || NEW.nomina_id::text));
    SELECT coalesce(max(c.version), 0) + 1 INTO NEW.version
      FROM public.nom_calculos c
     WHERE c.nomina_id = NEW.nomina_id AND c.periodo_desde = NEW.periodo_desde AND c.periodo_hasta = NEW.periodo_hasta;
    IF NEW.estado NOT IN ('borrador', 'pendiente_aprobacion') THEN
      RAISE EXCEPTION 'Un cálculo nuevo nace en borrador o pendiente de aprobación' USING ERRCODE = 'check_violation';
    END IF;
    NEW.aprobado_por := NULL;
    NEW.aprobado_at := NULL;
    NEW.comentario_cliente := NULL;
    NEW.enviado_at := CASE WHEN NEW.estado = 'pendiente_aprobacion' THEN now() END;
    NEW.creado_por := coalesce(v_uid, NEW.creado_por);
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  IF OLD.estado = 'aprobado' THEN
    RAISE EXCEPTION 'Un cálculo aprobado no se modifica; sube una nueva versión' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.estado = 'reemplazado' THEN
    RAISE EXCEPTION 'Esta versión fue reemplazada por una más nueva; ya no se modifica ni se aprueba'
      USING ERRCODE = 'check_violation';
  END IF;
  -- 'reemplazado' sólo lo pone el servidor (private.nom_calculos_reemplazo).
  IF NEW.estado = 'reemplazado' AND coalesce(current_setting('nom.calculos', true), '') <> 'reemplazo' THEN
    RAISE EXCEPTION 'Sólo el servidor marca una versión como reemplazada' USING ERRCODE = 'check_violation';
  END IF;
  NEW.enviado_at := OLD.enviado_at;
  IF NEW.estado = 'pendiente_aprobacion' AND OLD.estado IS DISTINCT FROM 'pendiente_aprobacion' THEN
    IF EXISTS (SELECT 1 FROM public.nom_calculos c
                WHERE c.nomina_id = NEW.nomina_id AND c.periodo_desde = NEW.periodo_desde
                  AND c.periodo_hasta = NEW.periodo_hasta AND c.version > NEW.version) THEN
      RAISE EXCEPTION 'Hay una versión más nueva de este periodo; manda ésa a aprobación' USING ERRCODE = 'check_violation';
    END IF;
    NEW.enviado_at := coalesce(OLD.enviado_at, now());
  END IF;

  IF NEW.empresa_id IS DISTINCT FROM OLD.empresa_id OR NEW.nomina_id IS DISTINCT FROM OLD.nomina_id
     OR NEW.periodo_desde IS DISTINCT FROM OLD.periodo_desde OR NEW.periodo_hasta IS DISTINCT FROM OLD.periodo_hasta
     OR NEW.version IS DISTINCT FROM OLD.version OR NEW.creado_por IS DISTINCT FROM OLD.creado_por
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'No se puede cambiar la nómina, el periodo ni la versión de un cálculo; sube una nueva versión'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.estado IS DISTINCT FROM OLD.estado AND NEW.estado IN ('aprobado', 'cambios_solicitados') THEN
    IF OLD.estado <> 'pendiente_aprobacion' THEN
      RAISE EXCEPTION 'Sólo se aprueba o se piden cambios de un cálculo pendiente de aprobación'
        USING ERRCODE = 'check_violation';
    END IF;
    IF v_uid IS NOT NULL AND NOT private.nom_puede_aprobar(NEW.empresa_id) THEN
      RAISE EXCEPTION 'Sólo un usuario con permiso de aprobar en esta empresa puede responder el cálculo'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.estado = 'aprobado' THEN
      IF v_uid IS NULL THEN
        RAISE EXCEPTION 'La aprobación necesita un usuario con sesión' USING ERRCODE = 'insufficient_privilege';
      END IF;
      NEW.aprobado_por := v_uid;
      NEW.aprobado_at := now();
    ELSE
      IF btrim(coalesce(NEW.comentario_cliente, '')) = '' THEN
        RAISE EXCEPTION 'Para pedir cambios escribe un comentario' USING ERRCODE = 'check_violation';
      END IF;
      NEW.aprobado_por := NULL;
      NEW.aprobado_at := NULL;
    END IF;
  ELSE
    -- Fuera de una respuesta del cliente, los sellos y el comentario no cambian.
    NEW.aprobado_por := OLD.aprobado_por;
    NEW.aprobado_at := OLD.aprobado_at;
    NEW.comentario_cliente := OLD.comentario_cliente;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_calculos_reglas() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_calculos_reglas
  BEFORE INSERT OR UPDATE ON public.nom_calculos
  FOR EACH ROW EXECUTE FUNCTION private.nom_calculos_reglas();

-- Cuando una versión pasa a pendiente de aprobación, las anteriores del mismo periodo y nómina que no se
-- aprobaron (borrador, pendiente o con cambios solicitados) pasan a 'reemplazado' y ya no se aprueban.
CREATE FUNCTION private.nom_calculos_reemplazo()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.estado <> 'pendiente_aprobacion' OR (TG_OP = 'UPDATE' AND OLD.estado = 'pendiente_aprobacion') THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('nom.calculos', 'reemplazo', true);
  UPDATE public.nom_calculos c
     SET estado = 'reemplazado'
   WHERE c.nomina_id = NEW.nomina_id AND c.periodo_desde = NEW.periodo_desde AND c.periodo_hasta = NEW.periodo_hasta
     AND c.version < NEW.version AND c.estado IN ('borrador', 'pendiente_aprobacion', 'cambios_solicitados');
  PERFORM set_config('nom.calculos', '', true);
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_calculos_reemplazo() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_calculos_reemplazo
  AFTER INSERT OR UPDATE OF estado ON public.nom_calculos
  FOR EACH ROW EXECUTE FUNCTION private.nom_calculos_reemplazo();

-- Respuesta del cliente desde /aprobaciones/{id}: aprueba o pide cambios. El cliente no tiene UPDATE
-- sobre la tabla; sólo esta función, que vuelve a exigir puede_aprobar (y el trigger también).
CREATE FUNCTION private.nom_responder_calculo(_calculo uuid, _aprobar boolean, _comentario text DEFAULT NULL)
RETURNS public.nom_calculos
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v public.nom_calculos;
BEGIN
  SELECT * INTO v FROM public.nom_calculos WHERE id = _calculo FOR UPDATE;
  IF NOT FOUND OR NOT private.nom_puede_ver_empresa(v.empresa_id) THEN
    RAISE EXCEPTION 'No se encontró el cálculo' USING ERRCODE = 'no_data_found';
  END IF;
  IF NOT private.nom_puede_aprobar(v.empresa_id) THEN
    RAISE EXCEPTION 'No tienes permiso de aprobar cálculos de esta empresa' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.nom_calculos
     SET estado = CASE WHEN _aprobar THEN 'aprobado'::public.nom_estado_calculo ELSE 'cambios_solicitados' END,
         comentario_cliente = nullif(btrim(coalesce(_comentario, '')), '')
   WHERE id = _calculo
  RETURNING * INTO v;
  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_responder_calculo(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_responder_calculo(uuid, boolean, text) TO authenticated;

CREATE FUNCTION public.nom_responder_calculo(_calculo uuid, _aprobar boolean, _comentario text DEFAULT NULL)
RETURNS public.nom_calculos
LANGUAGE sql VOLATILE SECURITY INVOKER
SET search_path = ''
AS $$ SELECT * FROM private.nom_responder_calculo(_calculo, _aprobar, _comentario); $$;
REVOKE EXECUTE ON FUNCTION public.nom_responder_calculo(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nom_responder_calculo(uuid, boolean, text) TO authenticated;

-- ══ Bitácora: altas y cambios de estado de solicitudes y cálculos ════════
CREATE FUNCTION private.nom_bitacora_registrar()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  -- to_jsonb(NEW): la misma función sirve a dos tablas con columnas y enums distintos.
  n jsonb := to_jsonb(NEW);
  v_detalle jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_detalle := jsonb_strip_nulls(jsonb_build_object('estado', n->'estado', 'tipo', n->'tipo', 'folio', n->'folio',
      'version', n->'version', 'periodo_desde', n->'periodo_desde', 'periodo_hasta', n->'periodo_hasta',
      'extemporanea', n->'extemporanea'));
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NEW.empresa_id, auth.uid(), TG_TABLE_NAME, NEW.id, 'creada', v_detalle);
  ELSIF NEW.estado IS DISTINCT FROM OLD.estado THEN
    v_detalle := jsonb_build_object('de', to_jsonb(OLD)->'estado', 'a', n->'estado');
    IF n->>'estado' = 'falta_informacion' THEN
      v_detalle := v_detalle || jsonb_build_object('nota', n->'nota_sisla');
    ELSIF n->>'estado' = 'recibida' THEN
      v_detalle := v_detalle || jsonb_build_object('extemporanea', n->'extemporanea');
    ELSIF n ? 'comentario_cliente' AND n->>'comentario_cliente' IS NOT NULL THEN
      v_detalle := v_detalle || jsonb_build_object('comentario', n->'comentario_cliente');
    END IF;
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NEW.empresa_id, auth.uid(), TG_TABLE_NAME, NEW.id, 'cambio_estado', v_detalle);
  END IF;
  IF TG_TABLE_NAME = 'nom_solicitudes' AND TG_OP = 'UPDATE'
     AND n->>'pago_confirmado_at' IS NOT NULL AND to_jsonb(OLD)->>'pago_confirmado_at' IS NULL THEN
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NEW.empresa_id, auth.uid(), TG_TABLE_NAME, NEW.id, 'pago_confirmado', '{}');
  END IF;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_bitacora_registrar() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_solicitudes_bitacora
  AFTER INSERT OR UPDATE ON public.nom_solicitudes
  FOR EACH ROW EXECUTE FUNCTION private.nom_bitacora_registrar();
CREATE TRIGGER nom_calculos_bitacora
  AFTER INSERT OR UPDATE OF estado ON public.nom_calculos
  FOR EACH ROW EXECUTE FUNCTION private.nom_bitacora_registrar();

-- ══ Bitácora del padrón: altas y cambios de sueldo, salario, SDI, ingreso, estatus o baja ══
-- Valor anterior y nuevo, quién (auth.uid(); null si fue el sistema o una carga) y cuándo.
CREATE FUNCTION private.nom_empleados_bitacora()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  campos text[] := ARRAY['sueldo', 'salario_diario', 'sdi', 'fecha_ingreso', 'estatus', 'fecha_baja'];
  n jsonb := to_jsonb(NEW);
  o jsonb;
  c text;
  cambios jsonb := '{}';
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT jsonb_object_agg(k, n->k) INTO cambios FROM unnest(campos || ARRAY['periodicidad', 'origen']) k;
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NEW.empresa_id, auth.uid(), 'nom_empleados', NEW.id, 'alta_padron', jsonb_strip_nulls(cambios));
    RETURN NULL;
  END IF;
  o := to_jsonb(OLD);
  FOREACH c IN ARRAY campos LOOP
    IF n->c IS DISTINCT FROM o->c THEN
      cambios := cambios || jsonb_build_object(c, jsonb_build_object('anterior', o->c, 'nuevo', n->c));
    END IF;
  END LOOP;
  IF cambios <> '{}' THEN
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NEW.empresa_id, auth.uid(), 'nom_empleados', NEW.id, 'cambio_padron', cambios);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_empleados_bitacora() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_empleados_bitacora
  AFTER INSERT OR UPDATE ON public.nom_empleados
  FOR EACH ROW EXECUTE FUNCTION private.nom_empleados_bitacora();

-- ══ Accesos: quién y cuándo los pone el servidor ═════════════════════════
CREATE FUNCTION private.nom_accesos_sello()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.usuario_id := coalesce(auth.uid(), NEW.usuario_id);
  NEW.created_at := now();
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_accesos_sello() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nom_accesos_sello
  BEFORE INSERT ON public.nom_accesos
  FOR EACH ROW EXECUTE FUNCTION private.nom_accesos_sello();
