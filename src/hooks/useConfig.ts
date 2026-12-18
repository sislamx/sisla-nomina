// Datos y acciones de configuración (empresa, usuarios, cambios por aprobar, notificaciones, parámetros).
// Lo que se puede hacer lo decide la base (RLS y triggers de 20261218120000_nom_edicion); aquí sólo se pide.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MODO_DEMO } from "@/lib/demo";
import { AVISOS_EJEMPLO, EMPRESAS_EJEMPLO, USUARIO_DEMO, datosEjemplo } from "@/lib/ejemplo";
import {
  camposPropuestos,
  rutaDocumento,
  type AsignacionUsuario,
  type CambioPropuesto,
  type Notificacion,
  type PerfilUsuario,
  type ProblemaCuenta,
  type TablaEmpresa,
  type Valor,
} from "@/lib/edicion";
import type { Empresa, Periodicidad, Rol } from "@/lib/nomina";

export interface RegistroConfig {
  id: string;
  empresa_id: string;
  registro_patronal: string;
  estado: string;
  prima_riesgo: number | null;
  activo: boolean;
}
export interface NominaConfig {
  id: string;
  empresa_id: string;
  registro_patronal_id: string | null;
  nombre: string;
  periodicidad: Periodicidad;
  tipo: "sueldos" | "asimilados";
  encargado_id: string | null;
  activa: boolean;
}
export interface VigenciaConfig {
  id: string;
  empresa_id: string;
  concepto: string;
  vence: string;
  activa: boolean;
}
export interface DocumentoConfig {
  id: string;
  empresa_id: string;
  tipo: "tarjeta_patronal" | "constancia" | "acuse" | "otro";
  nombre: string;
  archivo_path: string;
  activo: boolean;
}
export interface AvisoConfig {
  id: string;
  empresa_id: string | null;
  titulo: string;
  texto: string | null;
  ligas: { texto: string; url: string }[];
  vigente_desde: string;
  vigente_hasta: string | null;
  activo: boolean;
}
export interface ConfigEmpresa {
  empresa: Empresa;
  registros: RegistroConfig[];
  nominas: NominaConfig[];
  vigencias: VigenciaConfig[];
  documentos: DocumentoConfig[];
  avisos: AvisoConfig[];
  /** Personal de SISLA activo (para «Encargado»). */
  personal: { user_id: string; nombre: string }[];
}

const DEMO_SIN_GUARDAR = "Modo demostración: no se guarda nada.";

function sinDemo() {
  if (MODO_DEMO) {
    toast.info(DEMO_SIN_GUARDAR);
    return true;
  }
  return false;
}

function mensajeError(e: unknown) {
  const m = (e as { message?: string })?.message ?? "";
  if (/row-level security|permission denied/i.test(m)) return "No tienes permiso para este cambio.";
  if (/duplicate key|unique/i.test(m)) return "Ya existe un registro con ese dato.";
  if (/check constraint|violates check/i.test(m)) return "Revisa el formato de los datos.";
  return m || "No se pudo guardar.";
}

export function configDemo(empresaId: string): ConfigEmpresa {
  const e = EMPRESAS_EJEMPLO.find((x) => x.id === empresaId) ?? EMPRESAS_EJEMPLO[0];
  const d = datosEjemplo(e.id);
  return {
    empresa: e,
    registros: d.registros.map((r) => ({ ...r, activo: true })),
    nominas: d.nominas.map((n) => ({ ...n, encargado_id: USUARIO_DEMO })),
    vigencias: d.vigencias.map((v) => ({ ...v, empresa_id: e.id, activa: true })),
    documentos: d.documentos.map((x) => ({ ...x, empresa_id: e.id, activo: true })),
    avisos: AVISOS_EJEMPLO.map((a) => ({ ...a, empresa_id: null, vigente_desde: "2026-12-01", vigente_hasta: null, activo: true })),
    personal: [{ user_id: USUARIO_DEMO, nombre: "Nominista Ficticio" }],
  };
}

