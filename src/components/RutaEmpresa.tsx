import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useEmpresa } from "@/hooks/useEmpresa";

/** Sin empresa elegida → pantalla Empresas (con una sola, el proveedor ya la eligió). */
export function RutaEmpresa() {
  const { empresa, cargando } = useEmpresa();
  const { pathname } = useLocation();
  if (cargando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!empresa) return <Navigate to="/empresas" replace state={{ desde: pathname }} />;
  return <Outlet />;
}
