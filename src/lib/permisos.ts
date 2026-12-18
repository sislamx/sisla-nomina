// Permisos en la empresa elegida. Espejo de private.nom_puede_* (la base los vuelve a exigir).
import type { Asignacion, Perfil } from "@/lib/nomina";

export interface Permisos {
  perfil: Perfil | null;
  /** socio o admin: ven todas las empresas. */
  global: boolean;
  /** Personal de SISLA (socio, admin o nominista). */
  sisla: boolean;
  socio: boolean;
  /** Configura (empresa, usuarios, parámetros, avisos) y aprueba cambios propuestos: socio o admin. */
  configura: boolean;
  /** Opera la empresa: Bandeja, padrón, cálculos, calendario. */
  opera: boolean;
  /** Llena solicitudes y registra vacaciones. */
  solicita: boolean;
  /** Aprueba cálculos (sólo con puede_aprobar en la empresa). */
  aprueba: boolean;
  /** Empresas asignadas al usuario («mis empresas»). */
  asignadas: ReadonlySet<string>;
}

export function permisos(perfil: Perfil | null | undefined, asignaciones: Asignacion[], empresaId: string | null): Permisos {
  const activo = !!perfil?.activo;
  const rol = activo ? perfil!.rol : null;
  const asignadas = new Set(asignaciones.filter((a) => a.activo).map((a) => a.empresa_id));
  const asig = asignaciones.find((a) => a.activo && a.empresa_id === empresaId);
  const global = rol === "socio" || rol === "admin";
  const opera = global || (rol === "nominista" && !!asig);
  return {
    perfil: perfil ?? null,
    global,
    sisla: global || rol === "nominista",
    socio: rol === "socio",
    configura: global,
    opera,
    solicita: opera || (rol === "cliente" && !!asig?.puede_solicitar),
    aprueba: !!asig?.puede_aprobar,
    asignadas,
  };
}
