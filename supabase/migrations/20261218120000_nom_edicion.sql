-- Nómina · Edición y ajustes (migración nueva; las de la etapa 1 ya están aplicadas y no se editan).
--
-- 1. Configuración: socio y admin editan igual (antes, sólo el socio). El cliente nunca.
-- 2. Datos de la empresa (empresa, registros patronales, nóminas, vigencias y documentos):
--    · socio o admin: el cambio se aplica de inmediato;
--    · nominista asignado: si el campo está vacío, lo llena y se aplica; si ya tiene valor, el cambio queda
--      PROPUESTO en nom_cambios_propuestos y no se aplica hasta que un socio o admin lo apruebe (lo aplica el
--      servidor con nom_resolver_cambio; nadie lo aplica a mano). La regla vive aquí, en la base.
-- 3. Avisos internos (nom_notificaciones) a socios, admins y al nominista asignado, nunca a clientes; todo
--    queda también en nom_bitacora con valor anterior y nuevo, quién y cuándo.
-- 4. Parámetros: una fila nueva por vigencia; una fila existente nunca se reescribe.
-- 5. Usuarios: las personas se crean SÓLO con la Edge Function gestionar-usuario (service role), que crea la
--    cuenta en Auth y su perfil juntos con el mismo UUID; nunca se captura un UUID a mano. El correo del perfil
--    se toma SIEMPRE de auth.users (al crearlo y cuando cambie en Auth) y es único sin distinguir mayúsculas.
--    Nunca se borra una cuenta: desactivar = perfil.activo=false + bloqueo (ban) en Auth, por la misma Edge
--    Function; reactivar lo revierte. Socio y admin cambian nombre y rol y asignan empresas. Nadie cambia su
--    propio rol ni se desactiva a sí mismo. Vista nom_control_cuentas (socio/admin): debe salir vacía.

-- ══ Tipos y tablas nuevas ════════════════════════════════════════════════
CREATE TYPE public.nom_estado_cambio AS ENUM ('pendiente', 'aprobado', 'rechazado');

-- Tablas cuyos datos siguen la regla de cambios propuestos.
CREATE FUNCTION private.nom_tabla_empresa(_tabla text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT _tabla IN ('nom_empresas', 'nom_registros_patronales', 'nom_nominas', 'nom_empresa_vigencias', 'nom_empresa_documentos'); $$;
REVOKE EXECUTE ON FUNCTION private.nom_tabla_empresa(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_tabla_empresa(text) TO authenticated, service_role;

CREATE TABLE public.nom_cambios_propuestos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  tabla text NOT NULL CHECK (private.nom_tabla_empresa(tabla)),
  registro_id uuid NOT NULL,
  campo text NOT NULL CHECK (campo ~ '^[a-z0-9_]+$' AND campo NOT IN ('id', 'empresa_id', 'created_at', 'updated_at')),
  valor_anterior jsonb,
  valor_propuesto jsonb,
  propuesto_por uuid NOT NULL REFERENCES public.nom_perfiles (user_id),
  propuesto_at timestamptz NOT NULL DEFAULT now(),
  estado public.nom_estado_cambio NOT NULL DEFAULT 'pendiente',
  motivo_rechazo text,
  resuelto_por uuid REFERENCES public.nom_perfiles (user_id),
  resuelto_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nom_cambios_resuelto CHECK ((estado = 'pendiente') = (resuelto_at IS NULL AND resuelto_por IS NULL)),
  CONSTRAINT nom_cambios_motivo CHECK (estado <> 'rechazado' OR btrim(coalesce(motivo_rechazo, '')) <> '')
);
-- Un solo cambio pendiente por campo.
CREATE UNIQUE INDEX nom_cambios_un_pendiente ON public.nom_cambios_propuestos (tabla, registro_id, campo) WHERE estado = 'pendiente';
CREATE INDEX nom_cambios_empresa ON public.nom_cambios_propuestos (empresa_id, estado);

CREATE TABLE public.nom_notificaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES public.nom_perfiles (user_id), -- destinatario (sólo personal de SISLA)
  empresa_id uuid REFERENCES public.nom_empresas (id),
  tipo text NOT NULL CHECK (tipo IN ('cambio_aplicado', 'cambio_propuesto', 'cambio_aprobado', 'cambio_rechazado')),
  titulo text NOT NULL,
  detalle jsonb NOT NULL DEFAULT '{}',
  tabla text,
  registro_id uuid,
  cambio_id uuid REFERENCES public.nom_cambios_propuestos (id),
  actor_id uuid, -- quién lo provocó
  leida_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nom_notificaciones_usuario ON public.nom_notificaciones (usuario_id, created_at DESC);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nom_cambios_propuestos', 'nom_notificaciones']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated, service_role', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.nom_no_borrar()',
                   t || '_no_borrar', t);
  END LOOP;
