import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EstadoCalculoBadge } from "@/components/Insignias";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useDatos } from "@/hooks/useDatos";
import { usePermisos } from "@/hooks/usePermisos";
import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";
import { filasTotales } from "@/lib/calculos";
import { fecha, moneda } from "@/lib/nomina";
import { TIP_APROBACIONES } from "@/lib/tips";

/**
 * /aprobaciones/:id — destino de la liga del correo. La aprobación se hace aquí, con sesión: sólo quien tiene
 * puede_aprobar en la empresa (la base lo vuelve a exigir y sella quién y cuándo).
 */
export default function AprobacionDetalle() {
  const { id } = useParams<{ id: string }>();
  const datos = useDatos();
  const { aprueba } = usePermisos();
  const c = datos.calculos.find((x) => x.id === id);
  const [comentario, setComentario] = useState("");
  const [trabajando, setTrabajando] = useState(false);

  if (!c) {
    return (
      <>
        <PageHeader titulo="Cálculo" nivel={1} />
        <p className="text-sm text-muted-foreground">No se encontró el cálculo o no tienes acceso a él.</p>
      </>
    );
  }

  const responder = async (aprobar: boolean) => {
    setTrabajando(true);
    let error: unknown = null;
    if (!datos.ejemplo && !MODO_DEMO) {
      ({ error } = await supabase.rpc("nom_responder_calculo", { _calculo: c.id, _aprobar: aprobar, _comentario: comentario.trim() || null }));
    }
    setTrabajando(false);
    if (error) toast.error("No se pudo registrar tu respuesta.");
    else toast.success(`${aprobar ? "Cálculo aprobado." : "Cambios solicitados."}${datos.ejemplo ? " (Datos de ejemplo: no se guardó.)" : ""}`);
  };

  const nomina = datos.nominas.find((n) => n.id === c.nomina_id)?.nombre ?? "Nómina";
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link to="/aprobaciones">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Aprobaciones
        </Link>
      </Button>
      <PageHeader titulo={`${nomina} · ${fecha(c.periodo_desde)} al ${fecha(c.periodo_hasta)}`} nivel={1} tip={TIP_APROBACIONES}>
        <EstadoCalculoBadge estado={c.estado} />
      </PageHeader>
      {datos.ejemplo && <AvisoEjemplo />}
      <p className="text-sm text-muted-foreground">Versión {c.version}</p>
      <dl className="grid gap-3 rounded-lg border bg-card p-5 sm:grid-cols-3">
        {filasTotales(c.totales).map((t) => (
          <div key={t.clave}>
            <dt className="text-xs text-muted-foreground">{t.etiqueta}</dt>
            <dd className={`font-mono ${t.clave === "neto" ? "text-xl font-semibold" : ""}`}>{t.clave === "empleados" ? t.valor : moneda(t.valor)}</dd>
          </div>
        ))}
      </dl>
      {c.comentario_cliente && (
        <p className="text-sm">
          <span className="font-medium">Comentario:</span> {c.comentario_cliente}
        </p>
      )}
      {c.estado === "reemplazado" && (
        <p role="note" className="rounded-md border bg-muted/50 p-3 text-sm">
          Esta versión fue reemplazada por una más nueva del mismo periodo y ya no se aprueba.{" "}
          {(() => {
            const vigente = datos.calculos
              .filter((x) => x.nomina_id === c.nomina_id && x.periodo_desde === c.periodo_desde && x.periodo_hasta === c.periodo_hasta && x.estado !== "reemplazado")
              .sort((x, y) => y.version - x.version)[0];
            return vigente ? (
              <Link to={`/aprobaciones/${vigente.id}`} className="font-medium text-accent hover:underline">
                Ver la versión vigente ({vigente.version})
              </Link>
            ) : null;
          })()}
        </p>
      )}
      {c.estado === "aprobado" && (
        <p className="text-sm">
          Aprobado por {c.aprobado_por} el {fecha(c.aprobado_at)}.
        </p>
      )}
      {c.estado === "pendiente_aprobacion" &&
        (aprueba ? (
          <div className="max-w-xl space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="comentario">Comentario (obligatorio si pides cambios)</Label>
              <Textarea id="comentario" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => responder(true)} disabled={trabajando}>
                <Check className="mr-1.5 h-4 w-4" /> Aprobar
              </Button>
              <Button variant="outline" onClick={() => responder(false)} disabled={trabajando || !comentario.trim()}>
                <MessageSquare className="mr-1.5 h-4 w-4" /> Pedir Cambios
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Tu usuario no tiene permiso para aprobar cálculos de esta empresa.</p>
        ))}
    </>
  );
}
