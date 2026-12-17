-- Nómina · Etapa 1 (1/6): base. Proyecto kngbofxkcmuobhdsghrj (sisla-nomina).
-- Nunca aplicar en sisla-facturacion (pwxewhknecrnacnhpkfz) ni en el Hub (ufgpgisqwpinekofjtmf).
-- Especificación: docs/prd-portal-nominas-fase-1.md.
--
-- IMPORTANTE (revisado en el proyecto el 2026-12-17): este proyecto NO expone tablas nuevas por la API y,
-- además, los privilegios por omisión de `postgres` dan a anon/authenticated/service_role DELETE, TRUNCATE,
-- REFERENCES y TRIGGER sobre cada tabla nueva. Por eso cada tabla hace REVOKE ALL y luego sólo los GRANT
-- explícitos que le tocan (migración 4/6).

-- public.rls_auto_enable() la crea Supabase: no se toca, sólo se le quita EXECUTE (aviso del advisor).
DO $$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated, PUBLIC;
  END IF;
END $$;

-- Esquema no expuesto por la API para las funciones SECURITY DEFINER.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Roles:
--   socio     ve todo y configura.
--   admin     ve todo y opera; la configuración la lee.
--   nominista opera SÓLO las empresas que tiene asignadas (nom_empresa_usuarios).
--   cliente   sólo sus empresas asignadas, con puede_solicitar y puede_aprobar por empresa.
CREATE TYPE public.nom_rol AS ENUM ('socio', 'admin', 'nominista', 'cliente');
CREATE TYPE public.nom_periodicidad AS ENUM ('semanal', 'catorcenal', 'quincenal', 'veintiochenal', 'mensual');
CREATE TYPE public.nom_tipo_nomina AS ENUM ('sueldos', 'asimilados');
CREATE TYPE public.nom_estatus_empleado AS ENUM ('activo', 'baja');
CREATE TYPE public.nom_origen_empleado AS ENUM ('nominpaq', 'portal');
-- incidencias: fase 2 (la base no acepta solicitudes de este tipo todavía).
CREATE TYPE public.nom_tipo_solicitud AS ENUM ('alta', 'baja', 'cambio_salario', 'incidencias', 'otra');
-- Sección 10 de la especificación. No existe «rechazada»: SISLA regresa con nota (falta_informacion).
CREATE TYPE public.nom_estado_solicitud AS ENUM (
  'preavisada', 'borrador', 'recibida', 'falta_informacion', 'en_calculo', 'pendiente_pago',
  'presentada_imss', 'cerrada', 'cancelada');
-- Sección 8.
CREATE TYPE public.nom_motivo_baja AS ENUM (
  'renuncia', 'despido_injustificado', 'terminacion_contrato', 'abandono', 'rescision_justificada');
-- 'reemplazado': una versión más nueva del mismo periodo y nómina se mandó a aprobación (lo marca el servidor).
CREATE TYPE public.nom_estado_calculo AS ENUM ('borrador', 'pendiente_aprobacion', 'cambios_solicitados', 'aprobado', 'reemplazado');
CREATE TYPE public.nom_accion_acceso AS ENUM ('consulta', 'exportacion');
CREATE TYPE public.nom_tipo_documento AS ENUM ('tarjeta_patronal', 'constancia', 'acuse', 'otro');
CREATE TYPE public.nom_tipo_mov_vacaciones AS ENUM ('tomados', 'correccion', 'corresponden');

-- updated_at automático.
CREATE FUNCTION private.nom_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_set_updated_at() FROM PUBLIC, anon, authenticated;

-- Nada se borra (las bajas son un estatus): este trigger va en todas las tablas nom_*.
-- Aplica a todos, incluido el service role; sólo un superusuario podría desactivarlo a propósito.
CREATE FUNCTION private.nom_no_borrar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'En SISLA Nómina no se borra nada (%): usa el estatus o la marca de activo.', TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
REVOKE EXECUTE ON FUNCTION private.nom_no_borrar() FROM PUBLIC, anon, authenticated;

-- Fecha de hoy en Monterrey (UTC-6 todo el año), para plazos y contadores.
CREATE FUNCTION private.nom_hoy()
RETURNS date
LANGUAGE sql STABLE
SET search_path = ''
AS $$ SELECT (now() AT TIME ZONE 'America/Monterrey')::date; $$;
REVOKE EXECUTE ON FUNCTION private.nom_hoy() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.nom_hoy() TO authenticated, service_role;

-- Folio consecutivo de solicitudes (uno para todo el portal; nunca se reutiliza).
CREATE SEQUENCE private.nom_folio_solicitud START 1;
REVOKE ALL ON SEQUENCE private.nom_folio_solicitud FROM PUBLIC, anon, authenticated;