END $$;
CREATE TRIGGER nom_cambios_propuestos_updated_at BEFORE UPDATE ON public.nom_cambios_propuestos
  FOR EACH ROW EXECUTE FUNCTION private.nom_set_updated_at();

-- ══ Notificaciones ═══════════════════════════════════════════════════════
-- Destinatarios: socios y admins activos, y los noministas asignados (activos) a la empresa. Nunca clientes.
-- No se avisa a quien provocó el cambio.
CREATE FUNCTION private.nom_notificar(_empresa uuid, _tipo text, _titulo text, _detalle jsonb, _tabla text,
                                      _registro uuid, _cambio uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO public.nom_notificaciones (usuario_id, empresa_id, tipo, titulo, detalle, tabla, registro_id, cambio_id, actor_id)
  SELECT p.user_id, _empresa, _tipo, _titulo, coalesce(_detalle, '{}'), _tabla, _registro, _cambio, auth.uid()
    FROM public.nom_perfiles p
   WHERE p.activo
     AND p.user_id IS DISTINCT FROM auth.uid()
     AND (p.rol IN ('socio', 'admin')
          OR (p.rol = 'nominista' AND EXISTS (
                SELECT 1 FROM public.nom_empresa_usuarios eu
                 WHERE eu.user_id = p.user_id AND eu.empresa_id = _empresa AND eu.activo)));
$$;
REVOKE EXECUTE ON FUNCTION private.nom_notificar(uuid, text, text, jsonb, text, uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.nom_etiqueta_tabla(_tabla text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE _tabla
    WHEN 'nom_empresas' THEN 'Datos generales'
    WHEN 'nom_registros_patronales' THEN 'Registro patronal'
    WHEN 'nom_nominas' THEN 'Nómina'
    WHEN 'nom_empresa_vigencias' THEN 'Vigencia'
    WHEN 'nom_empresa_documentos' THEN 'Documento'
    ELSE _tabla END;
$$;

CREATE FUNCTION private.nom_nombre_empresa(_empresa uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce((SELECT e.nombre_corto FROM public.nom_empresas e WHERE e.id = _empresa), 'Empresa'); $$;
REVOKE EXECUTE ON FUNCTION private.nom_nombre_empresa(uuid) FROM PUBLIC, anon, authenticated;

-- Vacío: NULL o texto en blanco.
CREATE FUNCTION private.nom_vacio(_v jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT _v IS NULL OR _v = 'null'::jsonb OR (jsonb_typeof(_v) = 'string' AND btrim(_v #>> '{}') = ''); $$;

-- ══ Regla de cambios a datos de la empresa ═══════════════════════════════
CREATE FUNCTION private.nom_empresa_cambios()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n jsonb := to_jsonb(NEW);
  o jsonb;
  v_uid uuid := auth.uid();
  v_empresa uuid;
  v_aplica_directo boolean;
  v_aprobando boolean := coalesce(current_setting('nom.cambios', true), '') = 'aprobando';
  c text;
  v_cambio uuid;
  aplicados jsonb := '{}';
  propuestos jsonb := '{}';
BEGIN
  v_empresa := CASE WHEN TG_TABLE_NAME = 'nom_empresas' THEN (n->>'id')::uuid ELSE (n->>'empresa_id')::uuid END;

  IF TG_OP = 'INSERT' THEN
    -- Un registro nuevo sólo llena campos vacíos: se aplica de inmediato (la RLS decide quién inserta).
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (v_empresa, v_uid, TG_TABLE_NAME, (n->>'id')::uuid, 'creado', n - 'created_at' - 'updated_at');
    PERFORM private.nom_notificar(v_empresa, 'cambio_aplicado',
      private.nom_nombre_empresa(v_empresa) || ': ' || private.nom_etiqueta_tabla(TG_TABLE_NAME) || ' agregado',
      jsonb_build_object('nuevo', n - 'created_at' - 'updated_at'), TG_TABLE_NAME, (n->>'id')::uuid, NULL);
    RETURN NEW;
  END IF;

  o := to_jsonb(OLD);
  IF n->'id' IS DISTINCT FROM o->'id' OR n->'empresa_id' IS DISTINCT FROM o->'empresa_id'
     OR n->'created_at' IS DISTINCT FROM o->'created_at' THEN
    RAISE EXCEPTION 'No se cambia la empresa ni el identificador de un registro' USING ERRCODE = 'check_violation';
  END IF;

  -- Socio, admin, el sistema (sin sesión: cargas con service role) o la aprobación de un cambio: se aplica.
  v_aplica_directo := v_aprobando OR v_uid IS NULL OR private.nom_es_global();

  FOR c IN SELECT jsonb_object_keys(n) LOOP
    CONTINUE WHEN c IN ('id', 'empresa_id', 'created_at', 'updated_at');
    CONTINUE WHEN n->c IS NOT DISTINCT FROM o->c;
    IF v_aplica_directo OR private.nom_vacio(o->c) THEN
      aplicados := aplicados || jsonb_build_object(c, jsonb_build_object('anterior', o->c, 'nuevo', n->c));
    ELSE
      -- Nominista y el campo ya tiene valor: se propone y NO se aplica.
      IF EXISTS (SELECT 1 FROM public.nom_cambios_propuestos cp
                  WHERE cp.tabla = TG_TABLE_NAME AND cp.registro_id = (o->>'id')::uuid AND cp.campo = c
                    AND cp.estado = 'pendiente') THEN
        RAISE EXCEPTION 'Ya hay un cambio pendiente de aprobación en «%»', c USING ERRCODE = 'check_violation';
      END IF;
      INSERT INTO public.nom_cambios_propuestos (empresa_id, tabla, registro_id, campo, valor_anterior, valor_propuesto, propuesto_por)
      VALUES (v_empresa, TG_TABLE_NAME, (o->>'id')::uuid, c, o->c, n->c, v_uid)
      RETURNING id INTO v_cambio;
      propuestos := propuestos || jsonb_build_object(c, jsonb_build_object('anterior', o->c, 'propuesto', n->c, 'cambio_id', v_cambio));
      INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
      VALUES (v_empresa, v_uid, TG_TABLE_NAME, (o->>'id')::uuid, 'cambio_propuesto',
              jsonb_build_object('campo', c, 'anterior', o->c, 'propuesto', n->c, 'cambio_id', v_cambio));
      PERFORM private.nom_notificar(v_empresa, 'cambio_propuesto',
        private.nom_nombre_empresa(v_empresa) || ': cambio propuesto en ' || lower(private.nom_etiqueta_tabla(TG_TABLE_NAME)),
        jsonb_build_object('campo', c, 'anterior', o->c, 'propuesto', n->c), TG_TABLE_NAME, (o->>'id')::uuid, v_cambio);
      n := jsonb_set(n, ARRAY[c], coalesce(o->c, 'null'::jsonb));
    END IF;
  END LOOP;

  IF propuestos <> '{}' THEN
    NEW := jsonb_populate_record(NEW, n);
  END IF;

  IF aplicados <> '{}' THEN
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (v_empresa, v_uid, TG_TABLE_NAME, (o->>'id')::uuid, 'cambio_aplicado', aplicados);
    -- Al aprobar, el aviso lo manda nom_resolver_cambio («cambio aprobado»).
    IF NOT v_aprobando THEN
      PERFORM private.nom_notificar(v_empresa, 'cambio_aplicado',
        private.nom_nombre_empresa(v_empresa) || ': ' || lower(private.nom_etiqueta_tabla(TG_TABLE_NAME)) || ' actualizado',
        jsonb_build_object('campos', aplicados), TG_TABLE_NAME, (o->>'id')::uuid, NULL);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_empresa_cambios() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nom_empresas', 'nom_registros_patronales', 'nom_nominas', 'nom_empresa_vigencias', 'nom_empresa_documentos']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.nom_empresa_cambios()',
                   t || '_cambios', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION private.nom_empresa_cambios()',
                   t || '_alta', t);
  END LOOP;
END $$;

-- ══ Aprobar o rechazar un cambio propuesto (sólo socio o admin) ═══════════
CREATE FUNCTION private.nom_resolver_cambio(_cambio uuid, _aprobar boolean, _motivo text DEFAULT NULL)
RETURNS public.nom_cambios_propuestos
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c public.nom_cambios_propuestos;
  v_actual jsonb;
BEGIN
  IF NOT private.nom_es_global() THEN
    RAISE EXCEPTION 'Sólo un socio o un admin aprueba o rechaza cambios' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO c FROM public.nom_cambios_propuestos WHERE id = _cambio FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró el cambio' USING ERRCODE = 'no_data_found';
  END IF;
  IF c.estado <> 'pendiente' THEN
    RAISE EXCEPTION 'Este cambio ya se resolvió' USING ERRCODE = 'check_violation';
  END IF;

  IF _aprobar THEN
    EXECUTE format('SELECT to_jsonb(t) -> %L FROM public.%I t WHERE t.id = $1', c.campo, c.tabla) INTO v_actual USING c.registro_id;
    IF v_actual IS DISTINCT FROM c.valor_anterior THEN
      RAISE EXCEPTION 'El campo cambió desde que se propuso; recházalo y que se proponga de nuevo' USING ERRCODE = 'check_violation';
    END IF;
    -- El servidor aplica el cambio (la bitácora del registro anota valor anterior y nuevo, y quién aprobó).
    PERFORM set_config('nom.cambios', 'aprobando', true);
    EXECUTE format('UPDATE public.%I t SET %I = (jsonb_populate_record(NULL::public.%I, $1)).%I WHERE t.id = $2',
                   c.tabla, c.campo, c.tabla, c.campo)
      USING jsonb_build_object(c.campo, c.valor_propuesto), c.registro_id;
    PERFORM set_config('nom.cambios', '', true);
    UPDATE public.nom_cambios_propuestos
       SET estado = 'aprobado', resuelto_por = auth.uid(), resuelto_at = now()
     WHERE id = _cambio RETURNING * INTO c;
  ELSE
    IF btrim(coalesce(_motivo, '')) = '' THEN
      RAISE EXCEPTION 'Para rechazar un cambio escribe el motivo' USING ERRCODE = 'check_violation';
    END IF;
    UPDATE public.nom_cambios_propuestos
       SET estado = 'rechazado', motivo_rechazo = btrim(_motivo), resuelto_por = auth.uid(), resuelto_at = now()
     WHERE id = _cambio RETURNING * INTO c;
  END IF;

  INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
  VALUES (c.empresa_id, auth.uid(), 'nom_cambios_propuestos', c.id, CASE WHEN _aprobar THEN 'cambio_aprobado' ELSE 'cambio_rechazado' END,
          jsonb_strip_nulls(jsonb_build_object('tabla', c.tabla, 'registro_id', c.registro_id, 'campo', c.campo,
            'anterior', c.valor_anterior, 'nuevo', c.valor_propuesto, 'motivo', c.motivo_rechazo)));
  PERFORM private.nom_notificar(c.empresa_id, CASE WHEN _aprobar THEN 'cambio_aprobado' ELSE 'cambio_rechazado' END,
    private.nom_nombre_empresa(c.empresa_id) || ': cambio ' || CASE WHEN _aprobar THEN 'aprobado' ELSE 'rechazado' END
      || ' en ' || lower(private.nom_etiqueta_tabla(c.tabla)),
    jsonb_strip_nulls(jsonb_build_object('campo', c.campo, 'anterior', c.valor_anterior, 'propuesto', c.valor_propuesto,
      'motivo', c.motivo_rechazo)),
    c.tabla, c.registro_id, c.id);
  RETURN c;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_resolver_cambio(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_resolver_cambio(uuid, boolean, text) TO authenticated;

CREATE FUNCTION public.nom_resolver_cambio(_cambio uuid, _aprobar boolean, _motivo text DEFAULT NULL)
RETURNS public.nom_cambios_propuestos
LANGUAGE sql VOLATILE SECURITY INVOKER
SET search_path = ''
AS $$ SELECT * FROM private.nom_resolver_cambio(_cambio, _aprobar, _motivo); $$;
REVOKE EXECUTE ON FUNCTION public.nom_resolver_cambio(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nom_resolver_cambio(uuid, boolean, text) TO authenticated;

-- Marcar notificaciones como leídas (todas o las indicadas). La RLS limita a las propias.
CREATE FUNCTION public.nom_marcar_leidas(_ids uuid[] DEFAULT NULL)
RETURNS integer
LANGUAGE sql VOLATILE SECURITY INVOKER
SET search_path = ''
AS $$
  WITH m AS (
    UPDATE public.nom_notificaciones SET leida_at = now()
     WHERE leida_at IS NULL AND usuario_id = (SELECT auth.uid()) AND (_ids IS NULL OR id = ANY (_ids))
    RETURNING 1)
  SELECT count(*)::integer FROM m;
$$;
REVOKE EXECUTE ON FUNCTION public.nom_marcar_leidas(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nom_marcar_leidas(uuid[]) TO authenticated;

-- Configura (socio o admin): para la app y la Edge Function gestionar-usuario.
CREATE FUNCTION public.nom_es_config() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.nom_es_global(); $$;
REVOKE EXECUTE ON FUNCTION public.nom_es_config() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nom_es_config() TO authenticated, service_role;

-- ══ Usuarios ═════════════════════════════════════════════════════════════
-- Correo único sin distinguir mayúsculas.
CREATE UNIQUE INDEX nom_perfiles_correo_unico ON public.nom_perfiles (lower(correo));

-- El correo SIEMPRE sale de auth.users; la cuenta (UUID) no cambia; nadie cambia su propio rol ni se desactiva.
CREATE FUNCTION private.nom_perfiles_reglas()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.correo := (SELECT u.email FROM auth.users u WHERE u.id = NEW.user_id);
  IF NEW.correo IS NULL THEN
    RAISE EXCEPTION 'La cuenta no existe en Auth o no tiene correo' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    RETURN NEW;
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'La cuenta de un usuario no se cambia' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.user_id = auth.uid() AND (NEW.rol IS DISTINCT FROM OLD.rol OR NEW.activo IS DISTINCT FROM OLD.activo) THEN
    RAISE EXCEPTION 'No puedes cambiar tu propio rol ni desactivarte' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.rol IS DISTINCT FROM OLD.rol OR NEW.activo IS DISTINCT FROM OLD.activo OR NEW.nombre IS DISTINCT FROM OLD.nombre THEN
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NULL, auth.uid(), 'nom_perfiles', NEW.user_id, 'cambio_usuario', jsonb_strip_nulls(jsonb_build_object(
      'rol', CASE WHEN NEW.rol IS DISTINCT FROM OLD.rol THEN jsonb_build_object('anterior', OLD.rol, 'nuevo', NEW.rol) END,
      'activo', CASE WHEN NEW.activo IS DISTINCT FROM OLD.activo THEN jsonb_build_object('anterior', OLD.activo, 'nuevo', NEW.activo) END,
      'nombre', CASE WHEN NEW.nombre IS DISTINCT FROM OLD.nombre THEN jsonb_build_object('anterior', OLD.nombre, 'nuevo', NEW.nombre) END)));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_perfiles_reglas() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER nom_perfiles_reglas BEFORE INSERT OR UPDATE ON public.nom_perfiles
  FOR EACH ROW EXECUTE FUNCTION private.nom_perfiles_reglas();

-- Activar / desactivar sólo desde la Edge Function (service role), que además bloquea o desbloquea la cuenta
-- en Auth. SECURITY INVOKER a propósito: current_user es el rol de quien hace el cambio.
CREATE FUNCTION private.nom_perfiles_activo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.activo IS DISTINCT FROM OLD.activo AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Para desactivar o reactivar a una persona usa la pantalla Usuarios' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_perfiles_activo() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_perfiles_activo() TO authenticated, service_role;
CREATE TRIGGER nom_perfiles_activo BEFORE UPDATE OF activo ON public.nom_perfiles
  FOR EACH ROW EXECUTE FUNCTION private.nom_perfiles_activo();

-- Si el correo cambia en Auth, el perfil lo sigue.
CREATE FUNCTION private.nom_auth_correo()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email IS NOT NULL THEN
    UPDATE public.nom_perfiles SET correo = NEW.email WHERE user_id = NEW.id;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_auth_correo() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER nom_auth_correo AFTER UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.nom_auth_correo();

-- Vista de control (socio/admin; también el service role): cuentas de Auth sin perfil, perfiles cuyo correo no
-- coincide con Auth y correos repetidos. Debe salir vacía.
CREATE FUNCTION private.nom_control_cuentas()
RETURNS TABLE (problema text, user_id uuid, correo_auth text, correo_perfil text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT private.nom_es_global() THEN
    RAISE EXCEPTION 'Sólo un socio o un admin revisa el control de cuentas' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
    SELECT 'cuenta sin perfil'::text, u.id, u.email::text, NULL::text
      FROM auth.users u
     WHERE NOT EXISTS (SELECT 1 FROM public.nom_perfiles p WHERE p.user_id = u.id)
    UNION ALL
    SELECT 'correo distinto a Auth', p.user_id, u.email::text, p.correo
      FROM public.nom_perfiles p JOIN auth.users u ON u.id = p.user_id
     WHERE lower(p.correo) IS DISTINCT FROM lower(u.email)
    UNION ALL
    SELECT 'correo repetido en Auth', u.id, u.email::text, NULL
      FROM auth.users u
     WHERE u.email IS NOT NULL AND lower(u.email) IN (
       SELECT lower(x.email) FROM auth.users x WHERE x.email IS NOT NULL GROUP BY lower(x.email) HAVING count(*) > 1)
    UNION ALL
    SELECT 'correo repetido en perfiles', p.user_id, NULL, p.correo
      FROM public.nom_perfiles p
     WHERE lower(p.correo) IN (SELECT lower(x.correo) FROM public.nom_perfiles x GROUP BY lower(x.correo) HAVING count(*) > 1);
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_control_cuentas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_control_cuentas() TO authenticated, service_role;

CREATE VIEW public.nom_control_cuentas WITH (security_invoker = true) AS
  SELECT * FROM private.nom_control_cuentas();
REVOKE ALL ON public.nom_control_cuentas FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.nom_control_cuentas TO authenticated, service_role;

-- Asignaciones: quién dio acceso a qué empresa y con qué permisos.
CREATE FUNCTION private.nom_asignaciones_bitacora()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.empresa_id IS DISTINCT FROM OLD.empresa_id OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
    RAISE EXCEPTION 'Una asignación no cambia de empresa ni de usuario; crea otra' USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
  VALUES (NEW.empresa_id, auth.uid(), 'nom_empresa_usuarios', NEW.id, CASE WHEN TG_OP = 'INSERT' THEN 'asignado' ELSE 'cambio_asignacion' END,
          jsonb_build_object('usuario', NEW.user_id, 'puede_solicitar', NEW.puede_solicitar, 'puede_aprobar', NEW.puede_aprobar,
                             'activo', NEW.activo)
          || CASE WHEN TG_OP = 'UPDATE' THEN jsonb_build_object('anterior', jsonb_build_object('puede_solicitar', OLD.puede_solicitar,
               'puede_aprobar', OLD.puede_aprobar, 'activo', OLD.activo)) ELSE '{}' END);
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_asignaciones_bitacora() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER nom_asignaciones_bitacora BEFORE INSERT OR UPDATE ON public.nom_empresa_usuarios
  FOR EACH ROW EXECUTE FUNCTION private.nom_asignaciones_bitacora();

-- ══ Parámetros: nunca se reescribe la historia ═══════════════════════════
CREATE FUNCTION private.nom_parametros_inmutables()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'nom_parametros' THEN
    RAISE EXCEPTION 'Un parámetro no se reescribe: agrega una fila con su nueva fecha de vigencia' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.fecha IS DISTINCT FROM OLD.fecha THEN
    RAISE EXCEPTION 'La fecha de un día inhábil no se cambia: agrega otro y desactiva éste' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_parametros_inmutables() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER nom_parametros_inmutables BEFORE UPDATE ON public.nom_parametros
  FOR EACH ROW EXECUTE FUNCTION private.nom_parametros_inmutables();
CREATE TRIGGER nom_dias_inhabiles_inmutables BEFORE UPDATE ON public.nom_dias_inhabiles
  FOR EACH ROW EXECUTE FUNCTION private.nom_parametros_inmutables();

-- ══ Políticas: socio y admin configuran; el nominista asignado edita (o propone) datos de su empresa ══
DROP POLICY "nom_perfiles insert" ON public.nom_perfiles;
DROP POLICY "nom_perfiles update" ON public.nom_perfiles;
-- Las personas se crean sólo con la Edge Function gestionar-usuario (service role): la app no inserta perfiles.
REVOKE INSERT ON TABLE public.nom_perfiles FROM authenticated;
CREATE POLICY "nom_perfiles update" ON public.nom_perfiles FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_global())) WITH CHECK ((SELECT private.nom_es_global()));

DROP POLICY "nom_empresas insert" ON public.nom_empresas;
DROP POLICY "nom_empresas update" ON public.nom_empresas;
CREATE POLICY "nom_empresas insert" ON public.nom_empresas FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_global()));
CREATE POLICY "nom_empresas update" ON public.nom_empresas FOR UPDATE TO authenticated
  USING (private.nom_puede_operar(id)) WITH CHECK (private.nom_puede_operar(id));

DROP POLICY "nom_empresa_usuarios insert" ON public.nom_empresa_usuarios;
DROP POLICY "nom_empresa_usuarios update" ON public.nom_empresa_usuarios;
CREATE POLICY "nom_empresa_usuarios insert" ON public.nom_empresa_usuarios FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_global()));
CREATE POLICY "nom_empresa_usuarios update" ON public.nom_empresa_usuarios FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_global())) WITH CHECK ((SELECT private.nom_es_global()));

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nom_registros_patronales', 'nom_empresa_vigencias', 'nom_empresa_documentos', 'nom_nominas']
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', t || ' insert', t);
    EXECUTE format('DROP POLICY %I ON public.%I', t || ' update', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (private.nom_puede_operar(empresa_id))',
                   t || ' insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (private.nom_puede_operar(empresa_id)) '
                   'WITH CHECK (private.nom_puede_operar(empresa_id))', t || ' update', t);
  END LOOP;
END $$;

DROP POLICY "nom_avisos select" ON public.nom_avisos;
DROP POLICY "nom_avisos insert" ON public.nom_avisos;
DROP POLICY "nom_avisos update" ON public.nom_avisos;
CREATE POLICY "nom_avisos select" ON public.nom_avisos FOR SELECT TO authenticated
  USING ((SELECT private.nom_es_global())
         OR ((SELECT private.nom_tiene_perfil()) AND activo
             AND (empresa_id IS NULL OR private.nom_puede_ver_empresa(empresa_id))));
CREATE POLICY "nom_avisos insert" ON public.nom_avisos FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_global()));
CREATE POLICY "nom_avisos update" ON public.nom_avisos FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_global())) WITH CHECK ((SELECT private.nom_es_global()));

