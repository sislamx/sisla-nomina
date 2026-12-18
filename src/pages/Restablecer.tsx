import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { AuthShell } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Destino del enlace de "Olvidé mi contraseña": Supabase abre la sesión y aquí se fija la nueva. */
export default function Restablecer() {
  const { session, loading, terminarRecuperacion } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return (
      <AuthShell titulo="Restablecer Contraseña">
        <div className="flex justify-center py-4">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AuthShell>
    );
  }

  if (!session) {
    return (
      <AuthShell
        titulo="Enlace No Válido"
        descripcion="El enlace expiró o ya se usó. Solicita uno nuevo."
      >
        <Button asChild className="w-full">
          <Link to="/login">Ir a Iniciar Sesión</Link>
        </Button>
      </AuthShell>
    );
  }

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmacion) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password, data: { debe_cambiar_contrasena: false } });
    setEnviando(false);
    if (error) {
      setError("No se pudo guardar la contraseña. Solicita un enlace nuevo.");
      return;
    }
    terminarRecuperacion();
    navigate("/", { replace: true });
  };

  return (
    <AuthShell titulo="Nueva Contraseña" descripcion={session.user.email}>
      <form onSubmit={guardar} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">Nueva Contraseña</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmacion">Confirmar Contraseña</Label>
          <Input
            id="confirmacion"
            type="password"
            autoComplete="new-password"
            required
            value={confirmacion}
            onChange={(e) => setConfirmacion(e.target.value)}
          />
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Guardar Contraseña
        </Button>
      </form>
    </AuthShell>
  );
}
