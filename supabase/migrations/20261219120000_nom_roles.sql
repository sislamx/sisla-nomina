-- Nómina · Seguridad de roles (migración nueva; las anteriores ya están aplicadas y no se editan).
--
-- Sólo un SOCIO crea, cambia de rol, desactiva o reactiva a un socio o a un admin, y sólo un socio asigna el
-- rol socio o admin. El admin crea y maneja sólo noministas y clientes. Nadie se cambia ni se desactiva a sí
-- mismo (regla anterior).
--
-- Quién actúa: auth.uid() cuando hay sesión (la pantalla Usuarios cambia rol y nombre con la sesión del socio o
-- admin). La Edge Function gestionar-usuario trabaja con el service role (sin auth.uid()): crea, desactiva y
-- reactiva SÓLO con public.nom_gestionar_perfil, que recibe quién actúa (tomado del JWT ya validado) y la base
-- vuelve a revisar la regla. Sin sesión y sin actor (SQL del panel o un script con service role, p. ej. la
-- primera cuenta de socio) se considera el sistema.

-- ══ La regla, en un solo lugar ═══════════════════════════════════════════
-- _rol_actual: el rol que hoy tiene la persona (NULL al crearla). _rol_nuevo: el que se le asigna (NULL si no
-- cambia de rol, p. ej. al desactivar).
CREATE FUNCTION private.nom_puede_gestionar_como(_actor uuid, _rol_actual public.nom_rol, _rol_nuevo public.nom_rol)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE (SELECT p.rol FROM public.nom_perfiles p WHERE p.user_id = _actor AND p.activo)
    WHEN 'socio' THEN true
    WHEN 'admin' THEN coalesce(_rol_actual IN ('nominista', 'cliente'), true)
                  AND coalesce(_rol_nuevo IN ('nominista', 'cliente'), true)
    ELSE false
  END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_puede_gestionar_como(uuid, public.nom_rol, public.nom_rol) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_puede_gestionar_como(uuid, public.nom_rol, public.nom_rol) TO authenticated, service_role;

-- Para la app y la Edge Function (con la sesión de quien actúa): ¿puedo crear / cambiar a esta persona?
CREATE FUNCTION public.nom_puede_gestionar(_rol_actual public.nom_rol, _rol_nuevo public.nom_rol)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT coalesce(private.nom_puede_gestionar_como((SELECT auth.uid()), _rol_actual, _rol_nuevo), false); $$;
REVOKE EXECUTE ON FUNCTION public.nom_puede_gestionar(public.nom_rol, public.nom_rol) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nom_puede_gestionar(public.nom_rol, public.nom_rol) TO authenticated, service_role;

-- Quién actúa: la sesión o, sin sesión, el actor que fijó nom_gestionar_perfil (NULL: el sistema).
CREATE FUNCTION private.nom_actor()
RETURNS uuid LANGUAGE sql STABLE SET search_path = ''
AS $$ SELECT coalesce(auth.uid(), nullif(current_setting('nom.actor', true), '')::uuid); $$;
REVOKE EXECUTE ON FUNCTION private.nom_actor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_actor() TO authenticated, service_role;

-- ══ Trigger: la regla en cada alta y cambio de perfil ════════════════════
CREATE FUNCTION private.nom_perfiles_jerarquia()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := private.nom_actor();
BEGIN
  IF v_actor IS NULL THEN
    RETURN NEW; -- el sistema (service role sin actor o SQL del panel)
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT private.nom_puede_gestionar_como(v_actor, NULL, NEW.rol) THEN
      RAISE EXCEPTION 'Sólo un socio crea a un socio o a un admin' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.user_id = v_actor THEN
    RETURN NEW; -- cambiarse a sí mismo lo rechaza nom_perfiles_reglas, con su propio mensaje
  END IF;
  IF NEW.rol IS DISTINCT FROM OLD.rol
     AND NOT private.nom_puede_gestionar_como(v_actor, OLD.rol, NEW.rol) THEN
    RAISE EXCEPTION 'Sólo un socio cambia el rol de un socio o de un admin, o asigna esos roles' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.activo IS DISTINCT FROM OLD.activo
     AND NOT private.nom_puede_gestionar_como(v_actor, OLD.rol, NULL) THEN
    RAISE EXCEPTION 'Sólo un socio desactiva o reactiva a un socio o a un admin' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_perfiles_jerarquia() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER nom_perfiles_jerarquia BEFORE INSERT OR UPDATE ON public.nom_perfiles
  FOR EACH ROW EXECUTE FUNCTION private.nom_perfiles_jerarquia();

