import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EstadoSolicitudBadge, ExtemporaneaBadge } from "@/components/Insignias";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePermisos } from "@/hooks/usePermisos";
import { datosEjemplo } from "@/lib/ejemplo";
import { bandejaPorEmpresa } from "@/lib/resumen";
import { TIPO_SOLICITUD_ETIQUETA, fecha, folio } from "@/lib/nomina";
import { TIP_BANDEJA } from "@/lib/tips";

/**
 * Bandeja de SISLA (sección 12.1): solicitudes abiertas por empresa. El nominista abre en «Mis Empresas»
 * (las que tiene asignadas; de hecho sólo ve ésas). Socio y admin abren en «Todas».
 */
export default function Bandeja() {
  const { empresas, elegir } = useEmpresa();
  const { perfil, asignadas } = usePermisos();
  const [vista, setVista] = useState<"mias" | "todas">(perfil?.rol === "nominista" ? "mias" : "todas");

  // ETAPA 1: datos de ejemplo de cada empresa visible. TODO(etapa 2): una consulta a nom_solicitudes.
  const todas = useMemo(() => empresas.flatMap((e) => datosEjemplo(e.id).solicitudes), [empresas]);
  const grupos = bandejaPorEmpresa(todas, { mias: vista === "mias", asignadas });

  return (
    <>
      <PageHeader titulo="Bandeja" nivel={1} tip={TIP_BANDEJA}>
        <ToggleGroup type="single" value={vista} onValueChange={(v) => v && setVista(v as "mias" | "todas")} aria-label="Empresas">
          <ToggleGroupItem value="mias">Mis Empresas</ToggleGroupItem>
          <ToggleGroupItem value="todas">Todas</ToggleGroupItem>
        </ToggleGroup>
      </PageHeader>
      <AvisoEjemplo />
      {!grupos.size && <p className="py-10 text-center text-sm text-muted-foreground">Sin solicitudes abiertas en tus empresas.</p>}
      {empresas
        .filter((e) => grupos.has(e.id))
        .map((e) => (
          <section key={e.id} aria-label={e.nombre_corto} className="space-y-2">
            <h2 className="text-lg font-semibold">{e.nombre_corto}</h2>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Folio</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Persona</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Plazo IMSS</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grupos.get(e.id)!.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono">{folio(s.folio)}</TableCell>
                      <TableCell>{TIPO_SOLICITUD_ETIQUETA[s.tipo]}</TableCell>
                      <TableCell>{(s.datos.nombre_completo as string) ?? "—"}</TableCell>
                      <TableCell>
                        <span className="flex flex-wrap gap-1">
                          <EstadoSolicitudBadge estado={s.estado} />
                          {s.extemporanea && <ExtemporaneaBadge />}
                        </span>
                      </TableCell>
                      <TableCell>{fecha(s.fecha_limite_imss)}</TableCell>
                      <TableCell className="text-right">
                        <Link to={`/solicitudes/${s.id}`} onClick={() => elegir(e.id)} className="text-sm font-medium text-accent hover:underline">
                          Abrir
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        ))}
    </>
  );
}
