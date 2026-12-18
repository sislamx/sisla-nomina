-- Prueba de permisos de SISLA Nómina en la base. NO deja datos: crea usuarios, empresas, nóminas, empleados,
-- solicitudes y cálculos ficticios, prueba cada acción con la RLS real (SET LOCAL ROLE authenticated) y al final
-- lanza una excepción con el resultado, lo que revierte todo.
-- (Desde la migración 20261218120000_nom_edicion el admin configura igual que el socio.)
-- Correr en el SQL Editor del proyecto kngbofxkcmuobhdsghrj (como postgres), ya aplicadas las migraciones nom_*.
-- Esperado: ningún caso con "(mal)".
DO $$
DECLARE
  r text := '';
  s uuid := gen_random_uuid();  -- socio ficticio
  ad uuid := gen_random_uuid(); -- admin ficticio
  nm uuid := gen_random_uuid(); -- nominista ficticio, asignado sólo a la empresa A
  ca uuid := gen_random_uuid(); -- cliente de la empresa A (solicita y aprueba)
  cb uuid := gen_random_uuid(); -- cliente de la empresa B (sólo solicita)
  ea uuid; eb uuid; na uuid; nb uuid; empb uuid; sol uuid; calc uuid;
  n integer; v text;
BEGIN
  -- ── Datos ficticios (como postgres) ─────────────────────────────────────
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (s, 'authenticated', 'authenticated', 'socio.prueba@example.invalid'),
    (ad, 'authenticated', 'authenticated', 'admin.prueba@example.invalid'),
    (nm, 'authenticated', 'authenticated', 'nominista.prueba@example.invalid'),
    (ca, 'authenticated', 'authenticated', 'cliente.a.prueba@example.invalid'),
    (cb, 'authenticated', 'authenticated', 'cliente.b.prueba@example.invalid');
  INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES
    (s, 'SOCIO DE PRUEBA', 'socio.prueba@example.invalid', 'socio'),
    (ad, 'ADMIN DE PRUEBA', 'admin.prueba@example.invalid', 'admin'),
    (nm, 'NOMINISTA DE PRUEBA', 'nominista.prueba@example.invalid', 'nominista'),
    (ca, 'CLIENTE A DE PRUEBA', 'cliente.a.prueba@example.invalid', 'cliente'),
    (cb, 'CLIENTE B DE PRUEBA', 'cliente.b.prueba@example.invalid', 'cliente');
  INSERT INTO public.nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA A DE PRUEBA', 'ZZA010101AB1', 'Prueba A') RETURNING id INTO ea;
  INSERT INTO public.nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA B DE PRUEBA', 'ZZB010101AB1', 'Prueba B') RETURNING id INTO eb;
  INSERT INTO public.nom_empresa_usuarios (empresa_id, user_id, puede_solicitar, puede_aprobar) VALUES
    (ea, ca, true, true), (eb, cb, true, false), (ea, nm, false, false);
  INSERT INTO public.nom_nominas (empresa_id, nombre, periodicidad) VALUES (ea, 'Quincenal', 'quincenal') RETURNING id INTO na;
  INSERT INTO public.nom_nominas (empresa_id, nombre, periodicidad, tipo) VALUES (eb, 'Asimilados', 'mensual', 'asimilados') RETURNING id INTO nb;
  INSERT INTO public.nom_empleados (empresa_id, nomina_id, numero_empleado, nombre) VALUES (ea, na, 'P001', 'EMPLEADO A');
  INSERT INTO public.nom_empleados (empresa_id, nomina_id, numero_empleado, nombre) VALUES (eb, nb, 'P001', 'EMPLEADO B') RETURNING id INTO empb;

  -- ══ CLIENTE A: no ve otra empresa ══════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ca, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := r || 'CLIENTE A → ';
  SELECT count(*) INTO n FROM public.nom_empresas WHERE id = eb;
  r := r || CASE WHEN n = 0 THEN 'no ve la empresa B: bien; ' ELSE 've la empresa B (mal); ' END;
  SELECT count(*) INTO n FROM public.nom_empleados WHERE empresa_id = eb;
  r := r || CASE WHEN n = 0 THEN 'no ve empleados de B: bien; ' ELSE 've empleados de B (mal); ' END;
  SELECT count(*) INTO n FROM public.nom_empleados WHERE empresa_id = ea;
  r := r || CASE WHEN n = 1 THEN 've su padrón: bien; ' ELSE 'no ve su padrón (mal); ' END;
  BEGIN INSERT INTO public.nom_solicitudes (empresa_id, tipo) VALUES (eb, 'alta'); r := r || 'solicitud en B: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'solicitud en B: rechazada; '; END;
  INSERT INTO public.nom_solicitudes (empresa_id, nomina_id, tipo, estado, datos)
  VALUES (ea, na, 'otra', 'recibida', '{"descripcion": "Constancia de prueba"}') RETURNING id INTO sol;
  r := r || 'solicitud en A: enviada; ';
  BEGIN UPDATE public.nom_solicitudes SET estado = 'en_calculo' WHERE id = sol; r := r || 'atender su solicitud: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN r := r || 'atender su solicitud: rechazado; '; END;
  BEGIN DELETE FROM public.nom_empleados WHERE empresa_id = ea; r := r || 'borrar: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'borrar: rechazado; '; END;
  RESET ROLE;

  -- ══ NOMINISTA: sólo su empresa asignada; no configura ni aprueba ═══════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := r || '| NOMINISTA → ';
  SELECT count(*) INTO n FROM public.nom_empresas WHERE id = eb;
  r := r || CASE WHEN n = 0 THEN 'no ve la empresa no asignada: bien; ' ELSE 've la empresa no asignada (mal); ' END;
  UPDATE public.nom_empleados SET puesto = 'X' WHERE id = empb;
  GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n = 0 THEN 'operar empresa no asignada: sin efecto; ' ELSE 'operar empresa no asignada: CAMBIÓ (mal); ' END;
  UPDATE public.nom_nominas SET nombre = 'CAMBIO' WHERE id = na;
  SELECT nombre INTO v FROM public.nom_nominas WHERE id = na;
  r := r || CASE WHEN v = 'Quincenal' THEN 'cambiar nombre de nómina: queda propuesto, no se aplica; ' ELSE 'cambiar nombre de nómina: SE APLICÓ (mal); ' END;
  UPDATE public.nom_nominas SET nombre = 'CAMBIO' WHERE id = nb;
  GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n = 0 THEN 'nómina de empresa no asignada: sin efecto; ' ELSE 'nómina de empresa no asignada: CAMBIÓ (mal); ' END;
  BEGIN UPDATE public.nom_solicitudes SET estado = 'falta_informacion' WHERE id = sol; r := r || 'regresar sin nota: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'regresar sin nota: rechazado; '; END;
  UPDATE public.nom_solicitudes SET estado = 'en_calculo' WHERE id = sol;
  SELECT atendida_por::text INTO v FROM public.nom_solicitudes WHERE id = sol;
  r := r || CASE WHEN v = nm::text THEN 'tomar (sella quién): sí; ' ELSE 'tomar: NO selló (mal); ' END;
  INSERT INTO public.nom_calculos (empresa_id, nomina_id, periodo_desde, periodo_hasta, totales, estado)
  VALUES (ea, na, '2099-01-01', '2099-01-15', '{"neto": 1}', 'pendiente_aprobacion') RETURNING id INTO calc;
  BEGIN UPDATE public.nom_calculos SET estado = 'aprobado' WHERE id = calc; r := r || 'aprobar: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'aprobar: rechazado; '; END;
  RESET ROLE;

  -- ══ ADMIN: ve todo y opera; configuración en lectura ═══════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := r || '| ADMIN → ';
  SELECT count(*) INTO n FROM public.nom_empresas WHERE id IN (ea, eb);
  r := r || CASE WHEN n = 2 THEN 've todas: sí; ' ELSE 'no ve todas (mal); ' END;
  INSERT INTO public.nom_empresas (razon_social, rfc, nombre_corto) VALUES ('X', 'ZZC010101AB1', 'X');
  r := r || 'crear empresa: sí; ';
  INSERT INTO public.nom_parametros (anio, vigente_desde, clave, valor) VALUES (2099, '2099-01-01', 'prueba', '1');
  r := r || 'agregar parámetro: sí; ';
  UPDATE public.nom_empleados SET puesto = 'Gerente' WHERE id = empb;
  GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n = 1 THEN 'operar cualquier empresa: sí; ' ELSE 'operar: NO (mal); ' END;
  RESET ROLE;

  -- ══ CLIENTE B: no aprueba (sin puede_aprobar y de otra empresa) ════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', cb, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := r || '| CLIENTE B → ';
  BEGIN PERFORM public.nom_responder_calculo(calc, true); r := r || 'aprobar cálculo de A: ACEPTÓ (mal); ';
  EXCEPTION WHEN no_data_found OR insufficient_privilege THEN r := r || 'aprobar cálculo de A: rechazado; '; END;
  RESET ROLE;

  -- ══ CLIENTE A: aprueba ═════════════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ca, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := r || '| CLIENTE A APRUEBA → ';
  PERFORM public.nom_responder_calculo(calc, true);
  SELECT aprobado_por::text INTO v FROM public.nom_calculos WHERE id = calc;
  r := r || CASE WHEN v = ca::text THEN 'sellado por el servidor: sí; ' ELSE 'sello incorrecto (mal); ' END;
  RESET ROLE;
  SELECT count(*) INTO n FROM public.nom_bitacora WHERE registro_id IN (sol, calc);
  r := r || CASE WHEN n >= 4 THEN 'bitácora: ' || n || ' renglones' ELSE 'bitácora: faltan renglones (mal)' END;

  RAISE EXCEPTION 'RESULTADO (se revierte todo): %', r;
END $$;