-- Reglas del perfil (de 20261218120000_nom_edicion): ahora también con el actor de la Edge Function, para que
-- nadie se desactive a sí mismo por esa vía y la bitácora diga quién fue.
CREATE OR REPLACE FUNCTION private.nom_perfiles_reglas()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := private.nom_actor();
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
  IF OLD.user_id = v_actor AND (NEW.rol IS DISTINCT FROM OLD.rol OR NEW.activo IS DISTINCT FROM OLD.activo) THEN
    RAISE EXCEPTION 'No puedes cambiar tu propio rol ni desactivarte' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.rol IS DISTINCT FROM OLD.rol OR NEW.activo IS DISTINCT FROM OLD.activo OR NEW.nombre IS DISTINCT FROM OLD.nombre THEN
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NULL, v_actor, 'nom_perfiles', NEW.user_id, 'cambio_usuario', jsonb_strip_nulls(jsonb_build_object(
      'rol', CASE WHEN NEW.rol IS DISTINCT FROM OLD.rol THEN jsonb_build_object('anterior', OLD.rol, 'nuevo', NEW.rol) END,
      'activo', CASE WHEN NEW.activo IS DISTINCT FROM OLD.activo THEN jsonb_build_object('anterior', OLD.activo, 'nuevo', NEW.activo) END,
      'nombre', CASE WHEN NEW.nombre IS DISTINCT FROM OLD.nombre THEN jsonb_build_object('anterior', OLD.nombre, 'nuevo', NEW.nombre) END)));
  END IF;
  RETURN NEW;
END;
$$;

-- ══ La única vía de la Edge Function para crear, desactivar o reactivar ══
-- Sólo el service role la ejecuta. _actor sale del JWT que la Edge Function ya validó. La base vuelve a
-- exigir que el actor sea socio o admin activo y la regla de roles (trigger nom_perfiles_jerarquia).
CREATE FUNCTION private.nom_gestionar_perfil(_actor uuid, _accion text, _usuario uuid, _nombre text DEFAULT NULL,
                                             _rol public.nom_rol DEFAULT NULL)
RETURNS public.nom_perfiles
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v public.nom_perfiles;
BEGIN
  IF _actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.nom_perfiles p WHERE p.user_id = _actor AND p.activo AND p.rol IN ('socio', 'admin')) THEN
    RAISE EXCEPTION 'Sólo un socio o un admin administra usuarios' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF _usuario = _actor THEN
    RAISE EXCEPTION 'No puedes crearte, desactivarte ni reactivarte a ti mismo' USING ERRCODE = 'check_violation';
  END IF;
  PERFORM set_config('nom.actor', _actor::text, true);
  IF _accion = 'crear' THEN
    IF btrim(coalesce(_nombre, '')) = '' OR _rol IS NULL THEN
      RAISE EXCEPTION 'Faltan el nombre o el rol' USING ERRCODE = 'check_violation';
    END IF;
    -- El correo lo pone la base desde auth.users (nom_perfiles_reglas).
    INSERT INTO public.nom_perfiles (user_id, nombre, correo, rol)
    VALUES (_usuario, btrim(_nombre), coalesce((SELECT u.email FROM auth.users u WHERE u.id = _usuario), 'sin@correo.invalid'), _rol)
    RETURNING * INTO v;
    INSERT INTO public.nom_bitacora (empresa_id, usuario_id, tabla, registro_id, accion, detalle)
    VALUES (NULL, _actor, 'nom_perfiles', _usuario, 'usuario_creado', jsonb_build_object('rol', _rol));
  ELSIF _accion IN ('desactivar', 'reactivar') THEN
    UPDATE public.nom_perfiles SET activo = (_accion = 'reactivar') WHERE user_id = _usuario RETURNING * INTO v;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No se encontró la persona' USING ERRCODE = 'no_data_found';
    END IF;
  ELSE
    RAISE EXCEPTION 'Acción no válida' USING ERRCODE = 'check_violation';
  END IF;
  PERFORM set_config('nom.actor', '', true);
  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_gestionar_perfil(uuid, text, uuid, text, public.nom_rol) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.nom_gestionar_perfil(uuid, text, uuid, text, public.nom_rol) TO service_role;

CREATE FUNCTION public.nom_gestionar_perfil(_actor uuid, _accion text, _usuario uuid, _nombre text DEFAULT NULL,
                                            _rol public.nom_rol DEFAULT NULL)
RETURNS public.nom_perfiles
LANGUAGE sql VOLATILE SECURITY INVOKER
SET search_path = ''
AS $$ SELECT * FROM private.nom_gestionar_perfil(_actor, _accion, _usuario, _nombre, _rol); $$;
REVOKE EXECUTE ON FUNCTION public.nom_gestionar_perfil(uuid, text, uuid, text, public.nom_rol) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nom_gestionar_perfil(uuid, text, uuid, text, public.nom_rol) TO service_role;
