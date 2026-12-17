import { AlertTriangle, Clock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Ayuda, Bloque, Campo, Opciones, SiNo } from "@/components/form/Campo";
import type { Formulario } from "@/components/solicitudes/useFormulario";
import { CONCEPTOS_DEBE } from "@/lib/faltantes";
import { diasDesde, fechaLimiteImss, plazoVencido } from "@/lib/plazos";
import {
  LEYENDA_NOMBRE,
  MOTIVOS_BAJA,
  PERIODICIDAD_ETIQUETA,
  fecha,
  moneda,
  type Empleado,
  type MotivoBaja,
  type Periodicidad,
  type Vacaciones,
} from "@/lib/nomina";

const PERIODICIDADES = Object.entries(PERIODICIDAD_ETIQUETA).map(([valor, etiqueta]) => ({ valor: valor as Periodicidad, etiqueta }));
const NETO_BRUTO = [
  { valor: "neto" as const, etiqueta: "Neto (lo que recibe)" },
  { valor: "bruto" as const, etiqueta: "Bruto (antes de impuestos)" },
];

/** Contador visible de días desde el último día trabajado y aviso del plazo de 5 días hábiles (art. 15 fr. I LSS). */
export function ContadorBaja({ ultimoDia, hoy, inhabiles }: { ultimoDia: string; hoy: string; inhabiles: ReadonlySet<string> }) {
  const dias = diasDesde(ultimoDia, hoy);
  const vencido = plazoVencido(ultimoDia, hoy, inhabiles);
  return (
    <div
      role="status"
      className={`flex items-start gap-2 rounded-md border p-3 text-sm ${vencido ? "border-destructive/50 bg-status-danger-muted dark:bg-status-danger/10" : "bg-muted/50"}`}
    >
      {vencido ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden /> : <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
      <div>
        <p className="font-semibold">
          {dias < 0 ? `Faltan ${-dias} día${dias === -1 ? "" : "s"} para su último día.` : `${dias} día${dias === 1 ? "" : "s"} desde su último día trabajado.`}
        </p>
        <p>
          El aviso al IMSS vence el {fecha(fechaLimiteImss(ultimoDia, inhabiles))} (5 días hábiles).
          {vencido && " Ya venció: la baja se presentará extemporánea."}
        </p>
      </div>
    </div>
  );
}

/**
 * Solicitud de baja (sección 6). En preaviso sólo pide quién y su último día; la completa después, ya
 * precargada. Todo sí/no es explícito, sin valor por omisión.
 */
export function FormularioBaja({
  f,
  preaviso,
  empleados,
  vacaciones,
  hoy,
  inhabiles,
}: {
  f: Formulario;
  preaviso: boolean;
  empleados: Empleado[];
  vacaciones: Vacaciones[];
  hoy: string;
  inhabiles: ReadonlySet<string>;
}) {
  const d = f.datos;
  const empleado = empleados.find((e) => e.id === f.empleadoId);
  const noEnLista = d.no_en_lista === true;
  const vac = vacaciones.find((v) => v.empleado_id === f.empleadoId);

  const elegirEmpleado = (id: string) => {
    const e = empleados.find((x) => x.id === id);
    f.setEmpleadoId(id);
    // Precarga lo que ya se sabe de la persona.
    if (e) f.poner({ nombre_completo: e.nombre, fecha_inicio: e.fecha_ingreso, sueldo: e.sueldo, periodicidad: e.periodicidad, no_en_lista: false });
  };

  const concepto = (clave: string) => (d[clave] as Record<string, unknown> | undefined) ?? {};

  return (
    <div className="space-y-5">
      <Bloque titulo="1. Quién se va">
        <div className="grid gap-4 md:grid-cols-2">
          <Campo id="empleado" etiqueta="Persona" falta={f.falta("empleado")}>
            <Select value={f.empleadoId ?? ""} onValueChange={elegirEmpleado} disabled={noEnLista}>
              <SelectTrigger id="empleado" aria-invalid={!!f.falta("empleado")}>
                <SelectValue placeholder="Elige del padrón" />
              </SelectTrigger>
              <SelectContent>
                {empleados.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <Checkbox
                checked={noEnLista}
                onCheckedChange={(v) => {
                  f.setEmpleadoId(null);
                  f.poner({ no_en_lista: v === true });
                }}
              />
              No está en la lista
            </label>
          </Campo>
          <Campo id="nombre_completo" etiqueta="Nombre completo" leyenda={LEYENDA_NOMBRE} falta={f.falta("nombre_completo")}>
            <Input id="nombre_completo" value={(d.nombre_completo as string) ?? ""} onChange={(e) => f.poner({ nombre_completo: e.target.value })} />
          </Campo>
          {noEnLista && (
            <Campo id="numero_nominpaq" etiqueta="Número en Nominpaq (opcional)" leyenda="Si lo conoces, ayuda a ligarla con su historial.">
              <Input id="numero_nominpaq" value={(d.numero_nominpaq as string) ?? ""} onChange={(e) => f.poner({ numero_nominpaq: e.target.value })} />
            </Campo>
          )}
          <Campo id="ultimo_dia" etiqueta="Último día trabajado" falta={f.falta("ultimo_dia")}>
            <Input id="ultimo_dia" type="date" value={(d.ultimo_dia as string) ?? ""} onChange={(e) => f.poner({ ultimo_dia: e.target.value })} />
          </Campo>
        </div>
        {typeof d.ultimo_dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.ultimo_dia) && <ContadorBaja ultimoDia={d.ultimo_dia} hoy={hoy} inhabiles={inhabiles} />}
      </Bloque>

      {!preaviso && (
        <>
          <Bloque titulo="2. Su relación laboral">
            <div className="grid gap-4 md:grid-cols-3">
              <Campo id="fecha_inicio" etiqueta="Fecha de inicio" falta={f.falta("fecha_inicio")}>
                <Input id="fecha_inicio" type="date" value={(d.fecha_inicio as string) ?? ""} onChange={(e) => f.poner({ fecha_inicio: e.target.value })} />
              </Campo>
              <Campo id="sueldo" etiqueta="Sueldo" falta={f.falta("sueldo")}>
                <Input id="sueldo" type="number" min="0" step="0.01" value={(d.sueldo as number) ?? ""} onChange={(e) => f.poner({ sueldo: f.num(e.target.value) })} />
              </Campo>
              <Campo id="periodicidad" etiqueta="Periodicidad" falta={f.falta("periodicidad")}>
                <Select value={(d.periodicidad as string) ?? ""} onValueChange={(v) => f.poner({ periodicidad: v })}>
                  <SelectTrigger id="periodicidad">
                    <SelectValue placeholder="Elige" />
                  </SelectTrigger>
                  <SelectContent>
                    {PERIODICIDADES.map((p) => (
                      <SelectItem key={p.valor} value={p.valor}>
                        {p.etiqueta}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
            </div>
            {noEnLista && (
              <Campo id="sueldo_es" etiqueta="¿El sueldo es neto o bruto?" falta={f.falta("sueldo_es")}>
                <Opciones id="sueldo_es" etiqueta="Neto o bruto" valor={d.sueldo_es as "neto" | "bruto" | undefined} opciones={NETO_BRUTO} onChange={(v) => f.poner({ sueldo_es: v })} />
              </Campo>
            )}
            <Campo
              id="sueldo_confirmado"
              etiqueta={`¿Su sueldo real es ${moneda(empleado?.sueldo ?? (d.sueldo as number))}${empleado?.periodicidad ? ` ${PERIODICIDAD_ETIQUETA[empleado.periodicidad].toLowerCase()}` : ""}?`}
              leyenda="El finiquito se calcula con el sueldo real. Si cambió y no nos avisaron, dinos desde cuándo."
              falta={f.falta("sueldo_confirmado")}
            >
              <SiNo id="sueldo_confirmado" etiqueta="Sueldo confirmado" valor={d.sueldo_confirmado as boolean | undefined} onChange={(v) => f.poner({ sueldo_confirmado: v })} />
            </Campo>
            {d.sueldo_confirmado === false && (
              <div className="grid gap-4 md:grid-cols-2">
                <Campo id="sueldo_real_monto" etiqueta="Sueldo real" falta={f.falta("sueldo_real_monto")}>
                  <Input id="sueldo_real_monto" type="number" min="0" step="0.01" value={(d.sueldo_real_monto as number) ?? ""} onChange={(e) => f.poner({ sueldo_real_monto: f.num(e.target.value) })} />
                </Campo>
                <Campo id="sueldo_real_desde" etiqueta="Desde cuándo" falta={f.falta("sueldo_real_desde")}>
                  <Input id="sueldo_real_desde" type="date" value={(d.sueldo_real_desde as string) ?? ""} onChange={(e) => f.poner({ sueldo_real_desde: e.target.value })} />
                </Campo>
              </div>
            )}
          </Bloque>

          <Bloque titulo="3. Motivo">
            <Campo
              id="motivo"
              etiqueta="Motivo de la baja"
              falta={f.falta("motivo")}
              ayuda={
                <Ayuda titulo="Motivos de baja">
                  <ul className="space-y-2">
                    {MOTIVOS_BAJA.map((m) => (
                      <li key={m.valor}>
                        <span className="font-medium">{m.etiqueta}</span> <span className="text-xs text-muted-foreground">({m.frecuencia})</span>
                        <br />
                        {m.ayuda}
                      </li>
                    ))}
                  </ul>
                </Ayuda>
              }
            >
              <Select value={(d.motivo as string) ?? ""} onValueChange={(v) => f.poner({ motivo: v as MotivoBaja })}>
                <SelectTrigger id="motivo">
                  <SelectValue placeholder="Elige el motivo" />
                </SelectTrigger>
                <SelectContent>
                  {MOTIVOS_BAJA.map((m) => (
                    <SelectItem key={m.valor} value={m.valor}>
                      {m.etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            {typeof d.motivo === "string" && (
              <p className="rounded-md bg-muted/50 p-3 text-sm">{MOTIVOS_BAJA.find((m) => m.valor === d.motivo)?.ayuda}</p>
            )}
            {(d.motivo === "abandono" || d.motivo === "rescision_justificada") && (
              // Sección 8: el abandono es una causa de rescisión; ambos llevan a la misma advertencia.
              <p role="alert" className="flex gap-2 rounded-md border border-status-warning/50 bg-status-warning-muted p-3 text-sm dark:bg-status-warning/10">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                Requiere aviso por escrito a la persona y evidencia. Antes de enviarla, háblalo con nosotros.
              </p>
            )}
            <Campo
              id="observaciones"
              etiqueta={d.motivo && d.motivo !== "renuncia" ? "Observaciones" : "Observaciones (opcional)"}
              leyenda="Cuéntanos qué pasó. Es obligatorio en todo motivo que no sea renuncia."
              falta={f.falta("observaciones")}
            >
              <Textarea id="observaciones" rows={3} value={(d.observaciones as string) ?? ""} onChange={(e) => f.poner({ observaciones: e.target.value })} />
            </Campo>
          </Bloque>

          <Bloque titulo="4. Lo que se le debe y lo que debe">
            {CONCEPTOS_DEBE.map((c) => {
              const v = concepto(c.clave);
              return (
                <div key={c.clave} className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
                  <Campo id={`${c.clave}-aplica`} etiqueta={c.etiqueta} falta={v.aplica == null ? f.falta(c.clave) : undefined}>
                    <SiNo id={`${c.clave}-aplica`} etiqueta={c.etiqueta} valor={v.aplica as boolean | undefined} onChange={(x) => f.poner({ [c.clave]: { ...v, aplica: x } })} />
                  </Campo>
                  <span className="hidden md:block" />
                  {v.aplica === true && (
                    <Campo id={`${c.clave}-${c.dato}`} etiqueta={c.pregunta} falta={f.falta(c.clave)}>
                      {c.dato === "detalle" ? (
                        <Input id={`${c.clave}-${c.dato}`} value={(v.detalle as string) ?? ""} onChange={(e) => f.poner({ [c.clave]: { ...v, detalle: e.target.value } })} />
                      ) : (
                        <Input
                          id={`${c.clave}-${c.dato}`}
                          type="number"
                          min="0"
                          step={c.dato === "dias" ? "1" : "0.01"}
                          value={(v[c.dato] as number) ?? ""}
                          onChange={(e) => f.poner({ [c.clave]: { ...v, [c.dato]: f.num(e.target.value) } })}
                        />
                      )}
                    </Campo>
                  )}
                </div>
              );
            })}
          </Bloque>

          <Bloque titulo="5. Vacaciones y fecha de entrega">
            <Campo
              id="vacaciones_confirmadas"
              etiqueta={vac ? `Según el portal tiene ${vac.saldo} días de vacaciones pendientes. ¿Es correcto?` : "No hay saldo de vacaciones registrado. ¿Es correcto que no tiene días pendientes?"}
              falta={f.falta("vacaciones_confirmadas")}
            >
              <SiNo id="vacaciones_confirmadas" etiqueta="Vacaciones confirmadas" valor={d.vacaciones_confirmadas as boolean | undefined} onChange={(v) => f.poner({ vacaciones_confirmadas: v })} si="Sí, es correcto" no="No, corregir" />
            </Campo>
            {d.vacaciones_confirmadas === false && (
              <Campo id="vacaciones_tomadas" etiqueta="Días de vacaciones ya tomados (corrección)" leyenda="Con esto SISLA recalcula el saldo para el finiquito." falta={f.falta("vacaciones_tomadas")}>
                <Input id="vacaciones_tomadas" type="number" min="0" step="0.5" value={(d.vacaciones_tomadas as number) ?? ""} onChange={(e) => f.poner({ vacaciones_tomadas: f.num(e.target.value) })} />
              </Campo>
            )}
            <Campo id="para_cuando" etiqueta="¿Para cuándo necesitas el cálculo?" falta={f.falta("para_cuando")}>
              <Input id="para_cuando" type="date" className="max-w-xs" value={(d.para_cuando as string) ?? ""} onChange={(e) => f.poner({ para_cuando: e.target.value })} />
            </Campo>
          </Bloque>
        </>
      )}
    </div>
  );
}
