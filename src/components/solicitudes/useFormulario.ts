import { useCallback, useMemo, useState } from "react";
import { faltantes, type Faltantes } from "@/lib/faltantes";
import type { Parametro } from "@/lib/jornada";
import type { TipoSolicitud } from "@/lib/nomina";

type Datos = Record<string, unknown>;

/**
 * Estado de un formulario de solicitud: datos, qué falta (se marca en cada campo una vez que el usuario
 * pide ver qué falta o guarda) y ayudantes para fijar valores.
 */
export function useFormulario(a: {
  tipo: TipoSolicitud;
  inicial: Datos;
  empleadoInicial: string | null;
  empresaId: string;
  parametros: Parametro[];
  zona: "general" | "frontera_norte";
  preaviso?: boolean;
}) {
  const [datos, setDatos] = useState<Datos>(a.inicial);
  const [empleadoId, setEmpleadoId] = useState<string | null>(a.empleadoInicial);
  const [marcar, setMarcar] = useState(false);

  const f: Faltantes = useMemo(
    () => faltantes({ tipo: a.tipo, preaviso: a.preaviso, datos, empleadoId, empresaId: a.empresaId, parametros: a.parametros, zona: a.zona }),
    [a.tipo, a.preaviso, datos, empleadoId, a.empresaId, a.parametros, a.zona],
  );

  const poner = useCallback((cambios: Datos) => setDatos((d) => ({ ...d, ...cambios })), []);
  const num = (v: string) => (v === "" ? null : Number(v));
  /** Mensaje de lo que falta en un campo (sólo cuando ya se pidió marcar). */
  const falta = (campo: string) => (marcar ? f[campo] : undefined);

  return { datos, poner, num, empleadoId, setEmpleadoId, faltantes: f, completa: !Object.keys(f).length, falta, marcar: () => setMarcar(true) };
}

export type Formulario = ReturnType<typeof useFormulario>;
