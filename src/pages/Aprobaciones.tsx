import { Link } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EstadoCalculoBadge } from "@/components/Insignias";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDatos } from "@/hooks/useDatos";
import { fecha, moneda } from "@/lib/nomina";
import { TIP_APROBACIONES } from "@/lib/tips";

/** Cálculos de nómina enviados por SISLA. El cliente sólo ve los que ya no están en borrador (RLS). */
export default function Aprobaciones() {
  const datos = useDatos();
  const nombre = (id: string) => datos.nominas.find((n) => n.id === id)?.nombre ?? "Nómina";
  const calculos = [...datos.calculos].sort((a, b) => (a.periodo_desde < b.periodo_desde ? 1 : a.periodo_desde > b.periodo_desde ? -1 : b.version - a.version));
  return (
    <>
      <PageHeader titulo="Aprobaciones" nivel={1} tip={TIP_APROBACIONES} />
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
            {calculos.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{nombre(c.nomina_id)}</TableCell>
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
            ))}
            {!calculos.length && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  Sin cálculos.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
