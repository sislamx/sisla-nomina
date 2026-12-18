import { useState } from "react";
import { Check, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCambiosPendientes, useResolverCambio } from "@/hooks/useConfig";
import { TABLA_ETIQUETA, etiquetaCampo, textoValor, type CambioPropuesto } from "@/lib/edicion";

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Monterrey" }).format(new Date(iso));

/**
 * Cambios por Aprobar (socio y admin): lo que un nominista propuso sobre datos que ya tenían valor. Al aprobar, el
 * servidor aplica el cambio; al rechazar, el motivo es obligatorio. Todo avisa y queda en bitácora.
 */
export default function CambiosPorAprobar() {
  const { data = [], isLoading } = useCambiosPendientes(null);
  const resolver = useResolverCambio();
  const [rechazo, setRechazo] = useState<{ cambio: CambioPropuesto; motivo: string } | null>(null);
  return (
    <>
      <PageHeader titulo="Cambios por Aprobar" nivel={1} />
      <p className="text-sm text-muted-foreground">Cambios propuestos por noministas a datos de empresa que ya tenían valor. No se aplican hasta que los apruebes.</p>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Empresa</TableHead>
              <TableHead>Sección</TableHead>
              <TableHead>Campo</TableHead>
              <TableHead>Valor Actual</TableHead>
              <TableHead>Propuesto</TableHead>
              <TableHead>Propuso</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.empresa ?? "—"}</TableCell>
                <TableCell>{TABLA_ETIQUETA[c.tabla]}</TableCell>
                <TableCell>{etiquetaCampo(c.campo)}</TableCell>
                <TableCell className="max-w-48 break-words">{textoValor(c.valor_anterior)}</TableCell>
                <TableCell className="max-w-48 break-words font-medium">{textoValor(c.valor_propuesto)}</TableCell>
                <TableCell>
                  {c.proponente ?? "—"}
                  <span className="block text-xs text-muted-foreground">{fechaHora(c.propuesto_at)}</span>
                </TableCell>
                <TableCell className="space-x-1 whitespace-nowrap text-right">
                  <Button size="sm" disabled={resolver.isPending} onClick={() => resolver.mutate({ id: c.id, aprobar: true })}>
                    <Check className="mr-1 h-4 w-4" />
                    Aprobar
                  </Button>
                  <Button size="sm" variant="outline" disabled={resolver.isPending} onClick={() => setRechazo({ cambio: c, motivo: "" })}>
                    <X className="mr-1 h-4 w-4" />
                    Rechazar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!isLoading && !data.length && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No hay cambios por aprobar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!rechazo} onOpenChange={(o) => !o && setRechazo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rechazar Cambio</DialogTitle>
            <DialogDescription>
              {rechazo && `${rechazo.cambio.empresa ?? ""} · ${etiquetaCampo(rechazo.cambio.campo)}: ${textoValor(rechazo.cambio.valor_propuesto)}`}
            </DialogDescription>
          </DialogHeader>
          {rechazo && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                resolver.mutate({ id: rechazo.cambio.id, aprobar: false, motivo: rechazo.motivo.trim() }, { onSuccess: () => setRechazo(null) });
              }}
            >
              <div>
                <Label htmlFor="motivo-rechazo">Motivo del Rechazo (obligatorio)</Label>
                <Textarea id="motivo-rechazo" className="mt-1" value={rechazo.motivo} onChange={(e) => setRechazo({ ...rechazo, motivo: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setRechazo(null)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="destructive" disabled={!rechazo.motivo.trim() || resolver.isPending}>
                  Rechazar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
