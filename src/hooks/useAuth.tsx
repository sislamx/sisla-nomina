import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";

/** Sesión ficticia del modo de demostración (sólo `npm run dev` con VITE_MODO_DEMO="true"). */
const SESION_DEMO = {
  user: { id: "00000000-0000-4000-8000-0000000000de", email: "demo@example.invalid" },
} as unknown as Session;

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  /** true mientras el usuario viene de un enlace de "olvidé mi contraseña". */
  recuperando: boolean;
  terminarRecuperacion: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recuperando, setRecuperando] = useState(false);

  useEffect(() => {
    if (MODO_DEMO) {
      setSession(SESION_DEMO);
      setLoading(false);
      return;
    }
    // Primero la suscripción, luego la sesión guardada (orden recomendado por Supabase).
    const { data: sub } = supabase.auth.onAuthStateChange((event, nueva) => {
      if (event === "PASSWORD_RECOVERY") setRecuperando(true);
      if (event === "SIGNED_OUT") setRecuperando(false);
      setSession(nueva);
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    if (MODO_DEMO) return;
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        recuperando,
        terminarRecuperacion: () => setRecuperando(false),
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
