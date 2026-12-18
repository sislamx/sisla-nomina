import { Navigate, Outlet } from "react-router-dom";
import { usePerfil } from "@/hooks/usePerfil";

/** Sólo socio y admin (usuarios, cambios por aprobar). Va dentro de RutaProtegida. */
export function RutaConfig() {
  const { data: perfil } = usePerfil();
  if (!perfil?.activo || (perfil.rol !== "socio" && perfil.rol !== "admin")) return <Navigate to="/" replace />;
  return <Outlet />;
}