DROP POLICY "nom_parametros insert" ON public.nom_parametros;
DROP POLICY "nom_parametros update" ON public.nom_parametros;
CREATE POLICY "nom_parametros insert" ON public.nom_parametros FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_global()));
REVOKE UPDATE ON TABLE public.nom_parametros FROM authenticated, service_role;

DROP POLICY "nom_dias_inhabiles insert" ON public.nom_dias_inhabiles;
DROP POLICY "nom_dias_inhabiles update" ON public.nom_dias_inhabiles;
CREATE POLICY "nom_dias_inhabiles insert" ON public.nom_dias_inhabiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.nom_es_global()));
CREATE POLICY "nom_dias_inhabiles update" ON public.nom_dias_inhabiles FOR UPDATE TO authenticated
  USING ((SELECT private.nom_es_global())) WITH CHECK ((SELECT private.nom_es_global()));

-- Cambios propuestos: los ve quien opera la empresa (socio, admin, nominista asignado). Se crean sólo por el
-- trigger y se resuelven sólo con nom_resolver_cambio: nadie tiene INSERT ni UPDATE.
CREATE POLICY "nom_cambios_propuestos select" ON public.nom_cambios_propuestos FOR SELECT TO authenticated
  USING (private.nom_puede_operar(empresa_id));
