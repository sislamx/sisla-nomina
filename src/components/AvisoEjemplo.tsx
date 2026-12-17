import { FlaskConical } from "lucide-react";

/** Aviso fijo de la etapa 1: lo que se ve son datos ficticios. */
export function AvisoEjemplo() {
  return (
    <div role="note" className="flex items-center gap-2 rounded-md border border-dashed border-status-info bg-status-info-muted px-3 py-2 text-sm text-foreground dark:bg-transparent">
      <FlaskConical className="h-4 w-4 shrink-0 text-status-info" aria-hidden />
      Datos de ejemplo (ficticios). Las pantallas se conectan a la base en la siguiente etapa.
    </div>
  );
}
