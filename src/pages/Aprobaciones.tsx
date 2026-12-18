import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Upload } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EstadoCalculoBadge } from "@/components/Insignias";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDatos } from "@/hooks/useDatos";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePermisos } from "@/hooks/usePermisos";
import { SubirCalculo } from "@/components/calculos/SubirCalculo";
import { porPeriodo } from "@/lib/calculos";
import { cn } from "@/lib/utils";
import { fecha, moneda, type Calculo } from "@/lib/nomina";
import { TIP_APROBACIONES } from "@/lib/tips";

/**
 * Cálculos de nómina enviados por SISLA: por periodo se ve la versión vigente y, como historial, las
 * reemplazadas. El cliente nunca ve borradores (RLS).
 */
export default function Aprobaciones() {
  const datos = useDatos();
  const { empresa } = useEmpresa();
  const { opera } = usePermisos();
  const [subir, setSubir] = useState(false);
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const nombre = (id: string) => datos.nominas.find((n) => n.id === id)?.nombre ?? "Nómina";
  const periodos = porPeriodo(datos.calculos);

  const fila = (c: Calculo, historial: boolean) => (
    <TableRow key={c.id} className={cn(historial && "bg-muted/40 text-muted-foreground")}>
      <TableCell className={cn("font-medium", historial && "pl-10 font-normal")}>{historial ? "Versión anterior" : nombre(c.nomina_id)}</TableCell>
      <TableCell>
        {fecha(c.periodo_desde)} al {fecha(c.periodo_hasta)}
      </TableCell>
      <TableCell className="text-center">{c.version}</TableCell>
      <TableCell className="text-right font-mono">{moneda(c.totales.neto)}</TableCell>
      <TableCell>
        <EstadoCalculoBadge estado={c.estado} />
      </TableCell>
      <TableCell className="text-right">
        <Link to={`/aprobaciones/${c.id}`} className="text-sm font-medium text-accent hover:underline">
          Abrir
        </Link>
      </TableCell>
    </TableRow>
  );

  return (
    <>
      <PageHeader titulo="Aprobaciones" nivel={1} tip={TIP_APROBACIONES}>
        {opera && (
          <Button onClick={() => setSubir(true)} disabled={!datos.nominas.length} title={datos.nominas.length ? undefined : "La empresa no tiene nóminas"}>
            <Upload className="mr-1.5 h-4 w-4" />
            Subir Cálculo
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
              <TableHead className="text-center">Versión</TableHead>
              <TableHead className="text-right">Neto</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {periodos.map((p) => {
              const abierto = abiertos.has(p.clave);
              return (
                <Fragment key={p.clave}>
                  {p.vigente && fila(p.vigente, false)}
                  {!!p.reemplazadas.length && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-expanded={abierto}
                          onClick={() =>
                            setAbiertos((s) => {
                              const n = new Set(s);
                              if (abierto) n.delete(p.clave);
                              else n.add(p.clave);
                              return n;
                            })
                          }
                        >
                          <ChevronRight className={cn("mr-1 h-4 w-4 transition-transform", abierto && "rotate-90")} />
                          {p.reemplazadas.length === 1 ? "1 versión reemplazada" : `${p.reemplazadas.length} versiones reemplazadas`}
                        </Button>
                      </TableCell>
                    </TableRow>
                  )}
                  {abierto && p.reemplazadas.map((c) => fila(c, true))}
                </Fragment>
              );
            })}
            {!periodos.length && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {datos.cargando ? "Cargando…" : "Sin cálculos."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {subir && empresa && <SubirCalculo empresaId={empresa.id} nominas={datos.nominas} onClose={() => setSubir(false)} />}
    </>
  );
}
