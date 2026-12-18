import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MODO_DEMO } from "@/lib/demo";
import { MINIMO_CONTRASENA, cambiarContrasena, validarCambio } from "@/lib/cuenta";

/** Contraseña actual, nueva y confirmación (mínimo 8 caracteres). */
export function CambiarContrasena({ correo, onListo }: { correo: string; onListo?: () => void }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const invalido = validarCambio({ actual, nueva, confirmacion });
    setError(invalido);
    if (invalido) return;
    setEnviando(true);
    const fallo = await cambiarContrasena(correo, actual, nueva);
    setEnviando(false);
    if (fallo) {
      setError(fallo);
      return;
    }
    setActual("");
    setNueva("");
    setConfirmacion("");
    toast.success(MODO_DEMO ? "Modo demostración: la contraseña no cambió." : "Contraseña actualizada.");
    onListo?.();
  };

  return (
    <form onSubmit={guardar} className="space-y-4" noValidate>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="contrasena-actual">Contraseña Actual</Label>
        <Input id="contrasena-actual" type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="contrasena-nueva">Nueva Contraseña</Label>
        <Input id="contrasena-nueva" type="password" autoComplete="new-password" minLength={MINIMO_CONTRASENA} value={nueva} onChange={(e) => setNueva(e.target.value)} />
        <p className="text-xs text-muted-foreground">Mínimo {MINIMO_CONTRASENA} caracteres.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="contrasena-confirmacion">Confirma la Nueva Contraseña</Label>
        <Input id="contrasena-confirmacion" type="password" autoComplete="new-password" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} />
      </div>
      <Button type="submit" className="w-full sm:w-auto" disabled={enviando}>
        {enviando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
        Cambiar Contraseña
      </Button>
    </form>
  );
}
