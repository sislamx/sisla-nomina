import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEmpresa } from "@/hooks/useEmpresa";
import { MODO_DEMO } from "@/lib/demo";
import { AVISOS_EJEMPLO, DIAS_INHABILES_EJEMPLO, EMPRESAS_EJEMPLO, PARAMETROS_EJEMPLO, datosEjemplo } from "@/lib/ejemplo";
import type { Parametro } from "@/lib/jornada";
import { hoyMonterrey } from "@/lib/plazos";
import {
  ESTADOS_ABIERTOS,
  type Aviso,
  type Calculo,
  type Documento,
  type Empleado,
  type FechaCalendario,
  type MovimientoVacaciones,
  type Nomina,
  type RegistroPatronal,
  type Solicitud,
  type Vacaciones,
  type Vigencia,
} from "@/lib/nomina";

/** Lo que usan las pantallas de operación (Inicio, Padrón, Solicitudes, Aprobaciones y Calendario). */
export interface DatosOperacion {
  /** Sólo en modo demostración (`npm run dev` con VITE_MODO_DEMO): datos ficticios y nada se guarda. */
  ejemplo: boolean;
  cargando: boolean;
  error: boolean;
  registros: RegistroPatronal[];
  nominas: Nomina[];
  empleados: Empleado[];
  vacaciones: Vacaciones[];
  movimientos: MovimientoVacaciones[];
  solicitudes: Solicitud[];
  calculos: Calculo[];
  calendario: FechaCalendario[];
  vigencias: Vigencia[];
  documentos: Documento[];
  avisos: Aviso[];
  /** Nombre por user_id de las personas que el usuario puede ver (el personal de SISLA ve a todos). */
  nombres: Record<string, string>;
}

const VACIO: Omit<DatosOperacion, "ejemplo" | "cargando" | "error"> = {
  registros: [],
  nominas: [],
  empleados: [],
  vacaciones: [],
  movimientos: [],
  solicitudes: [],
  calculos: [],
  calendario: [],
  vigencias: [],
  documentos: [],
  avisos: [],
  nombres: {},
};

/** Datos ficticios del modo demostración (y de las pruebas de pantalla). */
export function datosDemo(empresaId: string): DatosOperacion {
  const d = datosEjemplo(empresaId);
  return {
    ejemplo: true,
    cargando: false,
    error: false,
    registros: d.registros,
    nominas: d.nominas,
    empleados: d.empleados,
    vacaciones: d.vacaciones,
    movimientos: d.movimientos,
    solicitudes: d.solicitudes,
    calculos: d.calculos,
    calendario: d.calendario,
    vigencias: d.vigencias,
    documentos: d.documentos,
    avisos: AVISOS_EJEMPLO,
    nombres: {},
  };
}

// Sólo las columnas que se muestran: del padrón, nada de RFC, CURP ni NSS (sección 4.1).
const COL_EMPLEADOS =
  "id, empresa_id, numero_empleado, nombre, puesto, fecha_ingreso, sueldo, periodicidad, estatus, fecha_baja, motivo_baja, acuse_baja_path, carta_baja_path";

function revisar<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error;
  return (r.data ?? []) as T;
}

