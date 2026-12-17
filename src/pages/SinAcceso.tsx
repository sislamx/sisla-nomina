import { useAuth } from "@/hooks/useAuth";
import { AuthShell } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";

export default function SinAcceso() {
  const { user, signOut } = useAuth();

  return (
    <AuthShell
      titulo="Sin Acceso"
      descripcion="Tu cuenta no tiene acceso. Contacta a SISLA."
    >
      {user?.email && (
        <p className="mb-4 text-sm text-muted-foreground">Sesión: {user.email}</p>
      )}
      <Button className="w-full" onClick={signOut}>
        Cerrar Sesión
      </Button>
    </AuthShell>
  );
}
