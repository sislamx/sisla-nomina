import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMarcarLeidas, useNotificaciones } from "@/hooks/useConfig";
import { etiquetaCampo, textoValor } from "@/lib/edicion";

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Monterrey" }).format(new Date(iso));

function resumen(d: Record<string, unknown>) {
  if (typeof d.campo === "string") {
    const nuevo = "propuesto" in d ? d.propuesto : d.nuevo;
    return `${etiquetaCampo(d.campo)}: ${textoValor(d.anterior)} → ${textoValor(nuevo)}${d.motivo ? ` · Motivo: ${d.motivo}` : ""}`;
  }
  if (d.campos && typeof d.campos === "object") return Object.keys(d.campos).map(etiquetaCampo).join(", ");
  return "";
}

/** Avisos internos (sólo personal de SISLA). */
export function Campana() {
  const { data = [] } = useNotificaciones(true);
  const marcar = useMarcarLeidas();
  const sinLeer = data.filter((n) => !n.leida_at).length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={sinLeer ? `Avisos: ${sinLeer} sin leer` : "Avisos"}>
          <Bell className="h-5 w-5" />
          {sinLeer > 0 && (
            <span className="absolute -right-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-destructive px-1 text-[0.65rem] font-semibold leading-[1.1rem] text-destructive-foreground">
              {sinLeer > 9 ? "9+" : sinLeer}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-4 py-2">
          <span className="text-sm font-semibold">Avisos</span>
          <Button variant="link" size="sm" className="h-auto p-0" disabled={!sinLeer || marcar.isPending} onClick={() => marcar.mutate(undefined)}>
            Marcar Todo como Leído
          </Button>
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {data.map((n) => (
            <li key={n.id} className={`border-b px-4 py-2 text-sm last:border-0 ${n.leida_at ? "text-muted-foreground" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <span className={n.leida_at ? "" : "font-medium"}>{n.titulo}</span>
                {!n.leida_at && (
                  <Button variant="link" size="sm" className="h-auto shrink-0 p-0 text-xs" onClick={() => marcar.mutate([n.id])}>
                    Leído
                  </Button>
                )}
              </div>
              <div className="text-xs text-muted-foreground">{resumen(n.detalle)}</div>
              <div className="text-xs text-muted-foreground">{fechaHora(n.created_at)}</div>
            </li>
          ))}
          {!data.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Sin avisos.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
