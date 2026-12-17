import { useState } from "react";
import { AlertTriangle, Info, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bloque, Campo, Opciones, SiNo } from "@/components/form/Campo";
import type { Formulario } from "@/components/solicitudes/useFormulario";
import { DIAS, HORARIO_BASE, validarJornada, type Dia, type Horario, type Parametro } from "@/lib/jornada";
import { fechaLimiteImss, plazoVencido } from "@/lib/plazos";
import { subirArchivoSolicitud } from "@/lib/solicitudes";
import { LEYENDA_NOMBRE, PERIODICIDAD_ETIQUETA, fecha, type Periodicidad } from "@/lib/nomina";

const PERIODICIDADES = Object.entries(PERIODICIDAD_ETIQUETA).map(([valor, etiqueta]) => ({ valor: valor as Periodicidad, etiqueta }));
const NETO_BRUTO = [
  { valor: "neto" as const, etiqueta: "Neto (lo que recibe)" },
  { valor: "bruto" as const, etiqueta: "Bruto (antes de impuestos)" },
];

/** Horario por día (sección 9). La base es lunes a viernes de 9 a 18 con una hora de comida incluida. */
function EditorHorario({ horario, onChange }: { horario: Horario; onChange: (h: Horario) => void }) {
  const delDia = (dia: Dia) => horario.dias.find((d) => d.dia === dia);
  const cambiar = (dia: Dia, cambios: Partial<{ entrada: string; salida: string }> | null) => {
    const actual = delDia(dia);
    let dias = horario.dias.filter((d) => d.dia !== dia);
    if (cambios !== null) dias = [...dias, { dia, entrada: "09:00", salida: "18:00", ...actual, ...cambios }];
    dias.sort((a, b) => DIAS.findIndex((x) => x.valor === a.dia) - DIAS.findIndex((x) => x.valor === b.dia));
    onChange({ ...horario, dias });
  };
  return (
    <div className="space-y-2">
      <div className="grid gap-2">
        {DIAS.map(({ valor, etiqueta }) => {
          const d = delDia(valor);
          return (
            <div key={valor} className="grid grid-cols-[8rem_1fr_1fr] items-center gap-2 text-sm">
              <label className="flex items-center gap-2">
                <Checkbox checked={!!d} onCheckedChange={(v) => cambiar(valor, v === true ? {} : null)} aria-label={`Trabaja el ${etiqueta.toLowerCase()}`} />
                {etiqueta}
              </label>
              <Input type="time" aria-label={`Entrada ${etiqueta}`} disabled={!d} value={d?.entrada ?? ""} onChange={(e) => cambiar(valor, { entrada: e.target.value })} />
              <Input type="time" aria-label={`Salida ${etiqueta}`} disabled={!d} value={d?.salida ?? ""} onChange={(e) => cambiar(valor, { salida: e.target.value })} />
            </div>
          );
        })}
      </div>
      <label className="flex items-center gap-2 text-sm">
        Comida (minutos)
        <Input
          type="number"
          min="0"
          step="15"
          className="w-24"
          aria-label="Minutos de comida"
          value={horario.comida_minutos}
          onChange={(e) => onChange({ ...horario, comida_minutos: Math.max(Number(e.target.value) || 0, 0) })}
        />
        <span className="text-muted-foreground">incluida en el horario de entrada a salida</span>
      </label>
    </div>
  );
}

