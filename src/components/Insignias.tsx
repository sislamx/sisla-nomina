import { cn } from "@/lib/utils";
import {
  ESTADO_CALCULO_ETIQUETA,
  ESTADO_SOLICITUD_ETIQUETA,
  type EstadoCalculo,
  type EstadoSolicitud,
} from "@/lib/nomina";
import type { Semaforo } from "@/lib/resumen";

const TONO = {
  info: "bg-status-info-muted text-status-info dark:bg-status-info/20",
  warning: "bg-status-warning-muted text-amber-800 dark:bg-status-warning/20 dark:text-amber-300",
  success: "bg-status-success-muted text-emerald-800 dark:bg-status-success/20 dark:text-emerald-300",
  danger: "bg-status-danger-muted text-status-danger dark:bg-status-danger/20",
  neutral: "bg-status-neutral-muted text-status-neutral dark:bg-muted",
} as const;

function Insignia({ tono, children, className }: { tono: keyof typeof TONO; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", TONO[tono], className)}>{children}</span>;
}

const TONO_SOLICITUD: Record<EstadoSolicitud, keyof typeof TONO> = {
  preavisada: "info",
  borrador: "neutral",
  recibida: "info",
  falta_informacion: "danger",
  en_calculo: "warning",
  pendiente_pago: "warning",
  presentada_imss: "success",
  cerrada: "success",
  cancelada: "neutral",
};

export const EstadoSolicitudBadge = ({ estado }: { estado: EstadoSolicitud }) => (
  <Insignia tono={TONO_SOLICITUD[estado]}>{ESTADO_SOLICITUD_ETIQUETA[estado]}</Insignia>
);

const TONO_CALCULO: Record<EstadoCalculo, keyof typeof TONO> = {
  borrador: "neutral",
  pendiente_aprobacion: "warning",
  cambios_solicitados: "danger",
  aprobado: "success",
  reemplazado: "neutral",
};

export const EstadoCalculoBadge = ({ estado }: { estado: EstadoCalculo }) => (
  <Insignia tono={TONO_CALCULO[estado]}>{ESTADO_CALCULO_ETIQUETA[estado]}</Insignia>
);

export const ExtemporaneaBadge = () => <Insignia tono="danger">Extemporánea</Insignia>;

const SEMAFORO: Record<Semaforo, { tono: keyof typeof TONO; texto: string }> = {
  verde: { tono: "success", texto: "Vigente" },
  amarillo: { tono: "warning", texto: "Por Vencer" },
  rojo: { tono: "danger", texto: "Urgente" },
};

export const SemaforoBadge = ({ valor }: { valor: Semaforo }) => (
  <Insignia tono={SEMAFORO[valor].tono}>
    <span aria-hidden className={cn("mr-1 inline-block h-2 w-2 rounded-full", valor === "verde" ? "bg-status-success" : valor === "amarillo" ? "bg-status-warning" : "bg-status-danger")} />
    {SEMAFORO[valor].texto}
  </Insignia>
);