/** Carga todo lo de operación de una empresa. La RLS decide qué ve cada quien (el cliente nunca ve borradores de cálculo). */
export async function cargarOperacion(empresaId: string, hoy = hoyMonterrey()): Promise<Omit<DatosOperacion, "ejemplo" | "cargando" | "error">> {
  const [registros, nominas, empleados, vacaciones, movimientos, solicitudes, calculos, calendario, vigencias, documentos, avisos, perfiles] = await Promise.all([
    supabase.from("nom_registros_patronales").select("id, empresa_id, registro_patronal, estado, prima_riesgo").eq("empresa_id", empresaId).eq("activo", true).order("registro_patronal"),
    supabase.from("nom_nominas").select("id, empresa_id, registro_patronal_id, nombre, periodicidad, tipo, encargado_id, activa").eq("empresa_id", empresaId).eq("activa", true).order("nombre"),
    supabase.from("nom_empleados").select(COL_EMPLEADOS).eq("empresa_id", empresaId).order("nombre"),
    supabase.from("nom_vacaciones").select("empleado_id, dias_corresponden, dias_tomados, saldo").eq("empresa_id", empresaId),
    supabase.from("nom_vacaciones_movimientos").select("id, empleado_id, tipo, dias, fecha_inicio, fecha_fin, nota, creado_por, created_at").eq("empresa_id", empresaId).order("created_at"),
    supabase.from("nom_solicitudes").select("*").eq("empresa_id", empresaId).order("folio", { ascending: false }),
    supabase.from("nom_calculos").select("*").eq("empresa_id", empresaId).order("periodo_desde", { ascending: false }),
    supabase.from("nom_calendario").select("*").eq("empresa_id", empresaId).order("periodo_desde"),
    supabase.from("nom_empresa_vigencias").select("id, concepto, vence").eq("empresa_id", empresaId).eq("activa", true).order("vence"),
    supabase.from("nom_empresa_documentos").select("id, tipo, nombre, archivo_path").eq("empresa_id", empresaId).eq("activo", true).order("nombre"),
    supabase.from("nom_avisos").select("id, titulo, texto, ligas, vigente_desde, vigente_hasta").eq("activo", true).or(`empresa_id.is.null,empresa_id.eq.${empresaId}`).order("vigente_desde", { ascending: false }),
    supabase.from("nom_perfiles").select("user_id, nombre"),
  ]);
  const listaNominas = revisar(nominas) as (Omit<Nomina, "encargado"> & { encargado_id: string | null })[];
  const nombres = Object.fromEntries((revisar(perfiles) as { user_id: string; nombre: string }[]).map((p) => [p.user_id, p.nombre]));
  return {
    registros: revisar(registros) as RegistroPatronal[],
    nominas: listaNominas.map(({ encargado_id, ...n }) => ({ ...n, encargado: encargado_id ? (nombres[encargado_id] ?? null) : null })),
    empleados: revisar(empleados) as Empleado[],
    vacaciones: revisar(vacaciones) as Vacaciones[],
    movimientos: revisar(movimientos) as MovimientoVacaciones[],
    solicitudes: revisar(solicitudes) as Solicitud[],
    calculos: revisar(calculos) as Calculo[],
    calendario: revisar(calendario) as FechaCalendario[],
    vigencias: revisar(vigencias) as Vigencia[],
    documentos: revisar(documentos) as Documento[],
    avisos: (revisar(avisos) as (Aviso & { vigente_desde: string; vigente_hasta: string | null })[])
      .filter((a) => a.vigente_desde <= hoy && (!a.vigente_hasta || a.vigente_hasta >= hoy))
      .map(({ id, titulo, texto, ligas }) => ({ id, titulo, texto, ligas: Array.isArray(ligas) ? ligas : [] })),
    nombres,
  };
}

/** Datos de operación de la empresa elegida (de la base; en modo demostración, ficticios). */
export function useDatos(): DatosOperacion {
  const { empresa } = useEmpresa();
  const id = empresa?.id ?? null;
  const q = useQuery({
    queryKey: ["operacion", id],
    enabled: !!id && !MODO_DEMO,
    queryFn: () => cargarOperacion(id!),
  });
  return useMemo(() => {
    if (MODO_DEMO) return datosDemo(id ?? EMPRESAS_EJEMPLO[0].id);
    return { ejemplo: false, cargando: q.isLoading, error: q.isError, ...(q.data ?? VACIO) };
  }, [id, q.data, q.isLoading, q.isError]);
}

/** Bandeja de SISLA: solicitudes abiertas de todas las empresas que el usuario ve (la RLS decide cuáles). */
export function useBandeja() {
  const { empresas } = useEmpresa();
  return useQuery({
    queryKey: ["bandeja", empresas.map((e) => e.id).join(",")],
    enabled: !!empresas.length,
    queryFn: async (): Promise<Solicitud[]> => {
      if (MODO_DEMO) return empresas.flatMap((e) => datosEjemplo(e.id).solicitudes);
      const { data, error } = await supabase.from("nom_solicitudes").select("*").in("estado", ESTADOS_ABIERTOS).order("folio");
      if (error) throw error;
      return (data ?? []) as Solicitud[];
    },
  });
}

/** Vuelve a leer la operación y la Bandeja después de guardar algo. */
export function useRecargar() {
  const qc = useQueryClient();
  return useCallback(
    () => Promise.all([qc.invalidateQueries({ queryKey: ["operacion"] }), qc.invalidateQueries({ queryKey: ["bandeja"] })]).then(() => undefined),
    [qc],
  );
}

/** Parámetros vigentes (jornada máxima, salario mínimo) y días inhábiles. */
export function useParametros() {
  return useQuery({
    queryKey: ["parametros"],
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<{ parametros: Parametro[]; inhabiles: { fecha: string; descripcion: string }[] }> => {
      if (MODO_DEMO) return { parametros: PARAMETROS_EJEMPLO, inhabiles: DIAS_INHABILES_EJEMPLO };
      const [p, d] = await Promise.all([
        supabase.from("nom_parametros").select("clave, vigente_desde, valor"),
        supabase.from("nom_dias_inhabiles").select("fecha, descripcion").eq("activo", true).order("fecha"),
      ]);
      if (p.error) throw p.error;
      if (d.error) throw d.error;
      return { parametros: (p.data ?? []) as Parametro[], inhabiles: d.data ?? [] };
    },
  });
}

/** Conjunto de días inhábiles para los plazos. */
export function useInhabiles() {
  const { data } = useParametros();
  return useMemo(() => new Set((data?.inhabiles ?? []).map((d) => d.fecha)), [data]);
}
