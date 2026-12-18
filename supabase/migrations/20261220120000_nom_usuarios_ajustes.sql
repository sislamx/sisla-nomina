-- Nómina · Ajustes de Usuarios (migración nueva; las anteriores ya están aplicadas y no se editan).
--
-- Editar el nombre de una persona sigue la regla de roles: sólo un socio corrige el nombre de un socio o de
-- un admin; el admin, el de noministas y clientes. Cada quien puede corregir el suyo. La bitácora ya anota
-- valor anterior y nuevo (nom_perfiles_reglas, acción «cambio_usuario»).
-- (La contraseña temporal nueva vive en Auth: la Edge Function gestionar-usuario aplica la misma regla con
-- public.nom_puede_gestionar y anota la bitácora sin la contraseña.)

CREATE OR REPLACE FUNCTION private.nom_perfiles_jerarquia()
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
    RETURN NEW; -- cambiarse rol o estado a sí mismo lo rechaza nom_perfiles_reglas; su nombre sí lo corrige
  END IF;
  IF NEW.rol IS DISTINCT FROM OLD.rol
     AND NOT private.nom_puede_gestionar_como(v_actor, OLD.rol, NEW.rol) THEN
    RAISE EXCEPTION 'Sólo un socio cambia el rol de un socio o de un admin, o asigna esos roles' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.activo IS DISTINCT FROM OLD.activo
     AND NOT private.nom_puede_gestionar_como(v_actor, OLD.rol, NULL) THEN
    RAISE EXCEPTION 'Sólo un socio desactiva o reactiva a un socio o a un admin' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.nombre IS DISTINCT FROM OLD.nombre
     AND NOT private.nom_puede_gestionar_como(v_actor, OLD.rol, NULL) THEN
    RAISE EXCEPTION 'Sólo un socio corrige el nombre de un socio o de un admin' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
