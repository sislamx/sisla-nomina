import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Outlet } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAsignaciones, usePerfil } from "@/hooks/usePerfil";
import { MODO_DEMO } from "@/lib/demo";
import { EMPRESAS_EJEMPLO } from "@/lib/ejemplo";
import { empresaActual } from "@/lib/empresas";
import { esGlobal, type Empresa } from "@/lib/nomina";

// Espacio por empresa: toda la app trabaja en la empresa elegida. Cada usuario sólo ve las empresas a las
// que tiene acceso (la RLS lo decide: socio y admin todas; nominista y cliente las asignadas).
// Con una sola, entra directo.

const CLAVE = "nomina.empresa.actual";

function leerGuardada() {
  try {
    return localStorage.getItem(CLAVE) ?? "";
  } catch {
    return "";
  }
}

function guardar(id: string) {
  try {
    if (id) localStorage.setItem(CLAVE, id);
    else localStorage.removeItem(CLAVE);
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

export interface ContextoEmpresa {
  empresa: Empresa | null;
  empresas: Empresa[];
  cargando: boolean;
  error: boolean;
  elegir: (id: string) => void;
  olvidar: () => void;
}

const Contexto = createContext<ContextoEmpresa>({
  empresa: null,
  empresas: [],
  cargando: false,
  error: false,
  elegir: () => {},
  olvidar: () => {},
});

const COLUMNAS = "id, razon_social, rfc, nombre_corto, domicilio_imss, buzon_imss_contacto, buzon_imss_correo, zona_salario_minimo, activa";

function useEmpresas() {
  const { user } = useAuth();
  const { data: perfil } = usePerfil();
  const { data: asignaciones } = useAsignaciones();
  return useQuery({
    queryKey: ["empresas", user?.id, perfil?.rol, asignaciones?.length],
    enabled: !!user && !!perfil && !!asignaciones,
    queryFn: async (): Promise<Empresa[]> => {
      if (MODO_DEMO) {
        const ids = new Set(asignaciones!.map((a) => a.empresa_id));
        return EMPRESAS_EJEMPLO.filter((e) => esGlobal(perfil) || ids.has(e.id));
      }
      const { data, error } = await supabase.from("nom_empresas").select(COLUMNAS).eq("activa", true).order("nombre_corto");
      if (error) throw error;
      return (data ?? []) as Empresa[];
    },
  });
}

export function EmpresaProvider({ children }: { children: ReactNode }) {
  const { data, isLoading, isError } = useEmpresas();
  const [id, setId] = useState(leerGuardada);
  const qc = useQueryClient();
  const empresas = useMemo(() => data ?? [], [data]);
  const empresa = useMemo(() => empresaActual(empresas, id), [empresas, id]);

  // Si la guardada ya no existe (o ya no tiene acceso), se olvida.
  useEffect(() => {
    if (data && id && !empresas.some((e) => e.id === id)) {
      setId("");
      guardar("");
    }
  }, [data, empresas, id]);

  const elegir = useCallback(
    (nueva: string) => {
      setId(nueva);
      guardar(nueva);
      // Al cambiar de empresa nada de la anterior debe quedar a la vista.
      qc.invalidateQueries({ predicate: (q) => !["perfil", "asignaciones", "empresas"].includes(q.queryKey[0] as string) });
    },
    [qc],
  );
  const olvidar = useCallback(() => {
    setId("");
    guardar("");
  }, []);

  const valor = useMemo(
    () => ({ empresa, empresas, cargando: isLoading || !data, error: isError, elegir, olvidar }),
    [empresa, empresas, isLoading, data, isError, elegir, olvidar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Proveedor como ruta: envuelve a las rutas hijas (va dentro de RutaProtegida). */
export function ConEmpresas() {
  return (
    <EmpresaProvider>
      <Outlet />
    </EmpresaProvider>
  );
}

export const useEmpresa = () => useContext(Contexto);
