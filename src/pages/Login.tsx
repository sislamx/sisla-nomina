import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { AuthShell } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { LOGIN_MICROSOFT } from "@/lib/flags";

/**
 * «Iniciar Sesión con Microsoft» (proveedor azure de Supabase): preparado pero desactivado hasta configurar el
 * registro de la app en Entra ID y el proveedor en Supabase; mientras tanto el botón NO se muestra (sólo correo y
 * contraseña). Se enciende con VITE_LOGIN_MICROSOFT="true" (src/lib/flags.ts).
 * El equipo SISLA usará Microsoft en las dos apps; los clientes entran con su correo y contraseña.
 */
export { LOGIN_MICROSOFT };

function LogoMicrosoft() {
  return (
    <svg aria-hidden viewBox="0 0 21 21" className="mr-2 h-4 w-4">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

type Modo = "entrar" | "olvide";

function mensajeError(msg: string) {
  if (/invalid login credentials/i.test(msg)) return "Correo o contraseña incorrectos.";
  if (/email not confirmed/i.test(msg)) return "Tu correo aún no está confirmado.";
  if (/rate limit|too many/i.test(msg)) return "Demasiados intentos. Espera unos minutos.";
  return "No se pudo completar la operación. Intenta de nuevo.";
}

export default function Login() {
  const { session, loading } = useAuth();
  // Vuelve a donde iba (p. ej. la liga del correo de aprobación /aprobaciones/{id}).
  const desde = (useLocation().state as { desde?: string } | null)?.desde;
  const [modo, setModo] = useState<Modo>("entrar");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!loading && session) return <Navigate to={desde && desde !== "/login" ? desde : "/"} replace />;

  const entrarMicrosoft = async () => {
    setError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "azure",
      options: { scopes: "email", redirectTo: `${window.location.origin}${desde ?? "/"}` },
    });
    if (error) setError("No se pudo iniciar sesión con Microsoft.");
  };

  const cambiarModo = (m: Modo) => {
    setModo(m);
    setError(null);
    setAviso(null);
  };

  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: correo.trim(),
      password,
    });
    setEnviando(false);
    if (error) setError(mensajeError(error.message));
  };

  const enviarReset = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(correo.trim(), {
      redirectTo: `${window.location.origin}/restablecer`,
    });
    setEnviando(false);
    if (error) {
      setError(mensajeError(error.message));
      return;
    }
    // Mismo mensaje exista o no la cuenta (no revelar qué correos están registrados).
    setAviso("Si el correo tiene cuenta, recibirás un enlace para restablecer tu contraseña.");
  };

  if (modo === "olvide") {
    return (
      <AuthShell
        titulo="Restablecer Contraseña"
        descripcion="Te enviaremos un enlace a tu correo."
      >
        <form onSubmit={enviarReset} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="correo">Correo</Label>
            <Input
              id="correo"
              type="email"
              autoComplete="email"
              required
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {aviso && (
            <Alert>
              <AlertDescription>{aviso}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enviar Enlace
          </Button>
          <Button
            type="button"
            variant="link"
            className="w-full"
            onClick={() => cambiarModo("entrar")}
          >
            Volver a Iniciar Sesión
          </Button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell titulo="Iniciar Sesión">
      <form onSubmit={entrar} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="correo">Correo</Label>
          <Input
            id="correo"
            type="email"
            autoComplete="email"
            required
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Entrar
        </Button>
        <Button
          type="button"
          variant="link"
          className="w-full"
          onClick={() => cambiarModo("olvide")}
        >
          Olvidé Mi Contraseña
        </Button>
        {/* Apagado: sólo correo y contraseña. El botón existe pero no se muestra (src/lib/flags.ts). */}
        {LOGIN_MICROSOFT && (
          <>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <Separator className="flex-1" />o<Separator className="flex-1" />
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={entrarMicrosoft}>
              <LogoMicrosoft />
              Iniciar Sesión con Microsoft
            </Button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
