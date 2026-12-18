import { useState, type FormEvent } from "react";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRecargar } from "@/hooks/useDatos";
import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";
import { OBLIGATORIOS_CALCULO as OBLIGATORIOS, TOTALES_ETIQUETA, faltaCalculo, rutaCalculo } from "@/lib/calculos";
import type { Nomina } from "@/lib/nomina";

/**
 * SISLA sube el cálculo de un periodo (nace como borrador: el cliente no lo ve hasta mandarlo a aprobación).
 * Si ya hay versiones del mismo periodo, la base le pone el siguiente número de versión.
 */
export function SubirCalculo({ empresaId, nominas, onClose }: { empresaId: string; nominas: Nomina[]; onClose: () => void }) {
  const recargar = useRecargar();
  const [nomina, setNomina] = useState(nominas.length === 1 ? nominas[0].id : "");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [totales, setTotales] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const faltan = faltaCalculo({ nomina, desde, hasta, archivo, totales });

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (faltan.length) return;
    if (MODO_DEMO) {
      toast.info("Modo demostración: el cálculo no se guardó.");
      onClose();
      return;
    }
    setGuardando(true);
    try {
      const ruta = rutaCalculo(empresaId, archivo!.name);
      const subida = await supabase.storage.from("nomina").upload(ruta, archivo!, { upsert: false });
      if (subida.error) throw new Error("No se pudo subir el archivo.");
      const t = Object.fromEntries(Object.entries(totales).filter(([, v]) => v !== "" && !Number.isNaN(Number(v))).map(([k, v]) => [k, Number(v)]));
      const { error } = await supabase
        .from("nom_calculos")
        .insert({ empresa_id: empresaId, nomina_id: nomina, periodo_desde: desde, periodo_hasta: hasta, archivo_path: ruta, totales: t, estado: "borrador" });
      if (error) throw new Error("No se pudo guardar el cálculo.");
      toast.success("Cálculo subido como borrador. Ábrelo para mandarlo a aprobación.");
      await recargar();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo subir el cálculo.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Subir Cálculo</DialogTitle>
          <DialogDescription>Queda como borrador; el cliente lo ve cuando lo mandes a aprobación.</DialogDescription>
        </DialogHeader>
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <Label htmlFor="calc-nomina">Nómina</Label>
            <Select value={nomina} onValueChange={setNomina}>
              <SelectTrigger id="calc-nomina" className="mt-1">
                <SelectValue placeholder="Elige la nómina" />
              </SelectTrigger>
              <SelectContent>
                {nominas.map((n) => (
                  <SelectItem key={n.id} value={n.id}>
                    {n.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="calc-desde">Periodo del</Label>
              <Input id="calc-desde" type="date" className="mt-1" value={desde} onChange={(e) => setDesde(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="calc-hasta">Al</Label>
              <Input id="calc-hasta" type="date" className="mt-1" value={hasta} onChange={(e) => setHasta(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {TOTALES_ETIQUETA.map(([k, t]) => (
              <div key={k}>
                <Label htmlFor={`calc-${k}`}>
                  {t}
                  {OBLIGATORIOS.includes(k) && " *"}
                </Label>
                <Input
                  id={`calc-${k}`}
                  type="number"
                  min="0"
                  step={k === "empleados" ? "1" : "0.01"}
                  className="mt-1"
                  value={totales[k] ?? ""}
                  onChange={(e) => setTotales((x) => ({ ...x, [k]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm hover:bg-muted">
            <Upload className="h-4 w-4" aria-hidden />
            {archivo?.name ?? "Archivo del cálculo (PDF o Excel)"}
            <input
              type="file"
              accept="application/pdf,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="sr-only"
              aria-label="Archivo del cálculo"
              onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            />
          </label>
          {!!faltan.length && <p className="text-xs text-muted-foreground">Falta: {faltan.join(", ")}.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
            <Button type="submit" disabled={!!faltan.length || guardando}>
              {guardando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Subir Cálculo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
