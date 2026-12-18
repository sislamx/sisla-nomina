import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usePerfil } from "@/hooks/usePerfil";
import { Button } from "@/components/ui/button";
import SinAcceso from "@/pages/SinAcceso";
import { AuthShell } from "@/components/AuthShell";
import { CambiarContrasena } from "@/components/cuenta/CambiarContrasena";
import { debeCambiarContrasena } from "@/lib/cuenta";

function Cargando() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  );
}

/**
 * Sin sesión → /login. Con sesión pero sin perfil activo → "Sin acceso".
 * La seguridad real está en RLS; esto solo decide qué pantalla mostrar.
 */
export function RutaProtegida() {
  const { session, loading, recuperando, signOut } = useAuth();
  const location = useLocation();
  const perfil = usePerfil();

  if (loading) return <Cargando />;
  if (!session) return <Navigate to="/login" replace state={{ desde: location.pathname }} />;
  // Llegó con el enlace de "olvidé mi contraseña": primero fija la nueva.
  if (recuperando) return <Navigate to="/restablecer" replace />;
  // Entró con contraseña temporal: la cambia antes de usar el portal.
  if (debeCambiarContrasena(session.user)) {
    return (
      <AuthShell titulo="Cambia tu Contraseña" descripcion="Entraste con una contraseña temporal. Elige una nueva para continuar.">
        <CambiarContrasena correo={session.user.email ?? ""} />
        <Button variant="link" className="mt-2 w-full" onClick={signOut}>
          Cerrar Sesión
        </Button>
      </AuthShell>
    );
  }
  if (perfil.isLoading) return <Cargando />;

  if (perfil.isError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4 text-center">
        <p className="text-sm text-muted-foreground">No se pudo cargar tu perfil.</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => perfil.refetch()}>
            Reintentar
          </Button>
          <Button onClick={signOut}>Cerrar Sesión</Button>
        </div>
      </div>
    );
  }

  if (!perfil.data || !perfil.data.activo) return <SinAcceso />;

  return <Outlet />;
}
