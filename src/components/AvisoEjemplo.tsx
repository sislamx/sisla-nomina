import { FlaskConical } from "lucide-react";

/** Sólo en modo demostración (npm run dev): lo que se ve son datos ficticios y nada se guarda. */
export function AvisoEjemplo() {
  return (
    <div role="note" className="flex items-center gap-2 rounded-md border border-dashed border-status-info bg-status-info-muted px-3 py-2 text-sm text-foreground dark:bg-transparent">
      <FlaskConical className="h-4 w-4 shrink-0 text-status-info" aria-hidden />
      Modo demostración: datos ficticios; no se guarda nada.
    </div>
  );
}
