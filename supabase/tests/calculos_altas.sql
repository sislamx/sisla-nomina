-- Prueba de versiones reemplazadas, alta cerrada y bitácora del padrón. NO deja datos: todo es ficticio y al
-- final se lanza una excepción con el resultado, lo que revierte todo.
-- Correr en el SQL Editor del proyecto kngbofxkcmuobhdsghrj (como postgres), ya aplicadas las migraciones nom_*.
-- Esperado: ningún caso con "(mal)".
DO $$
DECLARE
  r text := '';
  nm uuid := gen_random_uuid(); -- nominista ficticio
  ca uuid := gen_random_uuid(); -- cliente ficticio que aprueba
  ea uuid; na uuid; v1 uuid; v2 uuid; v3 uuid; sol uuid; emp uuid; n integer; v text;
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (nm, 'authenticated', 'authenticated', 'nominista.calc@example.invalid'),
    (ca, 'authenticated', 'authenticated', 'cliente.calc@example.invalid');
  INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES
    (nm, 'NOMINISTA DE PRUEBA', 'nominista.calc@example.invalid', 'nominista'),
    (ca, 'CLIENTE DE PRUEBA', 'cliente.calc@example.invalid', 'cliente');
  INSERT INTO public.nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA CALC DE PRUEBA', 'ZZC010101AB1', 'Prueba Calc') RETURNING id INTO ea;
  INSERT INTO public.nom_empresa_usuarios (empresa_id, user_id, puede_solicitar, puede_aprobar) VALUES (ea, ca, true, true), (ea, nm, false, false);
  INSERT INTO public.nom_nominas (empresa_id, nombre, periodicidad) VALUES (ea, 'Quincenal', 'quincenal') RETURNING id INTO na;

  -- ══ Versiones reemplazadas ═════════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.nom_calculos (empresa_id, nomina_id, periodo_desde, periodo_hasta, totales, estado)
  VALUES (ea, na, '2099-01-01', '2099-01-15', '{"neto": 1000}', 'pendiente_aprobacion') RETURNING id INTO v1;
  INSERT INTO public.nom_calculos (empresa_id, nomina_id, periodo_desde, periodo_hasta, totales, estado)
  VALUES (ea, na, '2099-01-01', '2099-01-15', '{"neto": 1100}', 'borrador') RETURNING id INTO v2;
  INSERT INTO public.nom_calculos (empresa_id, nomina_id, periodo_desde, periodo_hasta, totales, estado)
  VALUES (ea, na, '2099-01-01', '2099-01-15', '{"neto": 1200}', 'borrador') RETURNING id INTO v3;
  BEGIN UPDATE public.nom_calculos SET estado = 'reemplazado' WHERE id = v1; r := r || 'reemplazar a mano: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'reemplazar a mano: rechazado; '; END;
  UPDATE public.nom_calculos SET estado = 'pendiente_aprobacion' WHERE id = v3;
  RESET ROLE;
  SELECT string_agg(estado::text, ',' ORDER BY version) INTO v FROM public.nom_calculos WHERE nomina_id = na;
  r := r || CASE WHEN v = 'reemplazado,reemplazado,pendiente_aprobacion' THEN 'v3 reemplaza a v1 y v2: sí; '
                 ELSE 'v3 reemplaza a v1 y v2: NO (mal: ' || v || '); ' END;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', ca, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.nom_responder_calculo(v1, true); r := r || 'aprobar reemplazada: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'aprobar reemplazada: rechazado; '; END;
  SELECT string_agg(version::text, ',' ORDER BY version) INTO v FROM public.nom_calculos WHERE nomina_id = na;
  r := r || CASE WHEN v = '1,3' THEN 'cliente ve vigente + historial (sin borrador): sí; ' ELSE 'cliente ve: ' || coalesce(v, '-') || ' (mal); ' END;
  PERFORM public.nom_responder_calculo(v3, true);
  RESET ROLE;

  -- ══ Alta cerrada → padrón ══════════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ca, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.nom_solicitudes (empresa_id, nomina_id, tipo, estado, datos)
  VALUES (ea, na, 'alta', 'recibida', jsonb_build_object(
    'nombre_completo', 'PERSONA ALTA DE PRUEBA', 'nss', '11223344556', 'rfc', 'PAPR900101AB1', 'csf_path', ea || '/solicitudes/csf.pdf',
    'domicilio', 'Calle Ficticia 1', 'primer_dia', '2099-01-05', 'puesto', 'Auxiliar',
    'horario', jsonb_build_object('comida_minutos', 60, 'dias', jsonb_build_array(
      jsonb_build_object('dia', 'lun', 'entrada', '09:00', 'salida', '18:00'),
      jsonb_build_object('dia', 'mar', 'entrada', '09:00', 'salida', '18:00'))),
    'sale_a_comer', true, 'sueldo', 9000, 'periodicidad', 'quincenal', 'monto_es', 'bruto',
    'prestaciones_superiores', false, 'infonavit', false, 'fonacot', false, 'pension', false))
  RETURNING id INTO sol;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.nom_solicitudes SET estado = 'en_calculo' WHERE id = sol;
  UPDATE public.nom_solicitudes SET estado = 'presentada_imss' WHERE id = sol;
  UPDATE public.nom_solicitudes SET acuse_imss_path = ea || '/imss/acuse-alta.pdf', estado = 'cerrada' WHERE id = sol;
  RESET ROLE;
  SELECT id INTO emp FROM public.nom_empleados
   WHERE solicitud_alta_id = sol AND estatus = 'activo' AND origen = 'portal' AND nss = '11223344556'
     AND rfc = 'PAPR900101AB1' AND fecha_ingreso = '2099-01-05' AND sueldo = 9000 AND periodicidad = 'quincenal';
  r := r || CASE WHEN emp IS NOT NULL THEN 'alta cerrada entra al padrón: sí; ' ELSE 'alta cerrada entra al padrón: NO (mal); ' END;

  -- ══ Bitácora del padrón ════════════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.nom_empleados SET sueldo = 9500 WHERE id = emp;
  RESET ROLE;
  SELECT count(*) INTO n FROM public.nom_bitacora WHERE registro_id = emp AND accion = 'alta_padron';
  r := r || CASE WHEN n = 1 THEN 'bitácora alta: sí; ' ELSE 'bitácora alta: NO (mal); ' END;
  SELECT (detalle->'sueldo'->>'anterior')::numeric::integer || '→' || (detalle->'sueldo'->>'nuevo')::numeric::integer || ' por ' ||
         CASE WHEN usuario_id = nm THEN 'nominista' ELSE 'otro' END INTO v
    FROM public.nom_bitacora WHERE registro_id = emp AND accion = 'cambio_padron';
  r := r || CASE WHEN v = '9000→9500 por nominista' THEN 'bitácora cambio de sueldo: sí'
                 ELSE 'bitácora cambio de sueldo: ' || coalesce(v, '-') || ' (mal)' END;

  RAISE EXCEPTION 'RESULTADO (se revierte todo): %', r;
END $$;
