import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Campo, Opciones } from "@/components/form/Campo";
import { supabase } from "@/integrations/supabase/client";
import { useRecargar } from "@/hooks/useDatos";
import { MODO_DEMO } from "@/lib/demo";
import { fecha, type Empleado, type MovimientoVacaciones, type Vacaciones } from "@/lib/nomina";

type Tipo = "tomados" | "correccion" | "corresponden";
const TIPO_ETIQUETA: Record<Tipo, string> = { tomados: "Días Tomados", correccion: "Corrección", corresponden: "Le Corresponden" };

/**
 * Vacaciones de una persona: lo que le corresponde, lo tomado y el saldo, con sus movimientos (quién y cuándo).
 * El cliente registra días tomados o corrige; lo que corresponde lo fija SISLA. Ninguna carga de Nominpaq
 * sobrescribe estos números (regla en la base).
 */
export function VacacionesDialog({
  empleado,
  vacaciones,
  movimientos,
  opera,
  puedeRegistrar,
  ejemplo,
  nombres = {},
  onClose,
}: {
  empleado: Empleado;
  vacaciones: Vacaciones | undefined;
  movimientos: MovimientoVacaciones[];
  opera: boolean;
  /** Cliente con puede_solicitar o personal que opera la empresa. */
  puedeRegistrar: boolean;
  ejemplo: boolean;
  /** Nombre de quien registró cada movimiento (si el usuario puede verlo). */
  nombres?: Record<string, string>;
  onClose: () => void;
}) {
  const recargar = useRecargar();
  const [tipo, setTipo] = useState<Tipo | null>(null);
  const [dias, setDias] = useState("");
  const [inicio, setInicio] = useState("");
  const [fin, setFin] = useState("");
  const [nota, setNota] = useState("");
  const [intento, setIntento] = useState(false);
  const n = Number(dias);
  const errorDias =
    !dias || Number.isNaN(n) ? "Indica los días." : tipo === "tomados" && n <= 0 ? "Deben ser más de cero." : tipo === "correccion" && n === 0 ? "No puede ser cero." : tipo === "corresponden" && n < 0 ? "No puede ser negativo." : undefined;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setIntento(true);
    if (!tipo || errorDias) return;
    if (ejemplo || MODO_DEMO) {
      toast.info("Modo demostración: el movimiento no se guardó.");
      onClose();
      return;
    }
    const { error } = await supabase.from("nom_vacaciones_movimientos").insert({
      empresa_id: empleado.empresa_id,
      empleado_id: empleado.id,
      tipo,
      dias: n,
      fecha_inicio: inicio || null,
      fecha_fin: fin || null,
      nota: nota.trim() || null,
    });
    if (error) toast.error("No se pudo guardar el movimiento.");
    else {
      toast.success("Vacaciones actualizadas.");
      await recargar();
      onClose();
    }
  };

  const tipos: { valor: Tipo; etiqueta: string }[] = (["tomados", "correccion", ...(opera ? ["corresponden"] : [])] as Tipo[]).map((t) => ({
    valor: t,
    etiqueta: TIPO_ETIQUETA[t],
  }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Vacaciones</DialogTitle>
          <DialogDescription>{empleado.nombre}</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-3 gap-2 rounded-md border p-3 text-center">
          {[
            ["Le Corresponden", vacaciones?.dias_corresponden],
            ["Tomadas", vacaciones?.dias_tomados],
            ["Saldo", vacaciones?.saldo],
          ].map(([t, v]) => (
            <div key={t as string}>
              <dt className="text-xs text-muted-foreground">{t}</dt>
              <dd className="text-xl font-semibold">{v ?? 0}</dd>
            </div>
          ))}
        </dl>
        {!!movimientos.length && (
          <ul className="max-h-36 space-y-1 overflow-y-auto text-xs text-muted-foreground" aria-label="Movimientos">
            {movimientos.map((m) => (
              <li key={m.id}>
                {fecha(m.created_at)} · {TIPO_ETIQUETA[m.tipo]}: {m.dias} {m.fecha_inicio && `(${fecha(m.fecha_inicio)} a ${fecha(m.fecha_fin)})`} · {nombres[m.creado_por] ?? (/^[0-9a-f-]{36}$/i.test(m.creado_por) ? "—" : m.creado_por)}
                {m.nota && ` · ${m.nota}`}
              </li>
            ))}
          </ul>
        )}
        {puedeRegistrar ? (
        <form onSubmit={guardar} className="space-y-4">
          <Campo id="vac-tipo" etiqueta="Registrar" falta={intento && !tipo ? "Elige qué vas a registrar." : undefined}>
            <Opciones<Tipo> id="vac-tipo" etiqueta="Registrar" valor={tipo} opciones={tipos} onChange={setTipo} />
          </Campo>
          <Campo
            id="vac-dias"
            etiqueta={tipo === "corresponden" ? "Nuevo total de días" : "Días"}
            leyenda={tipo === "correccion" ? "Positivo suma a lo tomado; negativo resta." : undefined}
            falta={intento ? errorDias : undefined}
          >
            <Input id="vac-dias" type="number" step="0.5" value={dias} onChange={(e) => setDias(e.target.value)} />
          </Campo>
          {tipo === "tomados" && (
            <div className="grid grid-cols-2 gap-3">
              <Campo id="vac-inicio" etiqueta="Del">
                <Input id="vac-inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              </Campo>
              <Campo id="vac-fin" etiqueta="Al">
                <Input id="vac-fin" type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
              </Campo>
            </div>
          )}
          <Campo id="vac-nota" etiqueta="Nota (opcional)">
            <Textarea id="vac-nota" rows={2} value={nota} onChange={(e) => setNota(e.target.value)} />
          </Campo>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
            <Button type="submit">Guardar</Button>
          </DialogFooter>
        </form>
        ) : (
          <p className="text-sm text-muted-foreground">Tu usuario no puede registrar movimientos en esta empresa.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
