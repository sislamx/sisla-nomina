import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { EditorSolicitud } from "@/components/solicitudes/EditorSolicitud";
import { useDatos } from "@/hooks/useDatos";
import { usePermisos } from "@/hooks/usePermisos";
import { HORARIO_BASE } from "@/lib/jornada";
import type { TipoSolicitud } from "@/lib/nomina";
import { TIP_SOLICITUDES } from "@/lib/tips";

const TITULO: Partial<Record<TipoSolicitud, string>> = {
  alta: "Solicitar Alta",
  baja: "Solicitar Baja",
  cambio_salario: "Solicitar Cambio de Salario",
  otra: "Nueva Solicitud",
};

/** /solicitudes/nueva/:tipo — alta, baja (?preaviso=1 para sólo avisar), cambio_salario u otra. */
export default function NuevaSolicitud() {
  const { tipo } = useParams<{ tipo: TipoSolicitud }>();
  const [params] = useSearchParams();
  const { solicita } = usePermisos();
  const datos = useDatos();
  // Incidencias: fase 2.
  if (!tipo || !TITULO[tipo] || !solicita) return <Navigate to="/solicitudes" replace />;

  const preaviso = tipo === "baja" && params.get("preaviso") === "1";
  const empleado = datos.empleados.find((e) => e.id === params.get("empleado") && e.estatus === "activo") ?? null;
  const inicial: Record<string, unknown> =
    tipo === "alta"
      ? { horario: HORARIO_BASE }
      : empleado
        ? { nombre_completo: empleado.nombre, fecha_inicio: empleado.fecha_ingreso, sueldo: empleado.sueldo, periodicidad: empleado.periodicidad }
        : {};

  return (
    <>
      <PageHeader titulo={preaviso ? "Avisar Baja" : TITULO[tipo]!} nivel={1} tip={TIP_SOLICITUDES} />
      {datos.ejemplo && <AvisoEjemplo />}
      {preaviso && (
        <p className="text-sm text-muted-foreground">
          Avísanos en cuanto sepas que alguien se va. Sólo necesitamos quién y su último día; el resto lo completas después.
        </p>
      )}
      <EditorSolicitud key={`${tipo}-${preaviso}`} tipo={tipo} preaviso={preaviso} inicial={inicial} empleadoInicial={empleado?.id ?? null} />
    </>
  );
}
