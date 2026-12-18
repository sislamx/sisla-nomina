// Pantallas de operación conectadas a la base: qué se consulta, regla de roles, subir cálculo y acciones de SISLA.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { EMPRESAS_EJEMPLO, datosEjemplo } from "@/lib/ejemplo";

// Supabase falso: anota cada consulta (tabla, columnas y filtros) y responde con filas fijas.
const consultas: { tabla: string; columnas?: string; filtros: string[] }[] = [];
const filas: Record<string, unknown[]> = {
  nom_avisos: [
    { id: "a1", titulo: "Vigente", texto: null, ligas: [], vigente_desde: "2026-01-01", vigente_hasta: null },
    { id: "a2", titulo: "Vencido", texto: null, ligas: [], vigente_desde: "2026-01-01", vigente_hasta: "2026-06-30" },
    { id: "a3", titulo: "Futuro", texto: null, ligas: null, vigente_desde: "2027-06-01", vigente_hasta: null },
  ],
  nom_nominas: [{ id: "n1", empresa_id: "e", registro_patronal_id: null, nombre: "Quincenal", periodicidad: "quincenal", tipo: "sueldos", encargado_id: "u1", activa: true }],
  nom_perfiles: [{ user_id: "u1", nombre: "Nominista Ficticio" }],
};
function consulta(tabla: string) {
  const c = { tabla, columnas: undefined as string | undefined, filtros: [] as string[] };
  consultas.push(c);
  const q: Record<string, unknown> = {
    select: (col: string) => ((c.columnas = col), q),
    eq: (k: string, v: unknown) => (c.filtros.push(`${k}=${v}`), q),
    or: (f: string) => (c.filtros.push(`or(${f})`), q),
    in: (k: string) => (c.filtros.push(`${k} in`), q),
    order: () => q,
    then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: filas[tabla] ?? [], error: null }).then(ok),
  };
  return q;
}
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {}, from: (t: string) => consulta(t) } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ session: null, loading: false, user: null, signOut: vi.fn() }) }));
const EMPRESA = EMPRESAS_EJEMPLO[0];
vi.mock("@/hooks/useEmpresa", () => ({ useEmpresa: () => ({ empresa: EMPRESA, empresas: EMPRESAS_EJEMPLO, cargando: false, error: false, elegir: vi.fn(), olvidar: vi.fn() }) }));
const permisos = { perfil: null, global: true, sisla: true, socio: true, configura: true, opera: true, solicita: true, aprueba: false, asignadas: new Set<string>() };
vi.mock("@/hooks/usePermisos", () => ({ usePermisos: () => permisos }));
const estado = vi.hoisted(() => ({ datos: null as unknown }));
vi.mock("@/hooks/useDatos", async (orig) => {
  const o = await orig<typeof import("@/hooks/useDatos")>();
  estado.datos = { ...o.datosDemo("e0000000-0000-4000-8000-000000000001"), ejemplo: false };
  return { ...o, useDatos: () => estado.datos, useRecargar: () => async () => {}, useInhabiles: () => new Set<string>() };
});

import { cargarOperacion } from "@/hooks/useDatos";
import { puedeGestionar } from "@/lib/permisos";
import { puedeGestionar as puedeGestionarEdge } from "../../supabase/functions/_shared/usuarios";
import { faltaCalculo, rutaCalculo } from "@/lib/calculos";
import { ACCION_ETIQUETA } from "@/lib/transiciones";
import DetalleSolicitud from "@/pages/DetalleSolicitud";
import Aprobaciones from "@/pages/Aprobaciones";
import Calendario from "@/pages/Calendario";

describe("carga de operación desde la base", () => {
  it("consulta cada tabla de la empresa; del padrón no pide RFC, CURP ni NSS", async () => {
    consultas.length = 0;
    const d = await cargarOperacion("e", "2026-12-18");
    const tablas = consultas.map((c) => c.tabla);
    for (const t of ["nom_registros_patronales", "nom_nominas", "nom_empleados", "nom_vacaciones", "nom_vacaciones_movimientos", "nom_solicitudes", "nom_calculos", "nom_calendario", "nom_empresa_vigencias", "nom_empresa_documentos", "nom_avisos"]) {
      expect(tablas).toContain(t);
      if (t !== "nom_avisos") expect(consultas.find((c) => c.tabla === t)!.filtros).toContain("empresa_id=e");
    }
    const empleados = consultas.find((c) => c.tabla === "nom_empleados")!.columnas!;
    expect(empleados).not.toMatch(/\b(rfc|curp|nss)\b/);
    // Avisos: generales o de la empresa, y sólo los vigentes hoy.
    expect(consultas.find((c) => c.tabla === "nom_avisos")!.filtros).toContain("or(empresa_id.is.null,empresa_id.eq.e)");
    expect(d.avisos.map((a) => a.titulo)).toEqual(["Vigente"]);
    // El encargado de la nómina se muestra con su nombre.
    expect(d.nominas[0].encargado).toBe("Nominista Ficticio");
  });
});

