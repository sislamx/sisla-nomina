import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EstadoSolicitudBadge, ExtemporaneaBadge } from "@/components/Insignias";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDatos } from "@/hooks/useDatos";
import { usePermisos } from "@/hooks/usePermisos";
import { fecha, folio, type Solicitud, type TipoSolicitud } from "@/lib/nomina";
import { TIP_SOLICITUDES } from "@/lib/tips";

type Pestana = "altas" | "bajas" | "cambios" | "incidencias" | "otras";

const PESTANAS: { valor: Pestana; etiqueta: string; tipos: TipoSolicitud[]; nueva?: { tipo: string; texto: string }[]; proximamente?: boolean }[] = [
  { valor: "altas", etiqueta: "Altas", tipos: ["alta"], nueva: [{ tipo: "alta", texto: "Solicitar Alta" }] },
  {
    valor: "bajas",
    etiqueta: "Bajas y Finiquitos",
    tipos: ["baja"],
    nueva: [
      { tipo: "baja?preaviso=1", texto: "Avisar Baja" },
      { tipo: "baja", texto: "Solicitar Baja" },
    ],
  },
  { valor: "cambios", etiqueta: "Cambios de Salario", tipos: ["cambio_salario"], nueva: [{ tipo: "cambio_salario", texto: "Solicitar Cambio" }] },
  // Fase 2: visible pero deshabilitada.
  { valor: "incidencias", etiqueta: "Incidencias", tipos: ["incidencias"], proximamente: true },
  { valor: "otras", etiqueta: "Otras", tipos: ["otra"], nueva: [{ tipo: "otra", texto: "Nueva Solicitud" }] },
];

/** «Qué falta» si está detenida, documentos resueltos o siguiente paso (sección 4.2). */
function situacion(s: Solicitud) {
  if (s.estado === "falta_informacion") return <span className="text-destructive">{s.nota_sisla}</span>;
  if (s.estado === "pendiente_pago") return s.pago_confirmado_at ? "Pago confirmado; SISLA presenta el aviso al IMSS." : "Confirma el pago para que SISLA presente el aviso al IMSS.";
  if (s.estado === "borrador") return "Completa y envía a SISLA.";
  if (s.estado === "preavisada") return "Completa la solicitud de baja.";
  return null;
}

function Lista({ solicitudes }: { solicitudes: Solicitud[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Folio</TableHead>
            <TableHead>Persona</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Qué Sigue</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {solicitudes.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-mono">{folio(s.folio)}</TableCell>
              <TableCell>{(s.datos.nombre_completo as string) ?? (s.datos.descripcion as string) ?? "—"}</TableCell>
              <TableCell>
                <span className="flex flex-wrap gap-1">
                  <EstadoSolicitudBadge estado={s.estado} />
                  {s.extemporanea && <ExtemporaneaBadge />}
                </span>
              </TableCell>
              <TableCell>{fecha(s.enviada_at ?? s.created_at)}</TableCell>
              <TableCell className="max-w-xs text-sm">{situacion(s)}</TableCell>
              <TableCell className="text-right">
                <Link to={`/solicitudes/${s.id}`} className="text-sm font-medium text-accent hover:underline">
                  Abrir
                </Link>
              </TableCell>
            </TableRow>
          ))}
          {!solicitudes.length && (
            <TableRow>
              <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                Sin solicitudes.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/** Mis solicitudes (sección 4.2): folio, estado, qué falta si está detenida y documentos resueltos. */
export default function Solicitudes() {
  const datos = useDatos();
  const { solicita } = usePermisos();
  const [params, setParams] = useSearchParams();
  const pestana = (PESTANAS.find((p) => p.valor === params.get("pestana") && !p.proximamente)?.valor ?? "altas") as Pestana;
  const actual = PESTANAS.find((p) => p.valor === pestana)!;

  return (
    <>
      <PageHeader titulo="Solicitudes" nivel={1} tip={TIP_SOLICITUDES}>
        {solicita && (
          <div className="flex flex-wrap gap-2">
            {actual.nueva?.map((n, i) => (
              <Button key={n.tipo} asChild variant={i === 0 && actual.nueva!.length > 1 ? "outline" : "default"}>
                <Link to={`/solicitudes/nueva/${n.tipo}`}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  {n.texto}
                </Link>
              </Button>
            ))}
          </div>
        )}
      </PageHeader>
      {datos.ejemplo && <AvisoEjemplo />}
      <Tabs value={pestana} onValueChange={(v) => setParams({ pestana: v }, { replace: true })}>
        <TabsList className="flex-wrap">
          {PESTANAS.map((p) => (
            <TabsTrigger key={p.valor} value={p.valor} disabled={p.proximamente} title={p.proximamente ? "Fase 2" : undefined}>
              {p.etiqueta}
              {p.proximamente && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[10px] font-semibold uppercase">Próximamente</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        {PESTANAS.filter((p) => !p.proximamente).map((p) => (
          <TabsContent key={p.valor} value={p.valor}>
            <Lista solicitudes={datos.solicitudes.filter((s) => p.tipos.includes(s.tipo)).sort((a, b) => b.folio - a.folio)} />
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
