import { useLocation, useNavigate } from "react-router-dom";
import { Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectorRolDemo } from "@/components/SelectorRolDemo";
import { useAuth } from "@/hooks/useAuth";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePerfil } from "@/hooks/usePerfil";
import { inicialesEmpresa } from "@/lib/empresas";
import { cn } from "@/lib/utils";

/** Pantalla de entrada: una tarjeta por empresa; al elegir una, toda la app trabaja en ella. */
export default function Empresas() {
  const { empresas, empresa: actual, cargando, error, elegir } = useEmpresa();
  const { data: perfil } = usePerfil();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const desde = (useLocation().state as { desde?: string } | null)?.desde;

  const entrar = (id: string) => {
    elegir(id);
    navigate(desde && desde !== "/empresas" ? desde : "/", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1C2939] via-[#24364d] to-[#4E88D1] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <span className="text-lg font-semibold tracking-tight">SISLA Nómina</span>
        <div className="flex items-center gap-3 text-sm">
          <SelectorRolDemo />
          {perfil && <span className="text-white/80">{perfil.nombre}</span>}
          <Button variant="secondary" size="sm" onClick={signOut}>
            <LogOut className="mr-1.5 h-4 w-4" />
            Cerrar Sesión
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-12 pt-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight">Empresas</h1>
          <p className="mt-1 text-white/80">Elige la empresa en la que vas a trabajar.</p>
        </div>

        {cargando ? (
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-white/80" />
        ) : error ? (
          <p className="rounded-lg bg-white/10 p-6 text-center">No se pudieron cargar las empresas. Recarga la página.</p>
        ) : !empresas.length ? (
          <p className="rounded-lg bg-white/10 p-6 text-center">Tu cuenta no tiene acceso a ninguna empresa. Contacta a SISLA.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Empresas">
            {empresas.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => entrar(e.id)}
                  aria-label={`Entrar a ${e.nombre_corto}`}
                  className={cn(
                    "flex h-full w-full items-center gap-3 rounded-xl bg-card p-5 text-left text-card-foreground shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60",
                    actual?.id === e.id && "ring-4 ring-white/70",
                  )}
                >
                  <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-header font-semibold text-header-foreground">
                    {inicialesEmpresa(e.nombre_corto)}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{e.nombre_corto}</div>
                    <div className="font-mono text-xs text-muted-foreground">{e.rfc}</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
