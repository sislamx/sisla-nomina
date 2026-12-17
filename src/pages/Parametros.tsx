import { Lock } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useParametros } from "@/hooks/useDatos";
import { usePermisos } from "@/hooks/usePermisos";
import { fecha, moneda } from "@/lib/nomina";
import { TIP_PARAMETROS } from "@/lib/tips";

/**
 * Parámetros (nom_parametros y nom_dias_inhabiles). Los edita un socio; el resto los consulta.
 * TODO(etapa 2): formulario del socio para agregar una vigencia nueva y días inhábiles.
 */
export default function Parametros() {
  const { data, isLoading } = useParametros();
  const { socio } = usePermisos();
  const jornada = (data?.parametros ?? []).filter((p) => p.clave === "jornada_maxima_semanal").sort((a, b) => (a.vigente_desde < b.vigente_desde ? -1 : 1));
  const minimos = (data?.parametros ?? []).filter((p) => p.clave === "salario_minimo").sort((a, b) => (a.vigente_desde < b.vigente_desde ? -1 : 1));
  return (
    <>
      <PageHeader titulo="Parámetros" nivel={1} tip={TIP_PARAMETROS} />
      {!socio && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Lock className="h-4 w-4" aria-hidden /> Sólo lectura: los parámetros los edita un socio.
        </p>
      )}
      {isLoading ? null : (
        <div className="grid gap-6 lg:grid-cols-3">
          <section aria-label="Jornada máxima semanal" className="space-y-2">
            <h2 className="font-semibold">Jornada Máxima Semanal</h2>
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
            <h2 className="font-semibold">Salario Mínimo Diario</h2>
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
            <h2 className="font-semibold">Días Inhábiles</h2>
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
    </>
  );
}
