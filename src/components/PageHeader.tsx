import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Ayuda de una página: un texto y/o pasos numerados. Se muestra en el ícono ⓘ junto al título
 * (PageHeader) y en grande cuando la página aún no tiene datos (TipVacio).
 *
 * Uso:
 *   const TIP: Tip = { pasos: ["Primero…", "Después…"] };
 *   <PageHeader titulo="Mi Página" nivel={1} tip={TIP}><Button>Acción</Button></PageHeader>
 *   {sinDatos ? <TipVacio tip={TIP} /> : <Tabla />}
 */
export type Tip = { texto?: ReactNode; pasos?: ReactNode[] };

/** Tiempo para mover el mouse del ícono al recuadro sin que se cierre. */
const ESPERA_CIERRE = 200;

function ContenidoTip({ tip, grande = false }: { tip: Tip; grande?: boolean }) {
  return (
    <>
      {tip.texto && <p className={cn(grande ? "text-sm" : "text-sm text-muted-foreground")}>{tip.texto}</p>}
      {!!tip.pasos?.length &&
        (grande ? (
          <ol className="space-y-3 text-left">
            {tip.pasos.map((p, i) => (
              <li key={i} className="flex items-start gap-3 text-sm">
                <span
                  aria-hidden
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-muted text-xs font-semibold text-foreground"
                >
                  {i + 1}
                </span>
                <span className="pt-0.5">{p}</span>
              </li>
            ))}
          </ol>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm marker:text-muted-foreground">
            {tip.pasos.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ol>
        ))}
    </>
  );
}

/** Ícono ⓘ que abre «Cómo funciona»: al pasar el mouse, al picarlo o con Enter/Espacio; Esc lo cierra. */
export function TipIcono({ tip, titulo = "Cómo funciona" }: { tip: Tip; titulo?: string }) {
  const [abierto, setAbierto] = useState(false);
  /** Abierto con clic o teclado: no se cierra al quitar el mouse. */
  const [fijo, setFijo] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout>>();
  const cancelarCierre = () => clearTimeout(temporizador.current);
  useEffect(() => cancelarCierre, []);

  const cambiar = (o: boolean) => {
    cancelarCierre();
    setAbierto(o);
    setFijo(o);
  };
  const alternar = () => {
    // Si ya estaba abierto sólo por el mouse, el clic lo deja fijo en vez de cerrarlo.
    if (abierto && !fijo) setFijo(true);
    else cambiar(!abierto);
  };
  const entrar = () => {
    cancelarCierre();
    setAbierto(true);
  };
  const salir = () => {
    if (fijo) return;
    cancelarCierre();
    temporizador.current = setTimeout(() => setAbierto(false), ESPERA_CIERRE);
  };

  return (
    <Popover open={abierto} onOpenChange={cambiar}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Cómo funciona"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onMouseEnter={entrar}
          onMouseLeave={salir}
          onClick={(e: MouseEvent) => {
            e.preventDefault(); // el abrir/cerrar lo maneja `alternar`, no Radix
            alternar();
          }}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault(); // evita el clic nativo (si no, se abriría y cerraría)
              alternar();
            }
          }}
        >
          <Info className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 space-y-2"
        aria-label={titulo}
        onMouseEnter={entrar}
        onMouseLeave={salir}
        // El foco se queda en el ícono: así Enter vuelve a cerrar y abrir con el mouse no lo mueve.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <p className="text-sm font-semibold">{titulo}</p>
        <ContenidoTip tip={tip} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Encabezado de página: título (h1/h2), `junto` (p. ej. PruebaBadge), ícono ⓘ con el tip y, a la
 * derecha, `children` (botones y filtros de la página).
 */
export function PageHeader({
  titulo,
  tip,
  nivel = 2,
  junto,
  children,
}: {
  titulo: ReactNode;
  tip?: Tip;
  nivel?: 1 | 2;
  junto?: ReactNode;
  children?: ReactNode;
}) {
  const H = nivel === 1 ? "h1" : "h2";
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <H className="text-2xl font-semibold">{titulo}</H>
        {junto}
        {tip && <TipIcono tip={tip} />}
      </div>
      {children}
    </div>
  );
}

/** El tip en grande y centrado, para cuando la página aún no tiene datos. */
export function TipVacio({ tip, titulo = "Cómo funciona" }: { tip: Tip; titulo?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-10 text-center text-foreground" role="note" aria-label={titulo}>
      <Info className="h-10 w-10 text-muted-foreground" aria-hidden />
      <p className="text-base font-semibold">{titulo}</p>
      <ContenidoTip tip={tip} grande />
    </div>
  );
}