/** Toda la configuración de una empresa. */
export function useConfigEmpresa(empresaId: string | null | undefined) {
  return useQuery({
    queryKey: ["config", empresaId],
    enabled: !!empresaId,
    queryFn: async (): Promise<ConfigEmpresa> => {
      if (MODO_DEMO) return configDemo(empresaId!);
      const id = empresaId!;
      const [e, r, n, v, d, a, p] = await Promise.all([
        supabase.from("nom_empresas").select("id, razon_social, rfc, nombre_corto, domicilio_imss, buzon_imss_contacto, buzon_imss_correo, zona_salario_minimo, activa").eq("id", id).single(),
        supabase.from("nom_registros_patronales").select("id, empresa_id, registro_patronal, estado, prima_riesgo, activo").eq("empresa_id", id).order("registro_patronal"),
        supabase.from("nom_nominas").select("id, empresa_id, registro_patronal_id, nombre, periodicidad, tipo, encargado_id, activa").eq("empresa_id", id).order("nombre"),
        supabase.from("nom_empresa_vigencias").select("id, empresa_id, concepto, vence, activa").eq("empresa_id", id).order("vence"),
        supabase.from("nom_empresa_documentos").select("id, empresa_id, tipo, nombre, archivo_path, activo").eq("empresa_id", id).order("nombre"),
        supabase.from("nom_avisos").select("id, empresa_id, titulo, texto, ligas, vigente_desde, vigente_hasta, activo").or(`empresa_id.is.null,empresa_id.eq.${id}`).order("vigente_desde", { ascending: false }),
        supabase.from("nom_perfiles").select("user_id, nombre").in("rol", ["socio", "admin", "nominista"]).eq("activo", true).order("nombre"),
      ]);
      for (const x of [e, r, n, v, d, a, p]) if (x.error) throw x.error;
      return {
        empresa: e.data as Empresa,
        registros: (r.data ?? []) as RegistroConfig[],
        nominas: (n.data ?? []) as NominaConfig[],
        vigencias: (v.data ?? []) as VigenciaConfig[],
        documentos: (d.data ?? []) as DocumentoConfig[],
        avisos: (a.data ?? []) as AvisoConfig[],
        personal: p.data ?? [],
      };
    },
  });
}

/** Cambios pendientes (de una empresa, o de todas si empresaId es null). La RLS deja verlos a quien opera. */
export function useCambiosPendientes(empresaId: string | null, activo = true) {
  return useQuery({
    queryKey: ["cambios", empresaId],
    enabled: activo,
    refetchInterval: 60_000,
    queryFn: async (): Promise<CambioPropuesto[]> => {
      if (MODO_DEMO) return [];
      let q = supabase
        .from("nom_cambios_propuestos")
        .select("id, empresa_id, tabla, registro_id, campo, valor_anterior, valor_propuesto, propuesto_por, propuesto_at, estado, motivo_rechazo, nom_empresas(nombre_corto), proponente:nom_perfiles!propuesto_por(nombre)")
        .eq("estado", "pendiente")
        .order("propuesto_at");
      if (empresaId) q = q.eq("empresa_id", empresaId);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((c: Record<string, unknown>) => ({
        ...(c as unknown as CambioPropuesto),
        empresa: (c.nom_empresas as { nombre_corto?: string } | null)?.nombre_corto,
        proponente: (c.proponente as { nombre?: string } | null)?.nombre,
      }));
    },
  });
}

function useRefrescar() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["config"] });
    qc.invalidateQueries({ queryKey: ["cambios"] });
    qc.invalidateQueries({ queryKey: ["notificaciones"] });
    qc.invalidateQueries({ queryKey: ["empresas"] });
  };
}

export interface Guardar {
  tabla: TablaEmpresa;
  /** Sin id: registro nuevo. */
  id?: string;
  empresa_id: string;
  valores: Record<string, Valor>;
}

/**
 * Guarda datos de la empresa. La base aplica o propone campo por campo; al terminar se avisa cuáles quedaron
 * «pendientes de aprobación».
 */
export function useGuardarEmpresa() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ tabla, id, empresa_id, valores }: Guardar) => {
      if (sinDemo()) return { propuestos: [] as string[] };
      if (!Object.keys(valores).length) return { propuestos: [] };
      if (!id) {
        const fila = tabla === "nom_empresas" ? valores : { ...valores, empresa_id };
        const { error } = await supabase.from(tabla).insert(fila);
        if (error) throw error;
        return { propuestos: [] };
      }
      const { data, error } = await supabase.from(tabla).update(valores).eq("id", id).select().maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No tienes permiso para este cambio.");
      return { propuestos: camposPropuestos(valores, data as Record<string, unknown>) };
    },
    onSuccess: ({ propuestos }) => {
      if (MODO_DEMO) return;
      if (propuestos.length) toast.info("Cambio enviado para aprobación: se aplicará cuando lo apruebe un socio o un admin.");
      else toast.success("Guardado.");
      refrescar();
    },
    onError: (e) => toast.error(mensajeError(e)),
  });
}

