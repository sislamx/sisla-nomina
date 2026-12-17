import { Navigate, Outlet } from "react-router-dom";
import { usePerfil } from "@/hooks/usePerfil";
import { esSisla } from "@/lib/nomina";

/** Sólo personal de SISLA (socio, admin o nominista). Va dentro de RutaProtegida. */
export function RutaSisla() {
  const { data: perfil } = usePerfil();
  if (!esSisla(perfil)) return <Navigate to="/" replace />;
  return <Outlet />;
}
