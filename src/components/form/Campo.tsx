import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Ícono ⓘ con un texto de ayuda (p. ej. los motivos de baja de la sección 8). */
export function Ayuda({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Ayuda: ${titulo}`}
          className="inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Info className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 space-y-2 text-sm" aria-label={titulo}>
        <p className="font-semibold">{titulo}</p>
        {children}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Campo con su etiqueta, leyenda y, si falta, el mensaje en el propio campo (sección 11: lo que falte se
 * marca en el campo, no en un mensaje al final).
 */
export function Campo({
  id,
  etiqueta,
  leyenda,
  falta,
  ayuda,
  children,
  className,
}: {
  id: string;
  etiqueta: ReactNode;
  leyenda?: ReactNode;
  falta?: string;
  ayuda?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)} data-falta={falta ? "" : undefined}>
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id} className={cn(falta && "text-destructive")}>
          {etiqueta}
        </Label>
        {ayuda}
      </div>
      {children}
      {leyenda && <p className="text-xs text-muted-foreground">{leyenda}</p>}
      {falta && (
        <p id={`${id}-falta`} role="alert" className="text-xs font-medium text-destructive">
          {falta}
        </p>
      )}
    </div>
  );
}

/** Sí / No explícito, sin valor por omisión. */
export function SiNo({
  id,
  valor,
  onChange,
  falta,
  etiqueta,
  si = "Sí",
  no = "No",
}: {
  id: string;
  valor: boolean | null | undefined;
  onChange: (v: boolean) => void;
  falta?: string;
  etiqueta?: string;
  si?: string;
  no?: string;
}) {
  return (
    <div
      role="radiogroup"
      id={id}
      aria-label={etiqueta}
      aria-invalid={!!falta}
      aria-describedby={falta ? `${id}-falta` : undefined}
      className="flex gap-2"
    >
      {[
        { v: true, t: si },
        { v: false, t: no },
      ].map(({ v, t }) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={valor === v}
          onClick={() => onChange(v)}
          className={cn(
            "rounded-md border px-4 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            valor === v ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
            falta && valor == null && "border-destructive",
          )}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

/** Opciones excluyentes en botones (p. ej. Neto / Bruto), sin valor por omisión. */
export function Opciones<T extends string>({
  id,
  valor,
  opciones,
  onChange,
  falta,
  etiqueta,
}: {
  id: string;
  valor: T | null | undefined;
  opciones: { valor: T; etiqueta: string }[];
  onChange: (v: T) => void;
  falta?: string;
  etiqueta?: string;
}) {
  return (
    <div role="radiogroup" id={id} aria-label={etiqueta} aria-invalid={!!falta} className="flex flex-wrap gap-2">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          onClick={() => onChange(o.valor)}
          className={cn(
            "rounded-md border px-4 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            valor === o.valor ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
            falta && !valor && "border-destructive",
          )}
        >
          {o.etiqueta}
        </button>
      ))}
    </div>
  );
}

/** Bloque numerado de un formulario («Bloque 1 — Quién»). */
export function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-4 rounded-lg border bg-card p-5">
      <h3 className="text-base font-semibold">{titulo}</h3>
      {children}
    </section>
  );
}
