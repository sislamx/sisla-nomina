import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MODO_DEMO, rolDemo } from "@/lib/demo";
import { asignacionesDemo, perfilDemo } from "@/lib/ejemplo";
import type { Asignacion, Perfil } from "@/lib/nomina";

/** Perfil del usuario en sesión. RLS: cada quien lee el suyo (el personal de SISLA, todos). */
export function usePerfil() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["perfil", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Perfil | null> => {
      if (MODO_DEMO) return perfilDemo(rolDemo());
      const { data, error } = await supabase
        .from("nom_perfiles")
        .select("user_id, nombre, correo, rol, activo")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data as Perfil | null;
    },
  });
}

/** Empresas asignadas al usuario (cliente o nominista; socio y admin ven todas sin asignación). */
export function useAsignaciones() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["asignaciones", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Asignacion[]> => {
      if (MODO_DEMO) return asignacionesDemo(rolDemo());
      const { data, error } = await supabase
        .from("nom_empresa_usuarios")
        .select("empresa_id, user_id, puede_solicitar, puede_aprobar, activo")
        .eq("user_id", user!.id)
        .eq("activo", true);
      if (error) throw error;
      return (data ?? []) as Asignacion[];
    },
  });
}
