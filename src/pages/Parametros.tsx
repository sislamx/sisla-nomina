import { useState } from "react";
import { Lock, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAgregarParametro, useDiaInhabil } from "@/hooks/useConfig";
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useParametros } from "@/hooks/useDatos";
import { usePermisos } from "@/hooks/usePermisos";
import { fecha, moneda } from "@/lib/nomina";
import { TIP_PARAMETROS } from "@/lib/tips";

type Nuevo = { tipo: "jornada" | "salario" | "inhabil"; desde: string; a: string; b: string };

/**
 * Parámetros (nom_parametros y nom_dias_inhabiles). Socio y admin agregan; el nominista los consulta.
 * Una fila nueva por vigencia: una existente nunca se reescribe (lo impide la base).
 */
export default function Parametros() {
  const { data, isLoading } = useParametros();
  const { configura } = usePermisos();
  const agregar = useAgregarParametro();
  const inhabil = useDiaInhabil();
  const [nuevo, setNuevo] = useState<Nuevo | null>(null);
  const abrir = (tipo: Nuevo["tipo"]) => setNuevo({ tipo, desde: "", a: "", b: "" });
  const listo = nuevo && nuevo.desde && nuevo.a.trim() && (nuevo.tipo !== "salario" || nuevo.b.trim());
  const guardar = () => {
    if (!nuevo) return;
    const fin = { onSuccess: () => setNuevo(null) };
    if (nuevo.tipo === "inhabil") inhabil.mutate({ fecha: nuevo.desde, descripcion: nuevo.a.trim() }, fin);
    else if (nuevo.tipo === "jornada") agregar.mutate({ clave: "jornada_maxima_semanal", vigente_desde: nuevo.desde, valor: Number(nuevo.a) }, fin);
    else agregar.mutate({ clave: "salario_minimo", vigente_desde: nuevo.desde, valor: { general: Number(nuevo.a), frontera_norte: Number(nuevo.b) } }, fin);
  };
  const Agregar = ({ tipo, texto }: { tipo: Nuevo["tipo"]; texto: string }) =>
    configura ? (
      <Button size="sm" variant="outline" onClick={() => abrir(tipo)}>
        <Plus className="mr-1 h-4 w-4" />
        {texto}
      </Button>
    ) : null;
  const jornada = (data?.parametros ?? []).filter((p) => p.clave === "jornada_maxima_semanal").sort((a, b) => (a.vigente_desde < b.vigente_desde ? -1 : 1));
  const minimos = (data?.parametros ?? []).filter((p) => p.clave === "salario_minimo").sort((a, b) => (a.vigente_desde < b.vigente_desde ? -1 : 1));
  return (
    <>
      <PageHeader titulo="Parámetros" nivel={1} tip={TIP_PARAMETROS} />
      {configura ? (
        <p className="text-sm text-muted-foreground">Un cambio de valor se agrega como una vigencia nueva; la historia no se reescribe.</p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Lock className="h-4 w-4" aria-hidden /> Sólo lectura: los parámetros los editan un socio o un admin.
        </p>
      )}
      {isLoading ? null : (
        <div className="grid gap-6 lg:grid-cols-3">
          <section aria-label="Jornada máxima semanal" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Jornada Máxima Semanal</h2>
              <Agregar tipo="jornada" texto="Nueva Vigencia" />
            </div>
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Desde</TableHead>
                    <TableHead className="text-right">Horas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jornada.map((p) => (
                    <TableRow key={p.vigente_desde}>
                      <TableCell>{fecha(p.vigente_desde)}</TableCell>
                      <TableCell className="text-right">{String(p.valor)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
          <section aria-label="Salario mínimo" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Salario Mínimo Diario</h2>
              <Agregar tipo="salario" texto="Nueva Vigencia" />
            </div>
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Desde</TableHead>
                    <TableHead className="text-right">General</TableHead>
                    <TableHead className="text-right">Frontera Norte</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {minimos.map((p) => {
                    const v = p.valor as Record<string, number>;
                    return (
                      <TableRow key={p.vigente_desde}>
                        <TableCell>{fecha(p.vigente_desde)}</TableCell>
                        <TableCell className="text-right font-mono">{moneda(v.general)}</TableCell>
                        <TableCell className="text-right font-mono">{moneda(v.frontera_norte)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </section>
          <section aria-label="Días inhábiles" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Días Inhábiles</h2>
              <Agregar tipo="inhabil" texto="Agregar Día" />
            </div>
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Descripción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.inhabiles ?? []).map((d) => (
                    <TableRow key={d.fecha}>
                      <TableCell>{fecha(d.fecha)}</TableCell>
                      <TableCell>{d.descripcion}</TableCell>
                      {configura && (
                        <TableCell className="w-10">
                          <Button variant="ghost" size="sm" aria-label={`Quitar ${d.descripcion}`} disabled={inhabil.isPending} onClick={() => inhabil.mutate({ fecha: d.fecha, desactivar: true })}>
                            <X className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {!data?.inhabiles.length && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center text-muted-foreground">
                        Sin días inhábiles registrados.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </section>
        </div>
      )}
      <Dialog open={!!nuevo} onOpenChange={(o) => !o && setNuevo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{nuevo?.tipo === "inhabil" ? "Agregar Día Inhábil" : nuevo?.tipo === "jornada" ? "Nueva Vigencia de Jornada Máxima" : "Nueva Vigencia de Salario Mínimo"}</DialogTitle>
            {nuevo?.tipo !== "inhabil" && <DialogDescription>Se agrega una fila nueva desde la fecha indicada; las anteriores no cambian.</DialogDescription>}
          </DialogHeader>
          {nuevo && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                guardar();
              }}
            >
              <div>
                <Label htmlFor="param-desde">{nuevo.tipo === "inhabil" ? "Fecha" : "Vigente Desde"}</Label>
                <Input id="param-desde" className="mt-1" type="date" value={nuevo.desde} onChange={(e) => setNuevo({ ...nuevo, desde: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="param-a">{nuevo.tipo === "inhabil" ? "Descripción" : nuevo.tipo === "jornada" ? "Horas por Semana" : "General (pesos por día)"}</Label>
                <Input id="param-a" className="mt-1" type={nuevo.tipo === "inhabil" ? "text" : "number"} step="any" value={nuevo.a} onChange={(e) => setNuevo({ ...nuevo, a: e.target.value })} />
              </div>
              {nuevo.tipo === "salario" && (
                <div>
                  <Label htmlFor="param-b">Zona Libre de la Frontera Norte (pesos por día)</Label>
                  <Input id="param-b" className="mt-1" type="number" step="any" value={nuevo.b} onChange={(e) => setNuevo({ ...nuevo, b: e.target.value })} />
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setNuevo(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={!listo || agregar.isPending || inhabil.isPending}>
                  Guardar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
