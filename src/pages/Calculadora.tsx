import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIODICIDAD_ETIQUETA } from "@/lib/nomina";
import { TIP_CALCULADORA } from "@/lib/tips";

export const LEYENDA_CALCULADORA = "Estimado, sujeto a revisión de SISLA";

/** Conceptos que mostrará el estimado. TODO(Nóminas): fórmulas (ISR, subsidio, cuotas IMSS) — aún no se programan. */
const CONCEPTOS = {
  percepciones: ["Sueldo del periodo", "Prima vacacional", "Aguinaldo proporcional"],
  deducciones: ["ISR", "Cuota obrera IMSS", "Crédito INFONAVIT", "Crédito FONACOT"],
};

/** Estructura de la calculadora: captura y conceptos, sin fórmulas todavía. */
export default function Calculadora() {
  const [sueldo, setSueldo] = useState("");
  const [periodicidad, setPeriodicidad] = useState("");
  return (
    <>
      <PageHeader titulo="Calculadora" nivel={1} tip={TIP_CALCULADORA} />
      <p role="note" className="flex items-center gap-2 rounded-md border border-status-warning/50 bg-status-warning-muted p-3 text-sm font-medium dark:bg-status-warning/10">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        {LEYENDA_CALCULADORA}
      </p>
      <div className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="calc-sueldo">Sueldo por periodo</Label>
          <Input id="calc-sueldo" type="number" min="0" step="0.01" value={sueldo} onChange={(e) => setSueldo(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="calc-periodicidad">Periodicidad</Label>
          <Select value={periodicidad} onValueChange={setPeriodicidad}>
            <SelectTrigger id="calc-periodicidad">
              <SelectValue placeholder="Elige" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PERIODICIDAD_ETIQUETA).map(([v, t]) => (
                <SelectItem key={v} value={v}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {(["percepciones", "deducciones"] as const).map((g) => (
          <section key={g} aria-label={g === "percepciones" ? "Percepciones" : "Deducciones"} className="rounded-lg border bg-card p-5">
            <h2 className="mb-3 font-semibold">{g === "percepciones" ? "Percepciones" : "Deducciones"}</h2>
            <ul className="space-y-2 text-sm">
              {CONCEPTOS[g].map((c) => (
                <li key={c} className="flex justify-between">
                  {c}
                  <span className="font-mono text-muted-foreground">—</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Los importes se mostrarán cuando SISLA defina las fórmulas. {LEYENDA_CALCULADORA}.</p>
    </>
  );
}
