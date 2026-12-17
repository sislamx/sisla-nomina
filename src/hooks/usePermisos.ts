import { useMemo } from "react";
import { useEmpresa } from "@/hooks/useEmpresa";
import { useAsignaciones, usePerfil } from "@/hooks/usePerfil";
import { permisos } from "@/lib/permisos";

/** Qué puede hacer el usuario en la empresa elegida. Sólo decide qué se muestra: la RLS es la que restringe. */
export function usePermisos() {
  const { data: perfil } = usePerfil();
  const { data: asignaciones } = useAsignaciones();
  const { empresa } = useEmpresa();
  return useMemo(() => permisos(perfil, asignaciones ?? [], empresa?.id ?? null), [perfil, asignaciones, empresa?.id]);
}