GRANT SELECT ON TABLE public.nom_cambios_propuestos TO authenticated, service_role;

-- Notificaciones: cada quien las suyas, sólo personal de SISLA; sólo puede marcar «leída».
CREATE POLICY "nom_notificaciones select" ON public.nom_notificaciones FOR SELECT TO authenticated
  USING (usuario_id = (SELECT auth.uid()) AND (SELECT private.nom_es_sisla()));
CREATE POLICY "nom_notificaciones update" ON public.nom_notificaciones FOR UPDATE TO authenticated
  USING (usuario_id = (SELECT auth.uid()) AND (SELECT private.nom_es_sisla()))
  WITH CHECK (usuario_id = (SELECT auth.uid()));
GRANT SELECT ON TABLE public.nom_notificaciones TO authenticated, service_role;
GRANT UPDATE (leida_at) ON TABLE public.nom_notificaciones TO authenticated;

-- Storage: documentos de la empresa los sube quien opera la empresa (el nominista, al reemplazar uno que ya
-- existe, sólo propone el cambio de archivo).
DROP POLICY "nomina insert documentos" ON storage.objects;
CREATE POLICY "nomina insert documentos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nomina' AND split_part(name, '/', 2) = 'documentos'
              AND coalesce(private.nom_puede_operar(private.nom_carpeta_empresa(name)), false));
