-- Prueba de edición de datos de la empresa, cambios propuestos, notificaciones, configuración y cuentas.
-- NO deja datos: todo es ficticio y al final se lanza una excepción con el resultado, lo que revierte todo.
-- Correr en el SQL Editor del proyecto kngbofxkcmuobhdsghrj (como postgres), ya aplicada la migración
-- 20261218120000_nom_edicion. Esperado: ningún caso con "(mal)".
DO $$
DECLARE
  r text := '';
  ad uuid := gen_random_uuid(); -- admin ficticio
  so uuid := gen_random_uuid(); -- socio ficticio
  nm uuid := gen_random_uuid(); -- nominista asignado a la empresa A
  nb uuid := gen_random_uuid(); -- nominista asignado sólo a la empresa B
  ca uuid := gen_random_uuid(); -- cliente de la empresa A
  sueltos uuid := gen_random_uuid(); -- cuenta de Auth sin perfil (para probar la vista de control)
  ea uuid; eb uuid; rp uuid; cambio uuid; n integer; v text;
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (ad, 'authenticated', 'authenticated', 'admin.edicion@example.invalid'),
    (so, 'authenticated', 'authenticated', 'socio.edicion@example.invalid'),
    (nm, 'authenticated', 'authenticated', 'nominista.a.edicion@example.invalid'),
    (nb, 'authenticated', 'authenticated', 'nominista.b.edicion@example.invalid'),
    (ca, 'authenticated', 'authenticated', 'cliente.edicion@example.invalid');
  -- El correo del perfil sale de Auth aunque se escriba otro.
  INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES
    (ad, 'ADMIN DE PRUEBA', 'otro@example.invalid', 'admin'),
    (so, 'SOCIO DE PRUEBA', 'socio.edicion@example.invalid', 'socio'),
    (nm, 'NOMINISTA A', 'nominista.a.edicion@example.invalid', 'nominista'),
    (nb, 'NOMINISTA B', 'nominista.b.edicion@example.invalid', 'nominista'),
    (ca, 'CLIENTE A', 'cliente.edicion@example.invalid', 'cliente');
  SELECT correo INTO v FROM public.nom_perfiles WHERE user_id = ad;
  r := r || CASE WHEN v = 'admin.edicion@example.invalid' THEN 'correo tomado de Auth: sí; ' ELSE 'correo tomado de Auth: NO (mal); ' END;
  SELECT count(*) INTO n FROM public.nom_control_cuentas;
  r := r || CASE WHEN n = 0 THEN 'control de cuentas vacío: sí; ' ELSE 'control de cuentas: ' || n || ' (mal); ' END;

  INSERT INTO public.nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA EDICION A', 'ZZE010101AB1', 'Edición A') RETURNING id INTO ea;
  INSERT INTO public.nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA EDICION B', 'ZZF010101AB1', 'Edición B') RETURNING id INTO eb;
  INSERT INTO public.nom_empresa_usuarios (empresa_id, user_id, puede_solicitar, puede_aprobar) VALUES
    (ea, nm, false, false), (eb, nb, false, false), (ea, ca, true, true);
  INSERT INTO public.nom_registros_patronales (empresa_id, registro_patronal, estado) VALUES (ea, 'E1234567890', 'Nuevo León') RETURNING id INTO rp;

  -- ══ NOMINISTA A: llena un campo vacío (se aplica) y cambia uno con valor (queda pendiente) ══
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.nom_registros_patronales SET prima_riesgo = 0.54355 WHERE id = rp;
  SELECT prima_riesgo::text INTO v FROM public.nom_registros_patronales WHERE id = rp;
  r := r || CASE WHEN v = '0.54355' THEN 'nominista llena campo vacío: se aplica; ' ELSE 'nominista llena campo vacío: NO (mal); ' END;
  UPDATE public.nom_registros_patronales SET estado = 'Coahuila' WHERE id = rp;
  SELECT estado INTO v FROM public.nom_registros_patronales WHERE id = rp;
  r := r || CASE WHEN v = 'Nuevo León' THEN 'nominista cambia campo con valor: no se aplica; ' ELSE 'nominista cambia campo con valor: SE APLICÓ (mal); ' END;
  SELECT id INTO cambio FROM public.nom_cambios_propuestos WHERE registro_id = rp AND campo = 'estado' AND estado = 'pendiente';
  r := r || CASE WHEN cambio IS NOT NULL THEN 'queda pendiente: sí; ' ELSE 'queda pendiente: NO (mal); ' END;
  BEGIN PERFORM public.nom_resolver_cambio(cambio, true); r := r || 'nominista se aprueba solo: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'nominista se aprueba solo: rechazado; '; END;
  RESET ROLE;

  -- ══ NOMINISTA B: no propone nada en la empresa A ════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nb, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.nom_registros_patronales SET estado = 'Jalisco' WHERE id = rp;
  UPDATE public.nom_empresas SET domicilio_imss = 'Calle Ajena 1' WHERE id = ea;
  SELECT count(*) INTO n FROM public.nom_cambios_propuestos;
  r := r || CASE WHEN n = 0 THEN 'nominista de otra empresa no ve ni propone: bien; ' ELSE 'nominista de otra empresa ve/propone (mal); ' END;
  RESET ROLE;
  SELECT count(*) INTO n FROM public.nom_cambios_propuestos WHERE empresa_id = ea;
  r := r || CASE WHEN n = 1 THEN 'sólo hay la propuesta del nominista A: sí; ' ELSE 'propuestas en A: ' || n || ' (mal); ' END;

  -- ══ CLIENTE: no ve cambios ni notificaciones ni edita la empresa ═══════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ca, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.nom_cambios_propuestos;
  r := r || CASE WHEN n = 0 THEN 'cliente no ve cambios: bien; ' ELSE 'cliente ve cambios (mal); ' END;
  SELECT count(*) INTO n FROM public.nom_notificaciones;
  r := r || CASE WHEN n = 0 THEN 'cliente no ve notificaciones: bien; ' ELSE 'cliente ve notificaciones (mal); ' END;
  UPDATE public.nom_empresas SET domicilio_imss = 'Calle Cliente 1' WHERE id = ea;
  GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n = 0 THEN 'cliente no edita la empresa: bien; ' ELSE 'cliente edita la empresa (mal); ' END;
  BEGIN PERFORM 1 FROM public.nom_control_cuentas; r := r || 'cliente ve control de cuentas: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'cliente ve control de cuentas: rechazado; '; END;
  RESET ROLE;
  SELECT count(*) INTO n FROM public.nom_notificaciones WHERE usuario_id = ca;
  r := r || CASE WHEN n = 0 THEN 'ningún aviso a clientes: bien; ' ELSE 'avisos a clientes (mal); ' END;

  -- ══ ADMIN: rechazo exige motivo; aprueba (se aplica y avisa); edita configuración ══
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.nom_resolver_cambio(cambio, false, '  '); r := r || 'rechazar sin motivo: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'rechazar sin motivo: rechazado; '; END;
  PERFORM public.nom_resolver_cambio(cambio, true);
  SELECT estado INTO v FROM public.nom_registros_patronales WHERE id = rp;
  r := r || CASE WHEN v = 'Coahuila' THEN 'admin aprueba: se aplica; ' ELSE 'admin aprueba: NO se aplicó (mal); ' END;
  UPDATE public.nom_empresas SET domicilio_imss = 'Av. Ficticia 100' WHERE id = ea;
  SELECT domicilio_imss INTO v FROM public.nom_empresas WHERE id = ea;
  r := r || CASE WHEN v = 'Av. Ficticia 100' THEN 'admin edita configuración: sí; ' ELSE 'admin edita configuración: NO (mal); ' END;
  BEGIN UPDATE public.nom_perfiles SET activo = false WHERE user_id = nb; r := r || 'desactivar sin la pantalla Usuarios: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'desactivar sin la pantalla Usuarios: rechazado; '; END;
  BEGIN UPDATE public.nom_perfiles SET rol = 'socio' WHERE user_id = ad; r := r || 'cambiar su propio rol: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'cambiar su propio rol: rechazado; '; END;
  BEGIN INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES (sueltos, 'X', 'x@example.invalid', 'cliente');
    r := r || 'crear perfil desde la app: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege OR foreign_key_violation THEN r := r || 'crear perfil desde la app: rechazado; '; END;
  RESET ROLE;
  SELECT count(*) INTO n FROM public.nom_notificaciones WHERE cambio_id = cambio AND tipo = 'cambio_aprobado' AND usuario_id IN (so, nm);
  r := r || CASE WHEN n = 2 THEN 'aprobación avisa a socio y nominista: sí; ' ELSE 'avisos de aprobación: ' || n || ' (mal); ' END;
  SELECT count(*) INTO n FROM public.nom_notificaciones WHERE usuario_id = nb AND empresa_id = ea;
  r := r || CASE WHEN n = 0 THEN 'sin avisos al nominista de otra empresa: bien; ' ELSE 'avisos al nominista de otra empresa (mal); ' END;
  SELECT count(*) INTO n FROM public.nom_bitacora WHERE registro_id = rp AND accion IN ('cambio_aplicado', 'cambio_propuesto');
  r := r || CASE WHEN n >= 3 THEN 'bitácora de cambios: ' || n || ' renglones; ' ELSE 'bitácora de cambios incompleta (mal); ' END;

  -- ══ Notificaciones: marcar como leídas ═════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  PERFORM public.nom_marcar_leidas();
  SELECT count(*) INTO n FROM public.nom_notificaciones WHERE leida_at IS NULL;
  r := r || CASE WHEN n = 0 THEN 'marcar leídas: sí; ' ELSE 'marcar leídas: NO (mal); ' END;
  RESET ROLE;

  -- ══ Cuentas: el correo sigue a Auth; la vista detecta lo que no cuadra ══
  PERFORM set_config('request.jwt.claims', '', true); -- como postgres, sin sesión
  UPDATE auth.users SET email = 'cliente.nuevo.edicion@example.invalid' WHERE id = ca;
  SELECT correo INTO v FROM public.nom_perfiles WHERE user_id = ca;
  r := r || CASE WHEN v = 'cliente.nuevo.edicion@example.invalid' THEN 'correo sigue a Auth: sí; ' ELSE 'correo sigue a Auth: NO (mal); ' END;
  BEGIN INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES (gen_random_uuid(), 'X', 'x@example.invalid', 'cliente');
    r := r || 'perfil sin cuenta en Auth: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation OR foreign_key_violation THEN r := r || 'perfil sin cuenta en Auth: rechazado; '; END;
  INSERT INTO auth.users (id, aud, role, email) VALUES (sueltos, 'authenticated', 'authenticated', 'suelta.edicion@example.invalid');
  SELECT count(*) INTO n FROM public.nom_control_cuentas WHERE user_id = sueltos AND problema = 'cuenta sin perfil';
  r := r || CASE WHEN n = 1 THEN 'la vista detecta una cuenta sin perfil: sí' ELSE 'la vista no detecta la cuenta sin perfil (mal)' END;

  RAISE EXCEPTION 'RESULTADO (se revierte todo): %', r;
END $$;
