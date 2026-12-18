import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bloque, Campo } from "@/components/form/Campo";
import { FormularioAlta } from "@/components/solicitudes/FormularioAlta";
import { FormularioBaja } from "@/components/solicitudes/FormularioBaja";
import { useFormulario } from "@/components/solicitudes/useFormulario";
import { useDatos, useInhabiles, useParametros, useRecargar } from "@/hooks/useDatos";
import { useEmpresa } from "@/hooks/useEmpresa";
import { guardarSolicitud } from "@/lib/solicitudes";
import { hoyMonterrey } from "@/lib/plazos";
import type { EstadoSolicitud, Solicitud, TipoSolicitud } from "@/lib/nomina";

const PESTANA: Record<TipoSolicitud, string> = { alta: "altas", baja: "bajas", cambio_salario: "cambios", incidencias: "incidencias", otra: "otras" };

/**
 * Llena una solicitud nueva o continúa una existente (borrador, preaviso o con información faltante).
 * Borradores sin límite; «Enviar a SISLA» sólo con todo completo. Lo que falta se marca en cada campo.
 */
export function EditorSolicitud({
  tipo,
  preaviso,
  solicitud,
  inicial,
  empleadoInicial,
}: {
  tipo: TipoSolicitud;
  /** Sólo el aviso de baja: quién y su último día. */
  preaviso: boolean;
  solicitud?: Solicitud;
  inicial: Record<string, unknown>;
  empleadoInicial: string | null;
}) {
  const navigate = useNavigate();
  const { empresa } = useEmpresa();
  const datos = useDatos();
  const recargar = useRecargar();
  const { data: param } = useParametros();
  const inhabiles = useInhabiles();
  const hoy = hoyMonterrey();
  const zona = empresa?.zona_salario_minimo ?? "general";
  const parametros = param?.parametros ?? [];
  const f = useFormulario({ tipo, inicial, empleadoInicial, empresaId: empresa?.id ?? "", parametros, zona, preaviso });
  const [guardando, setGuardando] = useState<EstadoSolicitud | "mismo" | null>(null);
  const activos = datos.empleados.filter((e) => e.estatus === "activo");

  const guardar = async (estado: EstadoSolicitud | undefined) => {
    if (!empresa) return;
    if (estado === "recibida" || estado === "preavisada") {
      f.marcar();
      if (!f.completa) {
        toast.error("Revisa los campos marcados.");
        return;
      }
    }
    setGuardando(estado ?? "mismo");
    const r = await guardarSolicitud({ id: solicitud?.id, empresaId: empresa.id, tipo, estado, datos: f.datos, empleadoId: f.empleadoId }, datos.ejemplo);
    setGuardando(null);
    if (!r.ok) {
      toast.error(r.mensaje);
      return;
    }
    const texto = estado === "recibida" ? "Solicitud enviada a SISLA." : estado === "preavisada" ? "Baja avisada." : "Guardado.";
    toast.success(r.ejemplo ? `${texto} (Modo demostración: no se guardó.)` : texto);
    await recargar();
    navigate(r.id ? `/solicitudes/${r.id}` : `/solicitudes?pestana=${PESTANA[tipo]}`);
  };

  const estadoActual = solicitud?.estado;
  // Guardar sin enviar: un borrador nuevo; si ya existe, se queda en su estado.
  const estadoGuardar: EstadoSolicitud | undefined = estadoActual ? undefined : preaviso ? undefined : "borrador";
  const faltan = Object.keys(f.faltantes).length;

  return (
    <form onSubmit={(e) => e.preventDefault()} className="space-y-5" noValidate>
      {tipo === "alta" && <FormularioAlta f={f} empresaId={empresa?.id ?? ""} parametros={parametros} zona={zona} hoy={hoy} inhabiles={inhabiles} ejemplo={datos.ejemplo} />}
      {tipo === "baja" && <FormularioBaja f={f} preaviso={preaviso} empleados={activos} vacaciones={datos.vacaciones} hoy={hoy} inhabiles={inhabiles} />}
      {tipo === "cambio_salario" && (
        <Bloque titulo="Cambio de salario">
          {/* TODO(Nóminas): confirmar campos (¿motivo?, ¿integración del SDI?, ¿retroactivo?). */}
          <div className="grid gap-4 md:grid-cols-3">
            <Campo id="empleado" etiqueta="Persona" falta={f.falta("empleado")}>
              <Select
                value={f.empleadoId ?? ""}
                onValueChange={(id) => {
                  f.setEmpleadoId(id);
                  f.poner({ nombre_completo: activos.find((e) => e.id === id)?.nombre });
                }}
              >
                <SelectTrigger id="empleado">
                  <SelectValue placeholder="Elige del padrón" />
                </SelectTrigger>
                <SelectContent>
                  {activos.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo id="nuevo_sueldo" etiqueta="Nuevo sueldo por periodo" falta={f.falta("nuevo_sueldo")}>
              <Input id="nuevo_sueldo" type="number" min="0" step="0.01" value={(f.datos.nuevo_sueldo as number) ?? ""} onChange={(e) => f.poner({ nuevo_sueldo: f.num(e.target.value) })} />
            </Campo>
            <Campo id="desde" etiqueta="A partir de" falta={f.falta("desde")}>
              <Input id="desde" type="date" value={(f.datos.desde as string) ?? ""} onChange={(e) => f.poner({ desde: e.target.value })} />
            </Campo>
          </div>
        </Bloque>
      )}
      {tipo === "otra" && (
        <Bloque titulo="Otra solicitud">
          <Campo id="descripcion" etiqueta="¿Qué necesitas?" falta={f.falta("descripcion")}>
            <Textarea id="descripcion" rows={4} value={(f.datos.descripcion as string) ?? ""} onChange={(e) => f.poner({ descripcion: e.target.value })} />
          </Campo>
        </Bloque>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur">
        {faltan > 0 && (
          <Button type="button" variant="link" onClick={f.marcar} className="mr-auto">
            {faltan === 1 ? "Falta 1 dato" : `Faltan ${faltan} datos`} · Ver Qué Falta
          </Button>
        )}
        {preaviso ? (
          <Button type="button" onClick={() => guardar(estadoActual === "preavisada" ? undefined : "preavisada")} disabled={!!guardando || !f.completa}>
            {guardando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {estadoActual === "preavisada" ? "Guardar Aviso" : "Avisar Baja"}
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={() => guardar(estadoGuardar)} disabled={!!guardando}>
              {guardando && guardando !== "recibida" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Guardar Borrador
            </Button>
            <Button type="button" onClick={() => guardar("recibida")} disabled={!!guardando || !f.completa} title={f.completa ? undefined : "Completa los datos marcados"}>
              {guardando === "recibida" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
              Enviar a SISLA
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
