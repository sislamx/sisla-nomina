import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEmpresa } from "@/hooks/useEmpresa";
import { MODO_DEMO } from "@/lib/demo";
import { DIAS_INHABILES_EJEMPLO, PARAMETROS_EJEMPLO, datosEjemplo } from "@/lib/ejemplo";
import type { Parametro } from "@/lib/jornada";

/**
 * Datos de la empresa elegida. ETAPA 1: son datos de EJEMPLO (ficticios) en todas las pantallas, con el aviso
 * «Datos de ejemplo». TODO(etapa 2): cambiar cada colección por su consulta a Supabase (nom_*).
 */
export function useDatos() {
  const { empresa } = useEmpresa();
  return useMemo(() => ({ ejemplo: true as const, ...datosEjemplo(empresa?.id ?? "00000000") }), [empresa?.id]);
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
