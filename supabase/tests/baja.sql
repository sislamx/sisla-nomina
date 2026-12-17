-- Prueba del flujo de la baja (sección 5) y de las vacaciones en la base. NO deja datos: todo es ficticio y al
-- final se lanza una excepción con el resultado, lo que revierte todo.
-- Correr en el SQL Editor del proyecto kngbofxkcmuobhdsghrj (como postgres), ya aplicadas las migraciones nom_*.
-- Esperado: ningún caso con "(mal)".
DO $$
DECLARE
  r text := '';
  nm uuid := gen_random_uuid(); -- nominista ficticio
  ca uuid := gen_random_uuid(); -- cliente ficticio
  ea uuid; na uuid; emp uuid; sol uuid; n integer; v text;
  completa jsonb;
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (nm, 'authenticated', 'authenticated', 'nominista.baja@example.invalid'),
    (ca, 'authenticated', 'authenticated', 'cliente.baja@example.invalid');
  INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES
    (nm, 'NOMINISTA DE PRUEBA', 'nominista.baja@example.invalid', 'nominista'),
    (ca, 'CLIENTE DE PRUEBA', 'cliente.baja@example.invalid', 'cliente');
  INSERT INTO public.nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA BAJA DE PRUEBA', 'ZZD010101AB1', 'Prueba Baja') RETURNING id INTO ea;
  INSERT INTO public.nom_empresa_usuarios (empresa_id, user_id, puede_solicitar, puede_aprobar) VALUES (ea, ca, true, false), (ea, nm, false, false);
  INSERT INTO public.nom_nominas (empresa_id, nombre, periodicidad) VALUES (ea, 'Quincenal', 'quincenal') RETURNING id INTO na;
  INSERT INTO public.nom_empleados (empresa_id, nomina_id, numero_empleado, nombre, fecha_ingreso, sueldo, periodicidad)
  VALUES (ea, na, 'B001', 'EMPLEADO DE PRUEBA', '2020-01-15', 8000, 'quincenal') RETURNING id INTO emp;
  completa := jsonb_build_object('nombre_completo', 'EMPLEADO DE PRUEBA', 'fecha_inicio', '2020-01-15', 'sueldo', 8000,
    'periodicidad', 'quincenal', 'sueldo_confirmado', false, 'sueldo_real_monto', 9000, 'sueldo_real_desde', '2026-06-01',
    'ultimo_dia', '2099-01-02', 'motivo', 'terminacion_contrato', 'observaciones', 'Fin de contrato por obra',
    'dias_pendientes', jsonb_build_object('aplica', false), 'propinas', jsonb_build_object('aplica', true, 'monto', 1500),
    'extras', jsonb_build_object('aplica', false), 'reembolsos', jsonb_build_object('aplica', false),
    'adeudos', jsonb_build_object('aplica', false), 'vacaciones_confirmadas', false, 'vacaciones_tomadas', 4,
    'para_cuando', '2099-01-09');

  -- ══ CLIENTE: preaviso, vacaciones y solicitud completa ═════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ca, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.nom_solicitudes (empresa_id, nomina_id, empleado_id, tipo, estado, datos)
  VALUES (ea, na, emp, 'baja', 'preavisada', jsonb_build_object('nombre_completo', 'EMPLEADO DE PRUEBA', 'ultimo_dia', '2099-01-02'))
  RETURNING id INTO sol;
  r := r || 'preaviso: sí; ';
  INSERT INTO public.nom_vacaciones_movimientos (empresa_id, empleado_id, tipo, dias) VALUES (ea, emp, 'tomados', 2);
  SELECT dias_tomados::text INTO v FROM public.nom_vacaciones WHERE empleado_id = emp;
  r := r || CASE WHEN v::numeric = 2 THEN 'registrar vacaciones: sí; ' ELSE 'registrar vacaciones: NO (mal); ' END;
  BEGIN UPDATE public.nom_solicitudes SET estado = 'recibida' WHERE id = sol; r := r || 'enviar incompleta: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'enviar incompleta: rechazado; '; END;
  UPDATE public.nom_solicitudes SET datos = completa, estado = 'recibida' WHERE id = sol;
  r := r || 'enviar completa: sí; ';
  BEGIN UPDATE public.nom_solicitudes SET datos = datos || '{"motivo": "renuncia"}' WHERE id = sol; r := r || 'editar enviada: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'editar enviada: rechazado; '; END;
  RESET ROLE;

  -- ══ NOMINISTA: cálculo; IMSS antes del pago no ═════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.nom_solicitudes SET estado = 'en_calculo' WHERE id = sol;
  UPDATE public.nom_solicitudes SET documento_path = ea || '/solicitudes/finiquito.pdf', estado = 'pendiente_pago' WHERE id = sol;
  BEGIN UPDATE public.nom_solicitudes SET estado = 'presentada_imss' WHERE id = sol; r := r || 'IMSS antes del pago: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'IMSS antes del pago: rechazado; '; END;
  RESET ROLE;

  -- ══ CLIENTE: confirma el pago ══════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ca, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  PERFORM public.nom_confirmar_pago(sol);
  RESET ROLE;
  SELECT pago_confirmado_por::text INTO v FROM public.nom_solicitudes WHERE id = sol;
  r := r || CASE WHEN v = ca::text THEN 'confirmar pago: sí; ' ELSE 'confirmar pago: NO (mal); ' END;

  -- ══ NOMINISTA: IMSS y cierre ═══════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.nom_solicitudes SET estado = 'presentada_imss' WHERE id = sol;
  BEGIN UPDATE public.nom_solicitudes SET estado = 'cerrada' WHERE id = sol; r := r || 'cerrar sin acuse: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'cerrar sin acuse: rechazado; '; END;
  UPDATE public.nom_solicitudes SET acuse_imss_path = ea || '/imss/acuse.pdf', carta_firmada_path = ea || '/imss/carta.pdf',
         estado = 'cerrada' WHERE id = sol;
  RESET ROLE;
  SELECT count(*) INTO n FROM public.nom_empleados WHERE id = emp AND estatus = 'baja' AND fecha_baja = '2099-01-02';
  r := r || CASE WHEN n = 1 THEN 'histórico: sí; ' ELSE 'histórico: NO (mal); ' END;
  BEGIN UPDATE public.nom_vacaciones SET dias_tomados = 0 WHERE empleado_id = emp; r := r || 'sobrescribir vacaciones: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'sobrescribir vacaciones: rechazado'; END;

  RAISE EXCEPTION 'RESULTADO (se revierte todo): %', r;
END $$;
