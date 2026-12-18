import { Clock } from "lucide-react";
import type { CambioPropuesto } from "@/lib/edicion";
import { textoValor } from "@/lib/edicion";

/** Marca de un campo con un cambio propuesto que aún no se aplica. */
export function CambioPendiente({ cambio }: { cambio?: CambioPropuesto }) {
  if (!cambio) return null;
  return (
    <span className="mt-1 flex items-center gap-1 text-xs text-status-warning" title={`Propuesto: ${textoValor(cambio.valor_propuesto)}`}>
      <Clock className="h-3 w-3" aria-hidden />
      Cambio pendiente de aprobación
      <span className="text-muted-foreground">({textoValor(cambio.valor_propuesto)})</span>
    </span>
  );
}