describe("regla de roles (app y Edge Function)", () => {
  for (const [nombre, f] of [["app", puedeGestionar], ["edge", puedeGestionarEdge]] as const) {
    it(`${nombre}: el admin maneja sólo noministas y clientes; el socio a todos`, () => {
      expect(f("admin", null, "socio")).toBe(false);
      expect(f("admin", null, "admin")).toBe(false);
      expect(f("admin", null, "nominista")).toBe(true);
      expect(f("admin", null, "cliente")).toBe(true);
      expect(f("admin", "nominista", "admin")).toBe(false);
      expect(f("admin", "nominista", "socio")).toBe(false);
      expect(f("admin", "socio", null)).toBe(false); // desactivar a un socio
      expect(f("admin", "admin", null)).toBe(false);
      expect(f("admin", "cliente", null)).toBe(true);
      expect(f("socio", "socio", null)).toBe(true);
      expect(f("socio", null, "admin")).toBe(true);
      expect(f("socio", "nominista", "socio")).toBe(true);
      expect(f("nominista", null, "cliente")).toBe(false);
      expect(f("cliente", null, "cliente")).toBe(false);
      expect(f(undefined, null, "cliente")).toBe(false);
    });
  }
});

describe("subir cálculo", () => {
  it("pide nómina, periodo válido, archivo, personas y neto; la ruta queda en {empresa}/calculos/", () => {
    const archivo = new File(["x"], "Cálculo 1a quincena.pdf");
    expect(faltaCalculo({ nomina: "", desde: "", hasta: "", archivo: null, totales: {} })).toEqual(["la nómina", "el periodo", "el archivo", "personas", "neto a pagar"]);
    expect(faltaCalculo({ nomina: "n", desde: "2027-01-15", hasta: "2027-01-01", archivo, totales: { empleados: "10", neto: "1000" } })).toEqual(["un periodo válido"]);
    expect(faltaCalculo({ nomina: "n", desde: "2027-01-01", hasta: "2027-01-15", archivo, totales: { empleados: "10", neto: "1000" } })).toEqual([]);
    expect(rutaCalculo("emp", "Cálculo 1a quincena.pdf", "abc" as ReturnType<typeof crypto.randomUUID>)).toBe("emp/calculos/abc-Calculo_1a_quincena.pdf");
  });
});

const ruta = (path: string, url: string, el: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={path} element={el} />
      </Routes>
    </MemoryRouter>,
  );

describe("acciones de SISLA", () => {
  it("«Presentada ante el IMSS» pide el acuse antes de confirmar", () => {
    // La baja pendiente de pago, ya con el pago confirmado por el cliente.
    const s = (estado.datos as ReturnType<typeof datosEjemplo>).solicitudes.find((x) => x.estado === "pendiente_pago")!;
    s.pago_confirmado_at = "2026-12-10T00:00:00Z";
    ruta("/solicitudes/:id", `/solicitudes/${s.id}`, <DetalleSolicitud />);
    fireEvent.click(screen.getByRole("button", { name: ACCION_ETIQUETA.presentar_imss }));
    expect(screen.getByLabelText("Acuse del IMSS")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeDisabled();
  });

  it("aprobaciones y calendario: SISLA ve «Subir Cálculo» y «Agregar Periodo»", () => {
    const a = ruta("/aprobaciones", "/aprobaciones", <Aprobaciones />);
    fireEvent.click(screen.getByRole("button", { name: /Subir Cálculo/ }));
    expect(screen.getByRole("dialog", { name: "Subir Cálculo" })).toBeInTheDocument();
    a.unmount();
    ruta("/calendario", "/calendario", <Calendario />);
    expect(screen.getByRole("button", { name: /Agregar Periodo/ })).toBeInTheDocument();
  });
});