/** Sube un documento y lo registra (nuevo) o reemplaza su archivo (cambio de archivo_path; nada se borra). */
export function useSubirDocumento() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ empresa_id, archivo, documento, tipo, nombre }: { empresa_id: string; archivo: File; documento?: DocumentoConfig; tipo?: DocumentoConfig["tipo"]; nombre?: string }) => {
      if (sinDemo()) return { propuestos: [] as string[] };
      const ruta = rutaDocumento(empresa_id, archivo.name);
      const subida = await supabase.storage.from("nomina").upload(ruta, archivo, { upsert: false, contentType: archivo.type || undefined });
      if (subida.error) throw subida.error;
      if (documento) {
        const { data, error } = await supabase.from("nom_empresa_documentos").update({ archivo_path: ruta }).eq("id", documento.id).select().maybeSingle();
        if (error) throw error;
        return { propuestos: camposPropuestos({ archivo_path: ruta }, data as Record<string, unknown>) };
      }
      const { error } = await supabase.from("nom_empresa_documentos").insert({ empresa_id, tipo, nombre, archivo_path: ruta });
      if (error) throw error;
      return { propuestos: [] };
    },
    onSuccess: ({ propuestos }) => {
      if (MODO_DEMO) return;
      toast[propuestos.length ? "info" : "success"](propuestos.length ? "Reemplazo enviado para aprobación." : "Documento guardado.");
      refrescar();
    },
    onError: (e) => toast.error(mensajeError(e)),
  });
}

/** Avisos (sólo socio y admin): no siguen la regla de cambios propuestos. */
export function useGuardarAviso() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ id, valores }: { id?: string; valores: Partial<AvisoConfig> }) => {
      if (sinDemo()) return;
      const { error } = id ? await supabase.from("nom_avisos").update(valores).eq("id", id) : await supabase.from("nom_avisos").insert(valores);
      if (error) throw error;
      toast.success("Aviso guardado.");
    },
    onSuccess: refrescar,
    onError: (e) => toast.error(mensajeError(e)),
  });
}

/** Aprobar o rechazar (el servidor aplica el cambio al aprobar). */
export function useResolverCambio() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ id, aprobar, motivo }: { id: string; aprobar: boolean; motivo?: string }) => {
      if (sinDemo()) return;
      const { error } = await supabase.rpc("nom_resolver_cambio", { _cambio: id, _aprobar: aprobar, _motivo: motivo ?? null });
      if (error) throw error;
      toast.success(aprobar ? "Cambio aprobado y aplicado." : "Cambio rechazado.");
    },
    onSuccess: refrescar,
    onError: (e) => toast.error((e as Error).message || "No se pudo resolver el cambio."),
  });
}

// ── Notificaciones ─────────────────────────────────────────────────────────
export function useNotificaciones(activo: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["notificaciones", user?.id],
    enabled: activo && !!user,
    refetchInterval: 60_000,
    queryFn: async (): Promise<Notificacion[]> => {
      if (MODO_DEMO) return [];
      const { data, error } = await supabase
        .from("nom_notificaciones")
        .select("id, empresa_id, tipo, titulo, detalle, leida_at, created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as Notificacion[];
    },
  });
}

export function useMarcarLeidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids?: string[]) => {
      if (MODO_DEMO) return;
      const { error } = await supabase.rpc("nom_marcar_leidas", { _ids: ids ?? null });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notificaciones"] }),
  });
}

// ── Usuarios (sólo socio y admin) ─────────────────────────────────────────
export function useUsuarios() {
  return useQuery({
    queryKey: ["usuarios"],
    queryFn: async (): Promise<{ perfiles: PerfilUsuario[]; asignaciones: AsignacionUsuario[] }> => {
      if (MODO_DEMO) {
        const d = datosEjemplo(EMPRESAS_EJEMPLO[0].id);
        return {
          perfiles: [
            { user_id: USUARIO_DEMO, nombre: "Usuario Demo", correo: "demo@example.invalid", rol: "socio", activo: true },
            ...d.usuarios.map((u) => ({ user_id: u.user_id, nombre: u.nombre, correo: u.correo, rol: "cliente" as Rol, activo: true })),
          ],
          asignaciones: d.usuarios.map((u, i) => ({ id: `demo-${i}`, empresa_id: u.empresa_id, user_id: u.user_id, puede_solicitar: u.puede_solicitar, puede_aprobar: u.puede_aprobar, activo: u.activo })),
        };
      }
      const [p, a] = await Promise.all([
        supabase.from("nom_perfiles").select("user_id, nombre, correo, rol, activo").order("nombre"),
        supabase.from("nom_empresa_usuarios").select("id, empresa_id, user_id, puede_solicitar, puede_aprobar, activo"),
      ]);
      if (p.error) throw p.error;
      if (a.error) throw a.error;
      return { perfiles: (p.data ?? []) as PerfilUsuario[], asignaciones: (a.data ?? []) as AsignacionUsuario[] };
    },
  });
}

