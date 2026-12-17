import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDatos } from "@/hooks/useDatos";
import { fecha } from "@/lib/nomina";
import { TIP_CALENDARIO } from "@/lib/tips";

export default function Calendario() {
  const datos = useDatos();
  const nombre = (id: string) => datos.nominas.find((n) => n.id === id)?.nombre ?? "Nómina";
  const filas = [...datos.calendario].sort((a, b) => (a.periodo_desde < b.periodo_desde ? -1 : 1));
  return (
    <>
      <PageHeader titulo="Calendario" nivel={1} tip={TIP_CALENDARIO} />
      {datos.ejemplo && <AvisoEjemplo />}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nómina</TableHead>
              <TableHead>Periodo</TableHead>
              <TableHead>Límite de Incidencias</TableHead>
              <TableHead>Entrega del Cálculo</TableHead>
              <TableHead>Dispersión</TableHead>
              <TableHead>Timbrado</TableHead>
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
                  Sin fechas registradas.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
