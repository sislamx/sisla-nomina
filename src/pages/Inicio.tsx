import { Link } from "react-router-dom";
import { CalendarDays, CheckSquare, FileText } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EstadoCalculoBadge, EstadoSolicitudBadge, ExtemporaneaBadge } from "@/components/Insignias";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDatos } from "@/hooks/useDatos";
import { usePermisos } from "@/hooks/usePermisos";
import { calculosPorAprobar, proximasFechas, solicitudesAbiertas } from "@/lib/resumen";
import { TIPO_SOLICITUD_ETIQUETA, fecha, folio, moneda } from "@/lib/nomina";
import { hoyMonterrey } from "@/lib/plazos";
import { TIP_INICIO } from "@/lib/tips";

export default function Inicio() {
  const datos = useDatos();
  const { perfil } = usePermisos();
  const hoy = hoyMonterrey();
  const abiertas = solicitudesAbiertas(datos.solicitudes);
  const porAprobar = calculosPorAprobar(datos.calculos);
  const fechas = proximasFechas(datos.calendario, hoy);
  const nombreNomina = (id: string) => datos.nominas.find((n) => n.id === id)?.nombre ?? "Nómina";

  return (
    <>
      <PageHeader titulo={`Hola${perfil ? `, ${perfil.nombre.split(" ")[0]}` : ""}`} nivel={1} tip={TIP_INICIO} />
      {datos.ejemplo && <AvisoEjemplo />}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" aria-hidden /> Solicitudes Abiertas
            </CardTitle>
            <span className="text-2xl font-semibold">{abiertas.length}</span>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {abiertas.slice(0, 5).map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                  <Link to={`/solicitudes/${s.id}`} className="font-medium hover:underline">
                    {folio(s.folio)} · {TIPO_SOLICITUD_ETIQUETA[s.tipo]}
                  </Link>
                  <span className="flex gap-1">
                    {s.extemporanea && <ExtemporaneaBadge />}
                    <EstadoSolicitudBadge estado={s.estado} />
                  </span>
                </li>
              ))}
              {!abiertas.length && <li className="text-muted-foreground">Sin solicitudes abiertas.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckSquare className="h-4 w-4" aria-hidden /> Cálculos por Aprobar
            </CardTitle>
            <span className="text-2xl font-semibold">{porAprobar.length}</span>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {porAprobar.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                  <Link to={`/aprobaciones/${c.id}`} className="font-medium hover:underline">
                    {nombreNomina(c.nomina_id)} · {fecha(c.periodo_desde)} al {fecha(c.periodo_hasta)}
                  </Link>
                  <span className="flex items-center gap-2">
                    <span className="font-mono">{moneda(c.totales.neto)}</span>
                    <EstadoCalculoBadge estado={c.estado} />
                  </span>
                </li>
              ))}
              {!porAprobar.length && <li className="text-muted-foreground">Nada por aprobar.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4" aria-hidden /> Próximas Fechas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {fechas.map((f) => (
                <li key={`${f.nomina_id}-${f.concepto}-${f.fecha}`} className="flex justify-between gap-2">
                  <span>
                    {f.concepto}
                    <span className="block text-xs text-muted-foreground">{nombreNomina(f.nomina_id)}</span>
                  </span>
                  <span className="whitespace-nowrap font-medium">{fecha(f.fecha)}</span>
                </li>
              ))}
              {!fechas.length && <li className="text-muted-foreground">Sin fechas próximas.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
