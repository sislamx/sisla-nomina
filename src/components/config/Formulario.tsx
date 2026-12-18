import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CambioPendiente } from "@/components/CambioPendiente";
import { useGuardarEmpresa } from "@/hooks/useConfig";
import { camposCambiados, clavePendiente, destinoCambio, type CambioPropuesto, type TablaEmpresa, type Valor } from "@/lib/edicion";

export interface DefCampo {
  campo: string;
  etiqueta: string;
  tipo?: "texto" | "numero" | "fecha" | "opcion" | "si_no" | "correo";
  opciones?: { valor: string; etiqueta: string }[];
  /** Obligatorio al crear (los CHECK de la base lo exigen igual). */
  requerido?: boolean;
  ayuda?: string;
  mayusculas?: boolean;
}

const NINGUNO = "__ninguno__";

/** Campos de un registro; avisa por campo si hay un cambio pendiente o si el cambio quedará propuesto. */
export function CamposRegistro({
  campos,
  original,
  valores,
  cambiar,
  pendientes,
  tabla,
  configura,
  soloLectura,
}: {
  campos: DefCampo[];
  original: Record<string, unknown> | null;
  valores: Record<string, unknown>;
  cambiar: (campo: string, v: unknown) => void;
  pendientes: Map<string, CambioPropuesto>;
  tabla: TablaEmpresa;
  configura: boolean;
  soloLectura?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {campos.map((c) => {
        const id = `campo-${tabla}-${c.campo}`;
        const pendiente = original?.id ? pendientes.get(clavePendiente(tabla, original.id as string, c.campo)) : undefined;
        const v = valores[c.campo];
        const anterior = original?.[c.campo];
        const cambiado = original && String(v ?? "") !== String(anterior ?? "");
        const propone = cambiado && destinoCambio(configura, anterior) === "propone";
        const deshabilitado = soloLectura || !!pendiente;
        return (
          <div key={c.campo} className={c.tipo === "si_no" ? "flex items-center gap-3 sm:col-span-2" : undefined}>
            {c.tipo === "si_no" ? (
              <>
                <Switch id={id} checked={!!v} onCheckedChange={(x) => cambiar(c.campo, x)} disabled={deshabilitado} />
                <Label htmlFor={id}>{c.etiqueta}</Label>
              </>
            ) : (
              <>
                <Label htmlFor={id}>
                  {c.etiqueta}
                  {c.requerido && <span className="text-destructive"> *</span>}
                </Label>
                {c.tipo === "opcion" ? (
                  <Select value={v == null || v === "" ? NINGUNO : String(v)} onValueChange={(x) => cambiar(c.campo, x === NINGUNO ? null : x)} disabled={deshabilitado}>
                    <SelectTrigger id={id} className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {!c.requerido && <SelectItem value={NINGUNO}>(Sin asignar)</SelectItem>}
                      {c.opciones!.map((o) => (
                        <SelectItem key={o.valor} value={o.valor}>
                          {o.etiqueta}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={id}
                    className="mt-1"
                    type={c.tipo === "numero" ? "number" : c.tipo === "fecha" ? "date" : c.tipo === "correo" ? "email" : "text"}
                    step={c.tipo === "numero" ? "any" : undefined}
                    value={v == null ? "" : String(v)}
                    onChange={(e) => cambiar(c.campo, c.mayusculas ? e.target.value.toUpperCase() : e.target.value)}
                    disabled={deshabilitado}
                  />
                )}
                {c.ayuda && <p className="mt-1 text-xs text-muted-foreground">{c.ayuda}</p>}
              </>
            )}
            <CambioPendiente cambio={pendiente} />
            {propone && !pendiente && <p className="mt-1 text-xs text-muted-foreground">Este campo ya tiene valor: tu cambio quedará pendiente de aprobación.</p>}
          </div>
        );
      })}
    </div>
  );
}

function inicial(campos: DefCampo[], registro: Record<string, unknown> | null) {
  return Object.fromEntries(campos.map((c) => [c.campo, registro ? registro[c.campo] ?? null : c.tipo === "si_no" ? true : null]));
}

/** Edición en la página (p. ej. Datos Generales). */
export function FormularioEnLinea({
  tabla,
  registro,
  empresaId,
  campos,
  pendientes,
  configura,
  soloLectura,
}: {
  tabla: TablaEmpresa;
  registro: Record<string, unknown>;
  empresaId: string;
  campos: DefCampo[];
  pendientes: Map<string, CambioPropuesto>;
  configura: boolean;
  soloLectura?: boolean;
}) {
  const [valores, setValores] = useState(() => inicial(campos, registro));
  const guardar = useGuardarEmpresa();
  useEffect(() => setValores(inicial(campos, registro)), [registro, campos]);
  const cambios = camposCambiados(registro, valores);
  return (
    <form
      className="space-y-4 rounded-lg border bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        guardar.mutate({ tabla, id: registro.id as string, empresa_id: empresaId, valores: cambios });
      }}
    >
      <CamposRegistro campos={campos} original={registro} valores={valores} cambiar={(c, v) => setValores((x) => ({ ...x, [c]: v }))} pendientes={pendientes} tabla={tabla} configura={configura} soloLectura={soloLectura} />
      {!soloLectura && (
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={!Object.keys(cambios).length} onClick={() => setValores(inicial(campos, registro))}>
            Descartar
          </Button>
          <Button type="submit" disabled={!Object.keys(cambios).length || guardar.isPending}>
            Guardar Cambios
          </Button>
        </div>
      )}
    </form>
  );
}

/** Alta o edición de un registro en un diálogo (registros patronales, nóminas, vigencias). */
export function DialogoRegistro({
  abierto,
  cerrar,
  titulo,
  tabla,
  registro,
  empresaId,
  campos,
  pendientes,
  configura,
}: {
  abierto: boolean;
  cerrar: () => void;
  titulo: string;
  tabla: TablaEmpresa;
  registro: Record<string, unknown> | null;
  empresaId: string;
  campos: DefCampo[];
  pendientes: Map<string, CambioPropuesto>;
  configura: boolean;
}) {
  const [valores, setValores] = useState(() => inicial(campos, registro));
  const guardar = useGuardarEmpresa();
  useEffect(() => {
    if (abierto) setValores(inicial(campos, registro));
  }, [abierto, registro, campos]);
  const cambios: Record<string, Valor> = registro ? camposCambiados(registro, valores) : camposCambiados({}, valores);
  const faltan = !registro && campos.some((c) => c.requerido && (valores[c.campo] == null || String(valores[c.campo]).trim() === ""));
  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && cerrar()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {!configura && registro && <DialogDescription>Los campos vacíos se guardan de inmediato; los que ya tienen valor quedan pendientes de aprobación.</DialogDescription>}
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            guardar.mutate({ tabla, id: registro?.id as string | undefined, empresa_id: empresaId, valores: cambios }, { onSuccess: cerrar });
          }}
        >
          <CamposRegistro campos={campos} original={registro} valores={valores} cambiar={(c, v) => setValores((x) => ({ ...x, [c]: v }))} pendientes={pendientes} tabla={tabla} configura={configura} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={cerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={faltan || !Object.keys(cambios).length || guardar.isPending}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
