import { useMemo, useRef, useState } from "react";
import { Clock, Download, Lock, Pencil, Plus, Upload } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CambioPendiente } from "@/components/CambioPendiente";
import { DialogoRegistro, FormularioEnLinea, type DefCampo } from "@/components/config/Formulario";
import { useCambiosPendientes, useConfigEmpresa, useGuardarAviso, useSubirDocumento, type AvisoConfig, type DocumentoConfig } from "@/hooks/useConfig";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePermisos } from "@/hooks/usePermisos";
import { clavePendiente, indicePendientes, type CambioPropuesto, type TablaEmpresa } from "@/lib/edicion";
import { PERIODICIDAD_ETIQUETA, fecha, type Periodicidad } from "@/lib/nomina";
import { descargar } from "@/lib/storage";
import { TIP_EMPRESA } from "@/lib/tips";

const CAMPOS_EMPRESA: DefCampo[] = [
  { campo: "razon_social", etiqueta: "Razón Social", requerido: true, mayusculas: true },
  { campo: "nombre_corto", etiqueta: "Nombre Corto", requerido: true },
  { campo: "rfc", etiqueta: "RFC", requerido: true, mayusculas: true },
  { campo: "domicilio_imss", etiqueta: "Domicilio ante el IMSS" },
  { campo: "buzon_imss_contacto", etiqueta: "Contacto del Buzón IMSS" },
  { campo: "buzon_imss_correo", etiqueta: "Correo del Buzón IMSS", tipo: "correo" },
  {
    campo: "zona_salario_minimo",
    etiqueta: "Zona de Salario Mínimo",
    tipo: "opcion",
    requerido: true,
    opciones: [
      { valor: "general", etiqueta: "General" },
      { valor: "frontera_norte", etiqueta: "Zona Libre de la Frontera Norte" },
    ],
  },
];

const CAMPOS_REGISTRO: DefCampo[] = [
  { campo: "registro_patronal", etiqueta: "Registro Patronal", requerido: true, mayusculas: true, ayuda: "11 caracteres, letras y números." },
  { campo: "estado", etiqueta: "Estado", requerido: true },
  { campo: "prima_riesgo", etiqueta: "Prima de Riesgo (%)", tipo: "numero", ayuda: "Por ejemplo 0.54355" },
  { campo: "activo", etiqueta: "Activo", tipo: "si_no" },
];

const CAMPOS_VIGENCIA: DefCampo[] = [
  { campo: "concepto", etiqueta: "Concepto", requerido: true, ayuda: "Por ejemplo «Opinión de cumplimiento IMSS»." },
  { campo: "vence", etiqueta: "Vence", tipo: "fecha", requerido: true },
  { campo: "activa", etiqueta: "Activa", tipo: "si_no" },
];

const TIPO_DOCUMENTO: Record<DocumentoConfig["tipo"], string> = {
  tarjeta_patronal: "Tarjeta Patronal",
  constancia: "Constancia",
  acuse: "Acuse",
  otro: "Otro",
};

/** Icono en la fila si alguno de sus campos tiene un cambio pendiente. */
function MarcaFila({ pendientes, tabla, id }: { pendientes: Map<string, CambioPropuesto>; tabla: TablaEmpresa; id: string }) {
  const hay = [...pendientes.keys()].some((k) => k.startsWith(`${tabla}:${id}:`));
  return hay ? <Clock className="ml-1 inline h-3.5 w-3.5 text-status-warning" aria-label="Cambio pendiente de aprobación" /> : null;
}

/**
 * Configuración de la empresa (personal de SISLA). Socio y admin editan y se aplica de inmediato; el nominista
 * asignado llena lo vacío y propone cambios a lo que ya tiene valor (los aprueba un socio o un admin). La regla la
 * aplica la base. Nunca se guardan ni muestran CIEC, e.firma, CSD ni accesos a portales.
 */
