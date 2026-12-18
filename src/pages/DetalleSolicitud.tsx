import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EstadoSolicitudBadge, ExtemporaneaBadge } from "@/components/Insignias";
import { EditorSolicitud } from "@/components/solicitudes/EditorSolicitud";
import { ContadorBaja } from "@/components/solicitudes/FormularioBaja";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDatos, useInhabiles, useRecargar } from "@/hooks/useDatos";
import { usePermisos } from "@/hooks/usePermisos";
import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";
import { descargar } from "@/lib/storage";
import { actualizarSolicitud, subirArchivoSolicitud } from "@/lib/solicitudes";
import { ACCION_ETIQUETA, EDITABLES, acciones, type Accion } from "@/lib/transiciones";
import { hoyMonterrey } from "@/lib/plazos";
import { ESTADOS_ABIERTOS, MOTIVO_BAJA_ETIQUETA, PERIODICIDAD_ETIQUETA, TIPO_SOLICITUD_ETIQUETA, fecha, folio, moneda, type MotivoBaja, type Periodicidad, type Solicitud } from "@/lib/nomina";
import { TIP_SOLICITUDES } from "@/lib/tips";

/** Resumen de sólo lectura de lo capturado (lo que ya no se edita). */
function Resumen({ s }: { s: Solicitud }) {
  const d = s.datos;
  const filas: [string, string][] = [];
  const poner = (t: string, v: unknown) => v != null && v !== "" && filas.push([t, String(v)]);
  poner("Nombre", d.nombre_completo);
  if (s.tipo === "alta") {
    poner("Primer día", fecha(d.primer_dia as string));
    poner("Puesto", d.puesto);
    poner("Sueldo", `${moneda(d.sueldo as number)} ${d.periodicidad ? PERIODICIDAD_ETIQUETA[d.periodicidad as Periodicidad].toLowerCase() : ""} (${d.monto_es ?? "—"})`);
    poner("Sale a comer", d.sale_a_comer === true ? "Sí" : d.sale_a_comer === false ? "No" : null);
  }
  if (s.tipo === "baja") {
    poner("Último día", fecha(d.ultimo_dia as string));
    poner("Motivo", d.motivo ? MOTIVO_BAJA_ETIQUETA[d.motivo as MotivoBaja] : null);
    poner("Observaciones", d.observaciones);
    poner("Cálculo para", d.para_cuando ? fecha(d.para_cuando as string) : null);
  }
  if (s.tipo === "cambio_salario") {
    poner("Nuevo sueldo", moneda(d.nuevo_sueldo as number));
    poner("A partir de", fecha(d.desde as string));
  }
  poner("Descripción", d.descripcion);
  return (
    <dl className="grid gap-3 rounded-lg border bg-card p-5 sm:grid-cols-2">
      {filas.map(([t, v]) => (
        <div key={t}>
          <dt className="text-xs text-muted-foreground">{t}</dt>
          <dd className="text-sm">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Cambios de estado según la acción. La base vuelve a exigir cada transición y sus requisitos. */
const DESTINO: Partial<Record<Accion, Solicitud["estado"]>> = {
  tomar: "en_calculo",
  pedir_informacion: "falta_informacion",
  subir_documento: "pendiente_pago",
  presentar_imss: "presentada_imss",
  cerrar: "cerrada",
  cancelar: "cancelada",
};

export default function DetalleSolicitud() {
  const { id } = useParams<{ id: string }>();
  const datos = useDatos();
  const recargar = useRecargar();
  const inhabiles = useInhabiles();
  const { opera, solicita } = usePermisos();
  const s = datos.solicitudes.find((x) => x.id === id);
  const [dialogo, setDialogo] = useState<Accion | null>(null);
  const [nota, setNota] = useState("");
  const [archivos, setArchivos] = useState<Record<string, File | undefined>>({});
  const [trabajando, setTrabajando] = useState(false);

  if (!s) {
    return (
      <>
        <PageHeader titulo="Solicitud" nivel={1} />
        <p className="text-sm text-muted-foreground">{datos.cargando ? "Cargando…" : "No se encontró la solicitud o no tienes acceso a ella."}</p>
      </>
    );
  }

  const disponibles = acciones(s, { opera, solicita }).filter((a) => a !== "editar" && a !== "enviar");
  const editable = (solicita || opera) && EDITABLES.includes(s.estado);
  const ultimoDia = s.tipo === "baja" && typeof s.datos.ultimo_dia === "string" ? s.datos.ultimo_dia : null;

  const ejecutar = async (accion: Accion) => {
    setTrabajando(true);
    try {
      if (accion === "confirmar_pago") {
        if (!datos.ejemplo && !MODO_DEMO) {
          const { error } = await supabase.rpc("nom_confirmar_pago", { _solicitud: s.id });
          if (error) throw error;
        }
      } else {
        const cambios: Record<string, unknown> = { estado: DESTINO[accion] };
        if (accion === "pedir_informacion") cambios.nota_sisla = nota.trim();
        const subir = async (clave: string, carpeta: "solicitudes" | "imss") => {
          const f = archivos[clave];
          if (!f) throw new Error("Falta adjuntar el documento.");
          const ruta = await subirArchivoSolicitud(s.empresa_id, f, datos.ejemplo, carpeta);
          if (!ruta) throw new Error("No se pudo subir el documento.");
          return ruta;
        };
        if (accion === "subir_documento") cambios.documento_path = await subir("documento", "solicitudes");
        // Presentada ante el IMSS: con su acuse. Cerrar: la baja con la carta firmada (y el acuse si faltara).
        if (accion === "presentar_imss") cambios.acuse_imss_path = await subir("acuse", "imss");
        if (accion === "cerrar") {
          if (!s.acuse_imss_path && s.tipo !== "otra") cambios.acuse_imss_path = await subir("acuse", "imss");
          if (s.tipo === "baja") cambios.carta_firmada_path = await subir("carta", "imss");
        }
        const r = await actualizarSolicitud(s.id, cambios, datos.ejemplo);
        if (!r.ok) throw new Error(r.mensaje);
      }
      toast.success(datos.ejemplo ? "Hecho. (Modo demostración: no se guardó.)" : "Hecho.");
      setDialogo(null);
      setNota("");
      setArchivos({});
      await recargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar.");
    } finally {
      setTrabajando(false);
    }
  };

  // Archivos que pide cada acción.
  const pideAcuseAlCerrar = !s.acuse_imss_path && s.tipo !== "otra";
  const archivosDe = (a: Accion | null): [string, string][] =>
    a === "subir_documento"
      ? [["documento", "Documento del cálculo"]]
      : a === "presentar_imss"
        ? [["acuse", "Acuse del IMSS"]]
        : a === "cerrar"
          ? [...(pideAcuseAlCerrar ? ([["acuse", "Acuse del IMSS"]] as [string, string][]) : []), ...(s.tipo === "baja" ? ([["carta", "Carta firmada"]] as [string, string][]) : [])]
          : [];
  const necesitaDialogo = (a: Accion) => a === "pedir_informacion" || a === "cancelar" || archivosDe(a).length > 0;
  const listo = dialogo === "pedir_informacion" ? !!nota.trim() : archivosDe(dialogo).every(([k]) => !!archivos[k]);
  const etiqueta = (a: Accion) => (a === "cerrar" && s.tipo === "baja" ? "Cerrar con Carta Firmada" : ACCION_ETIQUETA[a]);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link to="/solicitudes">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Solicitudes
        </Link>
      </Button>
      <PageHeader titulo={`${folio(s.folio)} · ${TIPO_SOLICITUD_ETIQUETA[s.tipo]}`} nivel={1} tip={TIP_SOLICITUDES}>
        <span className="flex flex-wrap gap-1">
          <EstadoSolicitudBadge estado={s.estado} />
          {s.extemporanea && <ExtemporaneaBadge />}
        </span>
      </PageHeader>
      {datos.ejemplo && <AvisoEjemplo />}

      {s.estado === "falta_informacion" && s.nota_sisla && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-status-danger-muted p-4 text-sm dark:bg-status-danger/10">
          <p className="font-semibold">SISLA necesita:</p>
          <p>{s.nota_sisla}</p>
        </div>
      )}
      {ultimoDia && ESTADOS_ABIERTOS.includes(s.estado) && <ContadorBaja ultimoDia={ultimoDia} hoy={hoyMonterrey()} inhabiles={inhabiles} />}
      {s.fecha_limite_imss && (
        <p className="text-sm text-muted-foreground">
          Plazo IMSS: {fecha(s.fecha_limite_imss)}
          {s.enviada_at && ` · enviada el ${fecha(s.enviada_at)}`}
        </p>
      )}

      {(s.documento_path || s.acuse_imss_path || s.carta_firmada_path) && (
        <div className="flex flex-wrap gap-2">
          {s.documento_path && (
            <Button variant="outline" size="sm" onClick={() => descargar(s.documento_path, datos.ejemplo)}>
              <Download className="mr-1.5 h-4 w-4" /> Documento del Cálculo
            </Button>
          )}
          {s.acuse_imss_path && (
            <Button variant="outline" size="sm" onClick={() => descargar(s.acuse_imss_path, datos.ejemplo)}>
              <Download className="mr-1.5 h-4 w-4" /> Acuse IMSS
            </Button>
          )}
          {s.carta_firmada_path && (
            <Button variant="outline" size="sm" onClick={() => descargar(s.carta_firmada_path, datos.ejemplo)}>
              <Download className="mr-1.5 h-4 w-4" /> Carta Firmada
            </Button>
          )}
        </div>
      )}

      {s.estado === "pendiente_pago" && s.pago_confirmado_at && (
        <p className="text-sm">Pago confirmado el {fecha(s.pago_confirmado_at)}. SISLA ya puede presentar el aviso al IMSS.</p>
      )}

      {!!disponibles.length && (
        <div className="flex flex-wrap gap-2" aria-label="Acciones">
          {disponibles.map((a) => (
            <Button key={a} variant={a === "cancelar" ? "outline" : "default"} disabled={trabajando} onClick={() => (necesitaDialogo(a) ? setDialogo(a) : ejecutar(a))}>
              {etiqueta(a)}
            </Button>
          ))}
        </div>
      )}

      {editable ? (
        <EditorSolicitud
          tipo={s.tipo}
          // Un preaviso se completa con la solicitud entera, ya precargada.
          preaviso={false}
          solicitud={s}
          inicial={s.datos}
          empleadoInicial={s.empleado_id}
        />
      ) : (
        <Resumen s={s} />
      )}

      <Dialog open={!!dialogo} onOpenChange={(o) => !o && setDialogo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogo && etiqueta(dialogo)}</DialogTitle>
            <DialogDescription>
              {dialogo === "cancelar" && "Sólo se cancela lo que aún no se presenta ante el IMSS. No se borra: queda en el historial."}
              {dialogo === "pedir_informacion" && "La solicitud regresa al cliente con esta nota; ahí ve qué falta."}
              {dialogo === "subir_documento" && "El cliente lo verá y confirmará el pago; después se presenta el aviso al IMSS."}
              {dialogo === "presentar_imss" && "Adjunta el acuse del IMSS; el cliente lo verá en la solicitud."}
              {dialogo === "cerrar" && (s.tipo === "baja" ? "Adjunta la carta firmada; la persona pasa al histórico del padrón." : "La solicitud queda cerrada; no se borra.")}
            </DialogDescription>
          </DialogHeader>
          {dialogo === "pedir_informacion" && <Textarea aria-label="Qué falta" rows={3} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Qué falta y por qué" />}
          {archivosDe(dialogo).length > 0 && (
            <div className="space-y-2">
              {archivosDe(dialogo).map(([k, t]) => (
                <label key={k} className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm hover:bg-muted">
                  <Upload className="h-4 w-4" aria-hidden />
                  {archivos[k]?.name ?? t}
                  <input type="file" accept="application/pdf" className="sr-only" aria-label={t} onChange={(e) => setArchivos((a) => ({ ...a, [k]: e.target.files?.[0] }))} />
                </label>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogo(null)}>
              Volver
            </Button>
            <Button disabled={!listo || trabajando} variant={dialogo === "cancelar" ? "destructive" : "default"} onClick={() => dialogo && ejecutar(dialogo)}>
              {dialogo === "cancelar" ? "Cancelar Solicitud" : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
