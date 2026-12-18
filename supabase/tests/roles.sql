-- Prueba de la seguridad de roles: sólo un socio crea, cambia de rol, desactiva o reactiva a un socio o a un
-- admin, y sólo un socio asigna esos roles; el admin maneja sólo noministas y clientes.
-- NO deja datos: todo es ficticio y al final se lanza una excepción con el resultado, lo que revierte todo.
-- Correr en el SQL Editor del proyecto kngbofxkcmuobhdsghrj (como postgres), ya aplicada la migración
-- 20261219120000_nom_roles. Esperado: ningún caso con "(mal)".
DO $$
DECLARE
  r text := '';
  so uuid := gen_random_uuid(); -- socio
  s2 uuid := gen_random_uuid(); -- otro socio
  ad uuid := gen_random_uuid(); -- admin
  a2 uuid := gen_random_uuid(); -- otro admin
  nm uuid := gen_random_uuid(); -- nominista
  n1 uuid := gen_random_uuid(); -- cuentas nuevas (sin perfil todavía)
  n2 uuid := gen_random_uuid();
  n3 uuid := gen_random_uuid();
  n4 uuid := gen_random_uuid();
  v text; b boolean;
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (so, 'authenticated', 'authenticated', 'socio.roles@example.invalid'),
    (s2, 'authenticated', 'authenticated', 'socio2.roles@example.invalid'),
    (ad, 'authenticated', 'authenticated', 'admin.roles@example.invalid'),
    (a2, 'authenticated', 'authenticated', 'admin2.roles@example.invalid'),
    (nm, 'authenticated', 'authenticated', 'nominista.roles@example.invalid'),
    (n1, 'authenticated', 'authenticated', 'nuevo1.roles@example.invalid'),
    (n2, 'authenticated', 'authenticated', 'nuevo2.roles@example.invalid'),
    (n3, 'authenticated', 'authenticated', 'nuevo3.roles@example.invalid'),
    (n4, 'authenticated', 'authenticated', 'nuevo4.roles@example.invalid');
  -- Sin sesión ni actor: el sistema (p. ej. la primera cuenta de socio).
  PERFORM set_config('request.jwt.claims', '', true);
  INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol) VALUES
    (so, 'SOCIO ROLES', 'x@example.invalid', 'socio'), (s2, 'SOCIO DOS', 'x@example.invalid', 'socio'),
    (ad, 'ADMIN ROLES', 'x@example.invalid', 'admin'), (a2, 'ADMIN DOS', 'x@example.invalid', 'admin'),
    (nm, 'NOMINISTA ROLES', 'x@example.invalid', 'nominista');

  -- ══ ADMIN por la Edge Function (service role con actor = admin) ═══════════
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'crear', n1, 'NUEVO SOCIO', 'socio'); r := r || 'admin crea socio: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin crea socio: rechazado; '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'crear', n1, 'NUEVO ADMIN', 'admin'); r := r || 'admin crea admin: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin crea admin: rechazado; '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'crear', n1, 'NUEVO NOMINISTA', 'nominista'); r := r || 'admin crea nominista: sí; ';
  EXCEPTION WHEN others THEN r := r || 'admin crea nominista: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'crear', n2, 'NUEVO CLIENTE', 'cliente'); r := r || 'admin crea cliente: sí; ';
  EXCEPTION WHEN others THEN r := r || 'admin crea cliente: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'desactivar', s2); r := r || 'admin desactiva socio: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin desactiva socio: rechazado; '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'desactivar', a2); r := r || 'admin desactiva admin: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin desactiva admin: rechazado; '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'desactivar', nm); r := r || 'admin desactiva nominista: sí; ';
  EXCEPTION WHEN others THEN r := r || 'admin desactiva nominista: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'reactivar', nm); r := r || 'admin reactiva nominista: sí; ';
  EXCEPTION WHEN others THEN r := r || 'admin reactiva nominista: NO (mal: ' || SQLERRM || '); '; END;
  SELECT activo INTO b FROM public.nom_perfiles WHERE user_id = s2;
  r := r || CASE WHEN b THEN 'el socio sigue activo: sí; ' ELSE 'el socio sigue activo: NO (mal); ' END;
  BEGIN PERFORM public.nom_gestionar_perfil(nm, 'crear', n3, 'X', 'cliente'); r := r || 'nominista crea personas: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'nominista crea personas: rechazado; '; END;

  -- ══ ADMIN con su sesión (pantalla Usuarios): cambios de rol ══════════════
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  b := public.nom_puede_gestionar(NULL, 'socio');
  r := r || CASE WHEN NOT b THEN 'admin «puede crear socio»: no; ' ELSE 'admin «puede crear socio»: SÍ (mal); ' END;
  b := public.nom_puede_gestionar('nominista', 'cliente');
  r := r || CASE WHEN b THEN 'admin «puede pasar nominista a cliente»: sí; ' ELSE 'admin «puede pasar nominista a cliente»: NO (mal); ' END;
  BEGIN UPDATE public.nom_perfiles SET rol = 'admin' WHERE user_id = nm; r := r || 'admin promueve a admin: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin promueve a admin: rechazado; '; END;
  BEGIN UPDATE public.nom_perfiles SET rol = 'socio' WHERE user_id = nm; r := r || 'admin promueve a socio: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin promueve a socio: rechazado; '; END;
  BEGIN UPDATE public.nom_perfiles SET rol = 'nominista' WHERE user_id = s2; r := r || 'admin cambia rol de un socio: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin cambia rol de un socio: rechazado; '; END;
  BEGIN UPDATE public.nom_perfiles SET rol = 'cliente' WHERE user_id = a2; r := r || 'admin cambia rol de otro admin: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'admin cambia rol de otro admin: rechazado; '; END;
  BEGIN UPDATE public.nom_perfiles SET rol = 'cliente' WHERE user_id = nm; r := r || 'admin pasa nominista a cliente: sí; ';
  EXCEPTION WHEN others THEN r := r || 'admin pasa nominista a cliente: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(ad, 'crear', n3, 'X', 'cliente'); r := r || 'la app llama la función de la Edge Function: ACEPTÓ (mal); ';
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'la app llama la función de la Edge Function: rechazado; '; END;
  RESET ROLE;

  -- ══ SOCIO: todo ═════════════════════════════════════════════════════════
  PERFORM set_config('request.jwt.claims', '', true);
  BEGIN PERFORM public.nom_gestionar_perfil(so, 'crear', n3, 'NUEVO SOCIO', 'socio'); r := r || 'socio crea socio: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio crea socio: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(so, 'crear', n4, 'NUEVO ADMIN', 'admin'); r := r || 'socio crea admin: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio crea admin: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(so, 'desactivar', s2); PERFORM public.nom_gestionar_perfil(so, 'reactivar', s2);
    r := r || 'socio desactiva y reactiva a un socio: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio desactiva y reactiva a un socio: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(so, 'desactivar', a2); r := r || 'socio desactiva admin: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio desactiva admin: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN PERFORM public.nom_gestionar_perfil(so, 'desactivar', so); r := r || 'socio se desactiva a sí mismo: ACEPTÓ (mal); ';
  EXCEPTION WHEN check_violation THEN r := r || 'socio se desactiva a sí mismo: rechazado; '; END;
  SELECT usuario_id::text INTO v FROM public.nom_bitacora WHERE registro_id = a2 AND accion = 'cambio_usuario' ORDER BY created_at DESC LIMIT 1;
  r := r || CASE WHEN v = so::text THEN 'bitácora anota al socio: sí; ' ELSE 'bitácora anota al socio: NO (mal); ' END;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', so, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN UPDATE public.nom_perfiles SET rol = 'admin' WHERE user_id = nm; r := r || 'socio promueve a admin: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio promueve a admin: NO (mal: ' || SQLERRM || '); '; END;
  BEGIN UPDATE public.nom_perfiles SET rol = 'socio' WHERE user_id = nm; r := r || 'socio promueve a socio: sí; ';
  EXCEPTION WHEN others THEN r := r || 'socio promueve a socio: NO (mal: ' || SQLERRM || '); '; END;
  SELECT rol::text INTO v FROM public.nom_perfiles WHERE user_id = nm;
  r := r || CASE WHEN v = 'socio' THEN 'rol final socio: sí; ' ELSE 'rol final: ' || coalesce(v, '—') || ' (mal); ' END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);

  RAISE EXCEPTION 'RESULTADO (se revierte todo): %', r;
END $$;
