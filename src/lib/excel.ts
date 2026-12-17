// Exportar el padrón a Excel. Sólo las columnas que se ven en pantalla (sin datos personales de más).
import { cargarModulo } from "@/lib/recargaModulos";
import { MOTIVO_BAJA_ETIQUETA, PERIODICIDAD_ETIQUETA, type Empleado, type Vacaciones } from "@/lib/nomina";

export const COLUMNAS_ACTIVOS = ["Nombre", "Puesto", "Desde", "Sueldo", "Periodicidad", "Vacaciones Corresponden", "Tomadas", "Saldo"];
export const COLUMNAS_HISTORICO = ["Nombre", "Puesto", "Desde", "Fecha de Baja", "Motivo"];

export function filasPadron(empleados: Empleado[], vacaciones: Vacaciones[], historico: boolean): (string | number | null)[][] {
  const v = new Map(vacaciones.map((x) => [x.empleado_id, x]));
  return empleados.map((e) =>
    historico
      ? [e.nombre, e.puesto, e.fecha_ingreso, e.fecha_baja, e.motivo_baja ? MOTIVO_BAJA_ETIQUETA[e.motivo_baja] : null]
      : [
          e.nombre,
          e.puesto,
          e.fecha_ingreso,
          e.sueldo,
          e.periodicidad ? PERIODICIDAD_ETIQUETA[e.periodicidad] : null,
          v.get(e.id)?.dias_corresponden ?? null,
          v.get(e.id)?.dias_tomados ?? null,
          v.get(e.id)?.saldo ?? null,
        ],
  );
}

export async function exportarPadron(a: { empresa: string; empleados: Empleado[]; vacaciones: Vacaciones[]; historico: boolean }) {
  const { default: ExcelJS } = await cargarModulo(() => import("exceljs"));
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet(a.historico ? "Histórico" : "Activos");
  hoja.addRow(a.historico ? COLUMNAS_HISTORICO : COLUMNAS_ACTIVOS).font = { bold: true };
  for (const f of filasPadron(a.empleados, a.vacaciones, a.historico)) hoja.addRow(f);
  hoja.columns.forEach((c) => (c.width = 22));
  const buffer = await libro.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const liga = document.createElement("a");
  liga.href = url;
  liga.download = `Padrón ${a.historico ? "Histórico" : "Activos"} - ${a.empresa}.xlsx`.replace(/[\\/:*?"<>|]+/g, " ");
  liga.click();
  URL.revokeObjectURL(url);
}
