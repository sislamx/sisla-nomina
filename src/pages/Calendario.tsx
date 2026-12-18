import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDatos, useRecargar } from "@/hooks/useDatos";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePermisos } from "@/hooks/usePermisos";
import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";
import { fecha, type Nomina } from "@/lib/nomina";
import { TIP_CALENDARIO } from "@/lib/tips";

const FECHAS: [string, string][] = [
  ["fecha_limite_incidencias", "Límite de Incidencias"],
  ["fecha_entrega_calculo", "Entrega del Cálculo"],
  ["fecha_dispersion", "Dispersión"],
  ["fecha_timbrado", "Timbrado"],
];

/** SISLA agrega un periodo al calendario de una nómina (un periodo por nómina y fecha de inicio). */
function AgregarPeriodo({ empresaId, nominas, onClose }: { empresaId: string; nominas: Nomina[]; onClose: () => void }) {
  const recargar = useRecargar();
  const [v, setV] = useState<Record<string, string>>({ nomina_id: nominas.length === 1 ? nominas[0].id : "" });
  const [guardando, setGuardando] = useState(false);
  const listo = !!v.nomina_id && !!v.periodo_desde && !!v.periodo_hasta && v.periodo_hasta >= v.periodo_desde;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    if (MODO_DEMO) {
      toast.info("Modo demostración: no se guardó.");
      onClose();
      return;
    }
    setGuardando(true);
    const fila = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x || null]));
    const { error } = await supabase.from("nom_calendario").insert({ ...fila, empresa_id: empresaId });
    setGuardando(false);
    if (error) {
      toast.error(error.code === "23505" ? "Ese periodo ya está en el calendario de la nómina." : "No se pudo guardar el periodo.");
      return;
    }
    toast.success("Periodo agregado.");
    await recargar();
    onClose();
  };

  const campo = (k: string, t: string) => (
    <div key={k}>
      <Label htmlFor={`cal-${k}`}>{t}</Label>
      <Input id={`cal-${k}`} type="date" className="mt-1" value={v[k] ?? ""} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} />
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Agregar Periodo</DialogTitle>
          <DialogDescription>Fechas del periodo de una nómina; el cliente las ve en su calendario.</DialogDescription>
        </DialogHeader>
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <Label htmlFor="cal-nomina">Nómina</Label>
            <Select value={v.nomina_id} onValueChange={(x) => setV((y) => ({ ...y, nomina_id: x }))}>
              <SelectTrigger id="cal-nomina" className="mt-1">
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
            {campo("periodo_desde", "Periodo del *")}
            {campo("periodo_hasta", "Al *")}
            {FECHAS.map(([k, t]) => campo(k, t))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
            <Button type="submit" disabled={!listo || guardando}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Calendario() {
  const datos = useDatos();
  const { empresa } = useEmpresa();
  const { opera } = usePermisos();
  const [agregar, setAgregar] = useState(false);
  const nombre = (id: string) => datos.nominas.find((n) => n.id === id)?.nombre ?? "Nómina";
  const filas = [...datos.calendario].sort((a, b) => (a.periodo_desde < b.periodo_desde ? -1 : a.periodo_desde > b.periodo_desde ? 1 : nombre(a.nomina_id).localeCompare(nombre(b.nomina_id))));
  return (
    <>
      <PageHeader titulo="Calendario" nivel={1} tip={TIP_CALENDARIO}>
        {opera && (
          <Button onClick={() => setAgregar(true)} disabled={!datos.nominas.length}>
            <Plus className="mr-1.5 h-4 w-4" />
            Agregar Periodo
          </Button>
        )}
      </PageHeader>
      {datos.ejemplo && <AvisoEjemplo />}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nómina</TableHead>
              <TableHead>Periodo</TableHead>
              {FECHAS.map(([k, t]) => (
                <TableHead key={k}>{t}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filas.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="font-medium">{nombre(f.nomina_id)}</TableCell>
                <TableCell>
                  {fecha(f.periodo_desde)} al {fecha(f.periodo_hasta)}
                </TableCell>
                <TableCell>{fecha(f.fecha_limite_incidencias)}</TableCell>
                <TableCell>{fecha(f.fecha_entrega_calculo)}</TableCell>
                <TableCell>{fecha(f.fecha_dispersion)}</TableCell>
                <TableCell>{fecha(f.fecha_timbrado)}</TableCell>
              </TableRow>
            ))}
            {!filas.length && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {datos.cargando ? "Cargando…" : "Sin fechas registradas."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {agregar && empresa && <AgregarPeriodo empresaId={empresa.id} nominas={datos.nominas} onClose={() => setAgregar(false)} />}
    </>
  );
}