export default function EmpresaConfig() {
  const { empresa } = useEmpresa();
  const { opera, configura } = usePermisos();
  const { data, isLoading } = useConfigEmpresa(empresa?.id);
  const { data: cambios = [] } = useCambiosPendientes(empresa?.id ?? null);
  const pendientes = useMemo(() => indicePendientes(cambios), [cambios]);
  const [dialogo, setDialogo] = useState<{ tabla: TablaEmpresa; registro: Record<string, unknown> | null } | null>(null);
  if (!empresa) return null;
  const soloLectura = !opera;

  const camposNomina: DefCampo[] = [
    { campo: "nombre", etiqueta: "Nombre", requerido: true },
    { campo: "periodicidad", etiqueta: "Periodicidad", tipo: "opcion", requerido: true, opciones: (Object.keys(PERIODICIDAD_ETIQUETA) as Periodicidad[]).map((p) => ({ valor: p, etiqueta: PERIODICIDAD_ETIQUETA[p] })) },
    {
      campo: "tipo",
      etiqueta: "Tipo",
      tipo: "opcion",
      requerido: true,
      opciones: [
        { valor: "sueldos", etiqueta: "Sueldos y Salarios" },
        { valor: "asimilados", etiqueta: "Asimilados" },
      ],
    },
    { campo: "registro_patronal_id", etiqueta: "Registro Patronal", tipo: "opcion", opciones: (data?.registros ?? []).map((r) => ({ valor: r.id, etiqueta: r.registro_patronal })) },
    { campo: "encargado_id", etiqueta: "Encargado SISLA", tipo: "opcion", opciones: (data?.personal ?? []).map((p) => ({ valor: p.user_id, etiqueta: p.nombre })) },
    { campo: "activa", etiqueta: "Activa", tipo: "si_no" },
  ];
  const campos: Record<string, DefCampo[]> = {
    nom_registros_patronales: CAMPOS_REGISTRO,
    nom_nominas: camposNomina,
    nom_empresa_vigencias: CAMPOS_VIGENCIA,
  };
  const titulos: Record<string, string> = {
    nom_registros_patronales: "Registro Patronal",
    nom_nominas: "Nómina",
    nom_empresa_vigencias: "Vigencia",
  };
  const editar = (tabla: TablaEmpresa, registro: Record<string, unknown> | null) => setDialogo({ tabla, registro });
  const BotonEditar = ({ tabla, registro }: { tabla: TablaEmpresa; registro: Record<string, unknown> }) =>
    soloLectura ? null : (
      <Button variant="ghost" size="sm" onClick={() => editar(tabla, registro)} aria-label="Editar">
        <Pencil className="h-4 w-4" />
      </Button>
    );
  const BotonAgregar = ({ tabla, texto }: { tabla: TablaEmpresa; texto: string }) =>
    soloLectura ? null : (
      <Button size="sm" onClick={() => editar(tabla, null)}>
        <Plus className="mr-1.5 h-4 w-4" />
        {texto}
      </Button>
    );

  return (
    <>
      <PageHeader titulo="Empresa" nivel={1} tip={TIP_EMPRESA} />
      {soloLectura ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Lock className="h-4 w-4" aria-hidden /> Sólo lectura: no tienes asignada esta empresa.
        </p>
      ) : (
        !configura && (
          <p className="text-sm text-muted-foreground">
            Lo que esté vacío se guarda de inmediato. Si un dato ya tiene valor, tu cambio queda pendiente hasta que lo apruebe un socio o un admin.
          </p>
        )
      )}
      {isLoading || !data ? null : (
        <Tabs defaultValue="datos">
          <TabsList className="flex-wrap">
            <TabsTrigger value="datos">Datos Generales</TabsTrigger>
            <TabsTrigger value="registros">Registros Patronales</TabsTrigger>
            <TabsTrigger value="nominas">Nóminas</TabsTrigger>
            <TabsTrigger value="vigencias">Vigencias</TabsTrigger>
            <TabsTrigger value="documentos">Documentos</TabsTrigger>
            {configura && <TabsTrigger value="avisos">Avisos</TabsTrigger>}
          </TabsList>

          <TabsContent value="datos">
            <FormularioEnLinea tabla="nom_empresas" registro={data.empresa as unknown as Record<string, unknown>} empresaId={empresa.id} campos={CAMPOS_EMPRESA} pendientes={pendientes} configura={configura} soloLectura={soloLectura} />
          </TabsContent>

          <TabsContent value="registros" className="space-y-3">
            <div className="flex justify-end">
              <BotonAgregar tabla="nom_registros_patronales" texto="Agregar Registro" />
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Registro Patronal</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Prima de Riesgo</TableHead>
                    <TableHead>Activo</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.registros.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono">
                        {r.registro_patronal}
                        <MarcaFila pendientes={pendientes} tabla="nom_registros_patronales" id={r.id} />
                      </TableCell>
                      <TableCell>{r.estado}</TableCell>
                      <TableCell className="text-right font-mono">{r.prima_riesgo != null ? `${Number(r.prima_riesgo).toFixed(5)} %` : "—"}</TableCell>
                      <TableCell>{r.activo ? "Sí" : "No"}</TableCell>
                      <TableCell>
                        <BotonEditar tabla="nom_registros_patronales" registro={r as unknown as Record<string, unknown>} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {!data.registros.length && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        Sin registros patronales.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="nominas" className="space-y-3">
            <div className="flex justify-end">
              <BotonAgregar tabla="nom_nominas" texto="Agregar Nómina" />
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nómina</TableHead>
                    <TableHead>Periodicidad</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Encargado SISLA</TableHead>
                    <TableHead>Activa</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.nominas.map((n) => (
                    <TableRow key={n.id}>
                      <TableCell className="font-medium">
                        {n.nombre}
                        <MarcaFila pendientes={pendientes} tabla="nom_nominas" id={n.id} />
                      </TableCell>
                      <TableCell>{PERIODICIDAD_ETIQUETA[n.periodicidad]}</TableCell>
                      <TableCell>{n.tipo === "sueldos" ? "Sueldos y Salarios" : "Asimilados"}</TableCell>
                      <TableCell>{data.personal.find((p) => p.user_id === n.encargado_id)?.nombre ?? "—"}</TableCell>
                      <TableCell>{n.activa ? "Sí" : "No"}</TableCell>
                      <TableCell>
                        <BotonEditar tabla="nom_nominas" registro={n as unknown as Record<string, unknown>} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {!data.nominas.length && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        Sin nóminas.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="vigencias" className="space-y-3">
            <div className="flex justify-end">
              <BotonAgregar tabla="nom_empresa_vigencias" texto="Agregar Vigencia" />
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Concepto</TableHead>
                    <TableHead>Vence</TableHead>
                    <TableHead>Activa</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.vigencias.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell>
                        {v.concepto}
                        <MarcaFila pendientes={pendientes} tabla="nom_empresa_vigencias" id={v.id} />
                      </TableCell>
                      <TableCell>{fecha(v.vence)}</TableCell>
                      <TableCell>{v.activa ? "Sí" : "No"}</TableCell>
                      <TableCell>
                        <BotonEditar tabla="nom_empresa_vigencias" registro={v as unknown as Record<string, unknown>} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {!data.vigencias.length && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        Sin vigencias.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="documentos">
            <Documentos empresaId={empresa.id} documentos={data.documentos} pendientes={pendientes} soloLectura={soloLectura} />
          </TabsContent>

          {configura && (
            <TabsContent value="avisos">
              <Avisos empresaId={empresa.id} avisos={data.avisos} />
            </TabsContent>
          )}
        </Tabs>
      )}
      {dialogo && (
        <DialogoRegistro
          abierto
          cerrar={() => setDialogo(null)}
          titulo={`${dialogo.registro ? "Editar" : "Agregar"} ${titulos[dialogo.tabla]}`}
          tabla={dialogo.tabla}
          registro={dialogo.registro}
          empresaId={empresa.id}
          campos={campos[dialogo.tabla]}
          pendientes={pendientes}
          configura={configura}
        />
      )}
    </>
  );
}

function Documentos({ empresaId, documentos, pendientes, soloLectura }: { empresaId: string; documentos: DocumentoConfig[]; pendientes: Map<string, CambioPropuesto>; soloLectura: boolean }) {
  const subir = useSubirDocumento();
  const archivoReemplazo = useRef<HTMLInputElement>(null);
  const [reemplazar, setReemplazar] = useState<DocumentoConfig | null>(null);
  const [nuevo, setNuevo] = useState<{ tipo: DocumentoConfig["tipo"]; nombre: string; archivo: File | null } | null>(null);
  return (
    <div className="space-y-3">
      {!soloLectura && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setNuevo({ tipo: "otro", nombre: "", archivo: null })}>
            <Upload className="mr-1.5 h-4 w-4" />
            Subir Documento
          </Button>
        </div>
      )}
      <input
        ref={archivoReemplazo}
        type="file"
        className="hidden"
        aria-label="Archivo de reemplazo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && reemplazar) subir.mutate({ empresa_id: empresaId, archivo: f, documento: reemplazar });
          e.target.value = "";
          setReemplazar(null);
        }}
      />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Documento</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {documentos.map((d) => (
              <TableRow key={d.id}>
                <TableCell>
                  {d.nombre}
                  <CambioPendiente cambio={pendientes.get(clavePendiente("nom_empresa_documentos", d.id, "archivo_path"))} />
                </TableCell>
                <TableCell>{TIPO_DOCUMENTO[d.tipo]}</TableCell>
                <TableCell className="space-x-1 text-right">
                  <Button variant="ghost" size="sm" onClick={() => descargar(d.archivo_path)}>
                    <Download className="mr-1 h-4 w-4" />
                    Descargar
                  </Button>
                  {!soloLectura && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={subir.isPending || pendientes.has(clavePendiente("nom_empresa_documentos", d.id, "archivo_path"))}
                      onClick={() => {
                        setReemplazar(d);
                        archivoReemplazo.current?.click();
                      }}
                    >
                      <Upload className="mr-1 h-4 w-4" />
                      Reemplazar
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!documentos.length && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  Sin documentos.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">Reemplazar sube un archivo nuevo; el anterior se conserva en el historial (nada se borra).</p>
      <Dialog open={!!nuevo} onOpenChange={(o) => !o && setNuevo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Subir Documento</DialogTitle>
          </DialogHeader>
          {nuevo && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (nuevo.archivo) subir.mutate({ empresa_id: empresaId, archivo: nuevo.archivo, tipo: nuevo.tipo, nombre: nuevo.nombre.trim() }, { onSuccess: () => setNuevo(null) });
              }}
            >
              <div>
                <Label htmlFor="doc-tipo">Tipo</Label>
                <Select value={nuevo.tipo} onValueChange={(t) => setNuevo({ ...nuevo, tipo: t as DocumentoConfig["tipo"] })}>
                  <SelectTrigger id="doc-tipo" className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TIPO_DOCUMENTO).map(([v, t]) => (
                      <SelectItem key={v} value={v}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="doc-nombre">Nombre</Label>
                <Input id="doc-nombre" className="mt-1" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="doc-archivo">Archivo</Label>
                <Input id="doc-archivo" className="mt-1" type="file" onChange={(e) => setNuevo({ ...nuevo, archivo: e.target.files?.[0] ?? null })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setNuevo(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={!nuevo.archivo || !nuevo.nombre.trim() || subir.isPending}>
                  Subir
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const AVISO_VACIO = { titulo: "", texto: "", liga_texto: "", liga_url: "", vigente_desde: "", vigente_hasta: "", activo: true, todas: false };

function Avisos({ empresaId, avisos }: { empresaId: string; avisos: AvisoConfig[] }) {
  const guardar = useGuardarAviso();
  const [edicion, setEdicion] = useState<{ id?: string; v: typeof AVISO_VACIO } | null>(null);
  const abrir = (a?: AvisoConfig) =>
    setEdicion({
      id: a?.id,
      v: a
        ? { titulo: a.titulo, texto: a.texto ?? "", liga_texto: a.ligas[0]?.texto ?? "", liga_url: a.ligas[0]?.url ?? "", vigente_desde: a.vigente_desde, vigente_hasta: a.vigente_hasta ?? "", activo: a.activo, todas: a.empresa_id == null }
        : { ...AVISO_VACIO },
    });
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => abrir()}>
          <Plus className="mr-1.5 h-4 w-4" />
          Agregar Aviso
        </Button>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Aviso</TableHead>
              <TableHead>Para</TableHead>
              <TableHead>Vigencia</TableHead>
              <TableHead>Activo</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {avisos.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-medium">{a.titulo}</TableCell>
                <TableCell>{a.empresa_id ? "Esta empresa" : "Todas las empresas"}</TableCell>
                <TableCell>
                  {fecha(a.vigente_desde)}
                  {a.vigente_hasta ? ` al ${fecha(a.vigente_hasta)}` : ""}
                </TableCell>
                <TableCell>{a.activo ? "Sí" : "No"}</TableCell>
                <TableCell>
                  <Button variant="ghost" size="sm" onClick={() => abrir(a)} aria-label="Editar">
                    <Pencil className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!avisos.length && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  Sin avisos.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!edicion} onOpenChange={(o) => !o && setEdicion(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{edicion?.id ? "Editar Aviso" : "Agregar Aviso"}</DialogTitle>
          </DialogHeader>
          {edicion && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const v = edicion.v;
                guardar.mutate(
                  {
                    id: edicion.id,
                    valores: {
                      empresa_id: v.todas ? null : empresaId,
                      titulo: v.titulo.trim(),
                      texto: v.texto.trim() || null,
                      ligas: v.liga_url.trim() ? [{ texto: v.liga_texto.trim() || v.liga_url.trim(), url: v.liga_url.trim() }] : [],
                      ...(v.vigente_desde ? { vigente_desde: v.vigente_desde } : {}),
                      vigente_hasta: v.vigente_hasta || null,
                      activo: v.activo,
                    },
                  },
                  { onSuccess: () => setEdicion(null) },
                );
              }}
            >
              <div>
                <Label htmlFor="aviso-titulo">Título</Label>
                <Input id="aviso-titulo" className="mt-1" value={edicion.v.titulo} onChange={(e) => setEdicion({ ...edicion, v: { ...edicion.v, titulo: e.target.value } })} />
              </div>
              <div>
                <Label htmlFor="aviso-texto">Texto</Label>
                <Textarea id="aviso-texto" className="mt-1" value={edicion.v.texto} onChange={(e) => setEdicion({ ...edicion, v: { ...edicion.v, texto: e.target.value } })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="aviso-liga-texto">Texto de la Liga</Label>
                  <Input id="aviso-liga-texto" className="mt-1" value={edicion.v.liga_texto} onChange={(e) => setEdicion({ ...edicion, v: { ...edicion.v, liga_texto: e.target.value } })} />
                </div>
                <div>
                  <Label htmlFor="aviso-liga-url">Liga (https://…)</Label>
                  <Input id="aviso-liga-url" className="mt-1" type="url" value={edicion.v.liga_url} onChange={(e) => setEdicion({ ...edicion, v: { ...edicion.v, liga_url: e.target.value } })} />
                </div>
                <div>
                  <Label htmlFor="aviso-desde">Vigente Desde</Label>
                  <Input id="aviso-desde" className="mt-1" type="date" value={edicion.v.vigente_desde} onChange={(e) => setEdicion({ ...edicion, v: { ...edicion.v, vigente_desde: e.target.value } })} />
                </div>
                <div>
                  <Label htmlFor="aviso-hasta">Vigente Hasta</Label>
                  <Input id="aviso-hasta" className="mt-1" type="date" value={edicion.v.vigente_hasta} onChange={(e) => setEdicion({ ...edicion, v: { ...edicion.v, vigente_hasta: e.target.value } })} />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Switch id="aviso-todas" checked={edicion.v.todas} onCheckedChange={(x) => setEdicion({ ...edicion, v: { ...edicion.v, todas: x } })} />
                <Label htmlFor="aviso-todas">Para todas las empresas</Label>
              </div>
              <div className="flex items-center gap-3">
                <Switch id="aviso-activo" checked={edicion.v.activo} onCheckedChange={(x) => setEdicion({ ...edicion, v: { ...edicion.v, activo: x } })} />
                <Label htmlFor="aviso-activo">Activo</Label>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEdicion(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={!edicion.v.titulo.trim() || guardar.isPending}>
                  Guardar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
