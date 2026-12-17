import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Marco común de las pantallas sin sesión (login, contraseña, sin acceso). */
export function AuthShell({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="bg-header px-6 py-4 text-header-foreground">
        <h1 className="text-lg font-semibold tracking-tight">SISLA Nómina</h1>
      </header>
      <main className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-xl">{titulo}</CardTitle>
            {descripcion && <CardDescription>{descripcion}</CardDescription>}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </main>
      <footer className="py-4 text-center text-xs text-muted-foreground">
        Sánchez Isla y Compañía, S.C. · Uso interno
      </footer>
    </div>
  );
}
