import { useState } from "react";
import { ChevronDown, Download, Megaphone, ShieldAlert } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { SemaforoBadge } from "@/components/Insignias";
import { cn } from "@/lib/utils";
import { semaforo } from "@/lib/resumen";
import { descargar } from "@/lib/storage";
import { fecha, type Aviso, type Documento, type Empresa, type RegistroPatronal, type Vigencia } from "@/lib/nomina";

/** Avisos tipo banner (p. ej. la reforma de jornada, con liga al decreto y al memorándum de SISLA). */
export function Avisos({ avisos }: { avisos: Aviso[] }) {
  if (!avisos.length) return null;
  return (
    <div className="space-y-2">
      {avisos.map((a) => (
        <div key={a.id} role="status" className="flex gap-3 rounded-lg border border-status-info/40 bg-status-info-muted p-4 text-sm dark:bg-status-info/10">
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-status-info" aria-hidden />
          <div className="space-y-1">
            <p className="font-semibold">{a.titulo}</p>
            {a.texto && <p>{a.texto}</p>}
            {!!a.ligas.length && (
              <p className="flex flex-wrap gap-3">
                {a.ligas.map((l) => (
                  <a key={l.url + l.texto} href={l.url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                    {l.texto}
                  </a>
                ))}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="text-sm">{children || "—"}</dd>
    </div>
  );
}

/**
 * Bloque de empresa (sección 4.1), de consulta y plegado por omisión: datos patronales, contacto del buzón
 * IMSS, vigencias con semáforo y documentos. NUNCA muestra CIEC, e.firma ni accesos a portales.
 */
export function BloqueEmpresa({
  empresa,
  registros,
  vigencias,
  documentos,
  hoy,
  ejemplo,
}: {
  empresa: Empresa;
  registros: RegistroPatronal[];
  vigencias: Vigencia[];
  documentos: Documento[];
  hoy: string;
  ejemplo: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const urgentes = vigencias.filter((v) => semaforo(v.vence, hoy) !== "verde").length;
  return (
    <Collapsible open={abierto} onOpenChange={setAbierto} className="rounded-lg border bg-card">
      <CollapsibleTrigger asChild>
        <button type="button" className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left" aria-label="Datos de la Empresa">
          <span>
            <span className="font-semibold">Datos de la Empresa</span>
            <span className="ml-2 text-sm text-muted-foreground">{empresa.razon_social}</span>
          </span>
          <span className="flex items-center gap-2 text-sm">
            {urgentes > 0 && <SemaforoBadge valor="amarillo" />}
            <ChevronDown className={cn("h-4 w-4 transition-transform", abierto && "rotate-180")} aria-hidden />
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-6 border-t px-5 py-4">
        <section aria-label="Datos Patronales" className="space-y-3">
          <h3 className="text-sm font-semibold">Datos Patronales</h3>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Dato etiqueta="Razón Social">{empresa.razon_social}</Dato>
            <Dato etiqueta="RFC">
              <span className="font-mono">{empresa.rfc}</span>
            </Dato>
            <Dato etiqueta="Domicilio ante el IMSS">{empresa.domicilio_imss}</Dato>
            <Dato etiqueta="Contacto del Buzón IMSS">
              {empresa.buzon_imss_contacto}
              {empresa.buzon_imss_correo && <span className="block text-xs text-muted-foreground">{empresa.buzon_imss_correo}</span>}
            </Dato>
          </dl>
          <ul className="space-y-1 text-sm">
            {registros.map((r) => (
              <li key={r.id}>
                Registro patronal <span className="font-mono font-medium">{r.registro_patronal}</span> · {r.estado} · prima de riesgo{" "}
                <span className="font-mono">{r.prima_riesgo != null ? `${r.prima_riesgo.toFixed(5)} %` : "—"}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-label="Vigencias" className="space-y-2">
            <h3 className="text-sm font-semibold">Vigencias</h3>
            <ul className="divide-y rounded-md border text-sm">
              {vigencias.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span>
                    {v.concepto}
                    <span className="block text-xs text-muted-foreground">Vence el {fecha(v.vence)}</span>
                  </span>
                  <SemaforoBadge valor={semaforo(v.vence, hoy)} />
                </li>
              ))}
              {!vigencias.length && <li className="px-3 py-2 text-muted-foreground">Sin vigencias registradas.</li>}
            </ul>
          </section>

          <section aria-label="Documentos" className="space-y-2">
            <h3 className="text-sm font-semibold">Documentos</h3>
            <ul className="divide-y rounded-md border text-sm">
              {documentos.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  {d.nombre}
                  <Button variant="ghost" size="sm" onClick={() => descargar(d.archivo_path, ejemplo)} aria-label={`Descargar ${d.nombre}`}>
                    <Download className="h-4 w-4" />
                  </Button>
                </li>
              ))}
              {!documentos.length && <li className="px-3 py-2 text-muted-foreground">Sin documentos.</li>}
            </ul>
          </section>
        </div>

        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldAlert className="h-4 w-4" aria-hidden />
          Las credenciales de acceso (CIEC, e.firma y portales) no se muestran: se quedan sólo del lado de SISLA.
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}
