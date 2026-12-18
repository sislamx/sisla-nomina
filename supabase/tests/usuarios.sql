-- Prueba de los ajustes de Usuarios: corregir el nombre sigue la regla de roles y queda en la bitácora con
-- valor anterior y nuevo. NO deja datos: al final se lanza una excepción con el resultado, lo que revierte todo.
-- Correr en el SQL Editor del proyecto kngbofxkcmuobhdsghrj (como postgres), ya aplicada la migración
-- 20261220120000_nom_usuarios_ajustes. Esperado: ningún caso con "(mal)".
DO $$
DECLARE
  r text := '';
  so uuid := gen_random_uuid(); s2 uuid := gen_random_uuid();
  ad uuid := gen_random_uuid(); a2 uuid := gen_random_uuid();
  nm uuid := gen_random_uuid();
  v text; d jsonb;
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (so, 'authenticated', 'authenticated', 'socio.usuarios@example.invalid'),
    (s2, 'authenticated', 'authenticated', 'socio2.usuarios@example.invalid'),
    (ad, 'authenticated', 'authenticated', 'admin.usuarios@example.invalid'),
    (a2, 'authenticated', 'authenticated', 'admin2.usuarios@example.invalid'),
    (nm, 'authenticated', 'authenticated', 'nominista.usuarios@example.invalid');
  PERFORM set_config('request.jwt.claims', '', true);
  INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES
    (so, 'SOCIO USUARIOS', 'x@example.invalid', 'socio'), (s2, 'SOCIO DOS', 'x@example.invalid', 'socio'),
    (ad, 'ADMIN USUARIOS', 'x@example.invalid', 'admin'), (a2, 'ADMIN DOS', 'x@example.invalid', 'admin'),
    (nm, 'NOMINISTA MAL ESCRITO', 'x@example.invalid', 'nominista');

  -- ══ ADMIN ═══════════════════════════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN UPDATE public.nom_perfiles SET nombre = 'OTRO NOMBRE' WHERE user_id = s2; r := r || 'admin renombra socio: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin renombra socio: rechazado; '; END;
  BEGIN UPDATE public.nom_perfiles SET nombre = 'OTRO NOMBRE' WHERE user_id = a2; r := r || 'admin renombra otro admin: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin renombra otro admin: rechazado; '; END;
  BEGIN UPDATE public.nom_perfiles SET nombre = 'NOMINISTA BIEN ESCRITO' WHERE user_id = nm; r := r || 'admin renombra nominista: sí; ';
  EXCEPTION WHEN others THEN r := r || 'admin renombra nominista: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN UPDATE public.nom_perfiles SET nombre = 'ADMIN CORREGIDO' WHERE user_id = ad; r := r || 'admin corrige su propio nombre: sí; ';
  EXCEPTION WHEN others THEN r := r || 'admin corrige su propio nombre: NO (mal: ' || SQLERRM || '); '; END;
  RESET ROLE;
  SELECT nombre INTO v FROM public.nom_perfiles WHERE user_id = s2;
  r := r || CASE WHEN v = 'SOCIO DOS' THEN 'el socio conserva su nombre: sí; ' ELSE 'el socio conserva su nombre: NO (mal); ' END;
  SELECT detalle, usuario_id::text INTO d, v FROM public.nom_bitacora WHERE registro_id = nm AND accion = 'cambio_usuario' ORDER BY created_at DESC LIMIT 1;
  r := r || CASE WHEN d->'nombre'->>'anterior' = 'NOMINISTA MAL ESCRITO' AND d->'nombre'->>'nuevo' = 'NOMINISTA BIEN ESCRITO' AND v = ad::text
                 THEN 'bitácora con anterior, nuevo y quién: sí; ' ELSE 'bitácora con anterior, nuevo y quién: NO (mal); ' END;

  -- ══ SOCIO ═══════════════════════════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', so, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN UPDATE public.nom_perfiles SET nombre = 'ADMIN DOS CORREGIDO' WHERE user_id = a2; r := r || 'socio renombra admin: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio renombra admin: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN UPDATE public.nom_perfiles SET nombre = 'SOCIO DOS CORREGIDO' WHERE user_id = s2; r := r || 'socio renombra socio: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio renombra socio: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN UPDATE public.nom_perfiles SET nombre = '   ' WHERE user_id = nm; r := r || 'nombre en blanco: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'nombre en blanco: rechazado; '; END;
  RESET ROLE;

  -- ══ NOMINISTA: no edita a nadie (RLS) ═══════════════════════════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', nm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.nom_perfiles SET nombre = 'HACKEADO' WHERE user_id = so;
  RESET ROLE;
  SELECT nombre INTO v FROM public.nom_perfiles WHERE user_id = so;
  r := r || CASE WHEN v = 'SOCIO USUARIOS' THEN 'nominista no renombra: sí; ' ELSE 'nominista no renombra: NO (mal); ' END;
  PERFORM set_config('request.jwt.claims', '', true);

  RAISE EXCEPTION 'RESULTADO (se revierte todo): %', r;
END $$;