/** Solicitud de alta (sección 7) con jornada y validaciones (sección 9). */
export function FormularioAlta({
  f,
  empresaId,
  parametros,
  zona,
  hoy,
  inhabiles,
  ejemplo,
}: {
  f: Formulario;
  empresaId: string;
  parametros: Parametro[];
  zona: "general" | "frontera_norte";
  hoy: string;
  inhabiles: ReadonlySet<string>;
  ejemplo: boolean;
}) {
  const d = f.datos;
  const horario = (d.horario as Horario | undefined) ?? HORARIO_BASE;
  const [subiendo, setSubiendo] = useState(false);
  const primerDia = typeof d.primer_dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.primer_dia) ? d.primer_dia : null;
  const jornada = validarJornada({
    horario,
    saleAComer: typeof d.sale_a_comer === "boolean" ? d.sale_a_comer : null,
    primerDia,
    sueldo: typeof d.sueldo === "number" ? d.sueldo : null,
    periodicidad: (d.periodicidad as Periodicidad) ?? null,
    zona,
    parametros,
  });

  const adjuntar = async (archivo: File | undefined) => {
    if (!archivo) return;
    if (archivo.size > 25 * 1024 * 1024) {
      toast.error("El archivo pasa de 25 MB.");
      return;
    }
    setSubiendo(true);
    const ruta = await subirArchivoSolicitud(empresaId, archivo, ejemplo);
    setSubiendo(false);
    if (!ruta) toast.error("No se pudo adjuntar la constancia.");
    else f.poner({ csf_path: ruta, csf_nombre: archivo.name });
  };

  return (
    <div className="space-y-5">
      <Bloque titulo="1. Quién">
        <div className="grid gap-4 md:grid-cols-2">
          <Campo id="nombre_completo" etiqueta="Nombre completo" leyenda={LEYENDA_NOMBRE} falta={f.falta("nombre_completo")} className="md:col-span-2">
            <Input id="nombre_completo" value={(d.nombre_completo as string) ?? ""} onChange={(e) => f.poner({ nombre_completo: e.target.value })} />
          </Campo>
          <Campo id="nss" etiqueta="Número de seguro social" falta={f.falta("nss")}>
            <Input
              id="nss"
              inputMode="numeric"
              maxLength={11}
              disabled={d.nss_en_tramite === true}
              value={(d.nss as string) ?? ""}
              onChange={(e) => f.poner({ nss: e.target.value.replace(/\D/g, "") })}
            />
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={d.nss_en_tramite === true} onCheckedChange={(v) => f.poner({ nss_en_tramite: v === true, nss: v === true ? null : d.nss })} />
              No tiene; que SISLA lo tramite
            </label>
          </Campo>
          <Campo
            id="csf"
            etiqueta="Constancia de situación fiscal"
            leyenda="De ahí salen RFC y CURP. Debe incluir el régimen de sueldos y salarios."
            falta={f.falta("csf_path")}
          >
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm hover:bg-muted">
              <Paperclip className="h-4 w-4" aria-hidden />
              {subiendo ? "Adjuntando…" : ((d.csf_nombre as string) ?? "Adjuntar PDF")}
              <input id="csf" type="file" accept="application/pdf" className="sr-only" onChange={(e) => adjuntar(e.target.files?.[0])} />
            </label>
          </Campo>
          <Campo id="domicilio" etiqueta="Domicilio" falta={f.falta("domicilio")} className="md:col-span-2">
            <Textarea id="domicilio" rows={2} value={(d.domicilio as string) ?? ""} onChange={(e) => f.poner({ domicilio: e.target.value })} />
          </Campo>
        </div>
      </Bloque>

      <Bloque titulo="2. El puesto">
        <div className="grid gap-4 md:grid-cols-2">
          <Campo id="primer_dia" etiqueta="Primer día de trabajo" falta={f.falta("primer_dia")}>
            <Input id="primer_dia" type="date" value={(d.primer_dia as string) ?? ""} onChange={(e) => f.poner({ primer_dia: e.target.value })} />
          </Campo>
          <Campo id="puesto" etiqueta="Puesto" falta={f.falta("puesto")}>
            <Input id="puesto" value={(d.puesto as string) ?? ""} onChange={(e) => f.poner({ puesto: e.target.value })} />
          </Campo>
        </div>
        {primerDia && (
          <p className={`text-sm ${plazoVencido(primerDia, hoy, inhabiles) ? "font-medium text-destructive" : "text-muted-foreground"}`}>
            El alta ante el IMSS debe presentarse a más tardar el {fecha(fechaLimiteImss(primerDia, inhabiles))} (5 días hábiles).
            {plazoVencido(primerDia, hoy, inhabiles) && " Ya venció: se presentará extemporánea."}
          </p>
        )}
        <Campo id="horario" etiqueta="Jornada y horario" falta={f.falta("horario")} leyenda="Precargado: lunes a viernes de 9:00 a 18:00 con una hora de comida incluida (40 horas).">
          <EditorHorario horario={horario} onChange={(h) => f.poner({ horario: h })} />
        </Campo>
        <Campo
          id="sale_a_comer"
          etiqueta="¿Sale a comer fuera del lugar de trabajo?"
          leyenda="Si no sale, el tiempo de comida cuenta como jornada (art. 64 LFT)."
          falta={f.falta("sale_a_comer")}
        >
          <SiNo id="sale_a_comer" etiqueta="Sale a comer" valor={d.sale_a_comer as boolean | undefined} onChange={(v) => f.poner({ sale_a_comer: v })} />
        </Campo>
        <p className="text-sm">
          Suma <span className="font-semibold">{jornada.horas} h</span> por semana
          {jornada.maximo != null && ` · máximo ${jornada.maximo} h en ${primerDia!.slice(0, 4)}`}
          {typeof d.sale_a_comer !== "boolean" && " (contesta si sale a comer para validarla)"}.
        </p>
        {jornada.avisos.map((a) => (
          <p key={a} role="note" className="flex gap-2 rounded-md bg-status-info-muted p-3 text-sm dark:bg-status-info/10">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {a}
          </p>
        ))}
      </Bloque>

      <Bloque titulo="3. El sueldo">
        <div className="grid gap-4 md:grid-cols-2">
          <Campo id="sueldo" etiqueta="Sueldo por periodo" falta={f.falta("sueldo")}>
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
        <Campo id="monto_es" etiqueta="El monto indicado es" falta={f.falta("monto_es")}>
          <Opciones id="monto_es" etiqueta="Neto o bruto" valor={d.monto_es as "neto" | "bruto" | undefined} opciones={NETO_BRUTO} onChange={(v) => f.poner({ monto_es: v })} />
        </Campo>
        {d.monto_es === "neto" && (
          <p role="note" className="flex gap-2 rounded-md bg-status-warning-muted p-3 text-sm dark:bg-status-warning/10">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            Ante el IMSS se registrará el sueldo bruto equivalente a este neto.
          </p>
        )}
        <Campo id="prestaciones_superiores" etiqueta="¿Tiene prestaciones superiores a las de ley?" leyenda="Si no, se registran las de ley." falta={f.falta("prestaciones_superiores")}>
          <SiNo id="prestaciones_superiores" etiqueta="Prestaciones superiores" valor={d.prestaciones_superiores as boolean | undefined} onChange={(v) => f.poner({ prestaciones_superiores: v })} />
        </Campo>
        {d.prestaciones_superiores === true && (
          <Campo id="prestaciones_detalle" etiqueta="Detalle de las prestaciones" falta={f.falta("prestaciones_detalle")}>
            <Textarea id="prestaciones_detalle" rows={2} value={(d.prestaciones_detalle as string) ?? ""} onChange={(e) => f.poner({ prestaciones_detalle: e.target.value })} />
          </Campo>
        )}
      </Bloque>

      <Bloque titulo="4. Descuentos">
        <div className="grid gap-4 md:grid-cols-3">
          {(
            [
              ["infonavit", "¿Tiene crédito INFONAVIT?"],
              ["fonacot", "¿Tiene crédito FONACOT?"],
              ["pension", "¿Tiene pensión alimenticia?"],
            ] as const
          ).map(([k, t]) => (
            <Campo key={k} id={k} etiqueta={t} falta={f.falta(k)}>
              <SiNo id={k} etiqueta={t} valor={d[k] as boolean | undefined} onChange={(v) => f.poner({ [k]: v })} />
            </Campo>
          ))}
        </div>
        {(d.infonavit === true || d.fonacot === true || d.pension === true) && (
          <p className="text-sm text-muted-foreground">SISLA te pedirá el detalle aparte.</p>
        )}
      </Bloque>
    </div>
  );
}