/** Todas las empresas (activas e inactivas) para asignar. */
export function useTodasEmpresas() {
  return useQuery({
    queryKey: ["todas-empresas"],
    queryFn: async () => {
      if (MODO_DEMO) return EMPRESAS_EJEMPLO.map((e) => ({ id: e.id, nombre_corto: e.nombre_corto, activa: e.activa }));
      const { data, error } = await supabase.from("nom_empresas").select("id, nombre_corto, activa").order("nombre_corto");
      if (error) throw error;
      return data ?? [];
    },
  });
}

function useRefrescarUsuarios() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["usuarios"] });
    qc.invalidateQueries({ queryKey: ["control-cuentas"] });
  };
}

export type PeticionUsuario =
  | { accion: "crear"; correo: string; nombre: string; rol: Rol; modo: "invitacion" | "temporal" }
  | { accion: "desactivar" | "reactivar" | "temporal"; user_id: string };

/** Crear, desactivar, reactivar o dar una contraseña temporal nueva: sólo por la Edge Function gestionar-usuario (Auth y perfil juntos). */
export function useGestionarUsuario() {
  const refrescar = useRefrescarUsuarios();
  return useMutation({
    mutationFn: async (p: PeticionUsuario): Promise<{ contrasena_temporal?: string | null } | null> => {
      if (sinDemo()) return null;
      const { data, error } = await supabase.functions.invoke("gestionar-usuario", { body: p });
      if (error) {
        const ctx = (error as { context?: Response }).context;
        const cuerpo = ctx ? await ctx.json().catch(() => null) : null;
        throw new Error(cuerpo?.error ?? "No se pudo completar la acción.");
      }
      return data;
    },
    onSuccess: refrescar,
    onError: (e) => toast.error((e as Error).message),
  });
}

export function useActualizarPerfil() {
  const refrescar = useRefrescarUsuarios();
  return useMutation({
    mutationFn: async ({ user_id, valores }: { user_id: string; valores: { nombre?: string; rol?: Rol } }) => {
      if (sinDemo()) return;
      const { data, error } = await supabase.from("nom_perfiles").update(valores).eq("user_id", user_id).select("user_id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No tienes permiso para este cambio.");
      toast.success("Usuario actualizado.");
    },
    onSuccess: refrescar,
    onError: (e) => toast.error((e as Error).message.replace(/^.*?: /, "") || "No se pudo guardar."),
  });
}

export function useGuardarAsignacion() {
  const refrescar = useRefrescarUsuarios();
  return useMutation({
    mutationFn: async (a: Omit<AsignacionUsuario, "id"> & { id?: string }) => {
      if (sinDemo()) return;
      const { id, ...valores } = a;
      const { error } = id
        ? await supabase.from("nom_empresa_usuarios").update({ puede_solicitar: valores.puede_solicitar, puede_aprobar: valores.puede_aprobar, activo: valores.activo }).eq("id", id)
        : await supabase.from("nom_empresa_usuarios").insert(valores);
      if (error) throw error;
      toast.success("Asignación guardada.");
    },
    onSuccess: refrescar,
    onError: (e) => toast.error(mensajeError(e)),
  });
}

/** Vista de control de cuentas: debe salir vacía. */
export function useControlCuentas() {
  return useQuery({
    queryKey: ["control-cuentas"],
    queryFn: async (): Promise<ProblemaCuenta[]> => {
      if (MODO_DEMO) return [];
      const { data, error } = await supabase.from("nom_control_cuentas").select("problema, user_id, correo_auth, correo_perfil");
      if (error) throw error;
      return (data ?? []) as ProblemaCuenta[];
    },
  });
}

// ── Parámetros y días inhábiles (sólo socio y admin; una fila nueva por vigencia) ──
export function useAgregarParametro() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ clave, vigente_desde, valor }: { clave: string; vigente_desde: string; valor: unknown }) => {
      if (sinDemo()) return;
      const { error } = await supabase.from("nom_parametros").insert({ clave, vigente_desde, anio: Number(vigente_desde.slice(0, 4)), valor });
      if (error) throw error;
      toast.success("Vigencia agregada.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["parametros"] }),
    onError: (e) => toast.error(mensajeError(e)),
  });
}

export function useDiaInhabil() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { fecha: string; descripcion?: string; desactivar?: boolean }) => {
      if (sinDemo()) return;
      const { error } = p.desactivar
        ? await supabase.from("nom_dias_inhabiles").update({ activo: false }).eq("fecha", p.fecha)
        : await supabase.from("nom_dias_inhabiles").upsert({ fecha: p.fecha, descripcion: p.descripcion, activo: true }, { onConflict: "fecha" });
      if (error) throw error;
      toast.success(p.desactivar ? "Día inhábil quitado." : "Día inhábil guardado.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["parametros"] }),
    onError: (e) => toast.error(mensajeError(e)),
  });
}
