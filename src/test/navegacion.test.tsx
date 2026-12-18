// Humo: cada pantalla se dibuja con los datos de ejemplo sin romperse.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { EMPRESAS_EJEMPLO, PARAMETROS_EJEMPLO, datosEjemplo } from "@/lib/ejemplo";
import { datosDemo } from "@/hooks/useDatos";

const EMPRESA = EMPRESAS_EJEMPLO[0];
const permisos = { perfil: { user_id: "u", nombre: "Socio Ficticio", correo: "s@x.mx", rol: "socio", activo: true }, global: true, sisla: true, socio: true, configura: true, opera: true, solicita: true, aprueba: true, asignadas: new Set<string>() };

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ session: null, loading: false, user: null, signOut: vi.fn() }) }));
vi.mock("@/hooks/usePermisos", () => ({ usePermisos: () => permisos }));
vi.mock("@/hooks/useEmpresa", () => ({ useEmpresa: () => ({ empresa: EMPRESA, empresas: EMPRESAS_EJEMPLO, cargando: false, error: false, elegir: vi.fn(), olvidar: vi.fn() }) }));
vi.mock("@/hooks/useDatos", async (orig) => ({
  ...(await orig<typeof import("@/hooks/useDatos")>()),
  // Las pantallas con los datos ficticios del modo demostración (sin base).
  useDatos: () => datosDemo(EMPRESA.id),
  useBandeja: () => ({ data: EMPRESAS_EJEMPLO.flatMap((e) => datosEjemplo(e.id).solicitudes), isLoading: false }),
  useRecargar: () => async () => {},
  useParametros: () => ({ data: { parametros: PARAMETROS_EJEMPLO, inhabiles: [] }, isLoading: false }),
  useInhabiles: () => new Set<string>(),
}));
vi.mock("@/lib/accesos", () => ({ registrarAcceso: vi.fn() }));
vi.mock("@/hooks/useConfig", async (orig) => {
  const o = await orig<typeof import("@/hooks/useConfig")>();
  const mut = () => ({ mutate: vi.fn(), isPending: false });
  return {
    ...o,
    useConfigEmpresa: (id: string) => ({ data: o.configDemo(id), isLoading: false }),
    useCambiosPendientes: () => ({ data: [], isLoading: false }),
    useGuardarEmpresa: mut,
    useSubirDocumento: mut,
    useGuardarAviso: mut,
    useAgregarParametro: mut,
    useDiaInhabil: mut,
  };
});

import Inicio from "@/pages/Inicio";
import Bandeja from "@/pages/Bandeja";
import Padron from "@/pages/Padron";
import NuevaSolicitud from "@/pages/NuevaSolicitud";
import DetalleSolicitud from "@/pages/DetalleSolicitud";
import Aprobaciones from "@/pages/Aprobaciones";
import AprobacionDetalle from "@/pages/AprobacionDetalle";
import Calendario from "@/pages/Calendario";
import EmpresaConfig from "@/pages/empresa/EmpresaConfig";
import Parametros from "@/pages/Parametros";

const ruta = (path: string, url: string, el: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={path} element={el} />
      </Routes>
    </MemoryRouter>,
  );

const datos = datosEjemplo(EMPRESA.id);

describe("pantallas con datos de ejemplo", () => {
  it("inicio, bandeja, calendario, aprobaciones, empresa y parámetros", () => {
    for (const [p, el, titulo] of [
      ["/", <Inicio />, /Hola/],
      ["/bandeja", <Bandeja />, "Bandeja"],
      ["/calendario", <Calendario />, "Calendario"],
      ["/aprobaciones", <Aprobaciones />, "Aprobaciones"],
      ["/empresa", <EmpresaConfig />, "Empresa"],
      ["/configuracion/parametros", <Parametros />, "Parámetros"],
    ] as const) {
      const { unmount } = ruta(p, p, el);
      expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeInTheDocument();
      unmount();
    }
  });

  it("padrón: bloque de empresa plegado arriba y pestañas Activos / Histórico", () => {
    ruta("/padron", "/padron", <Padron />);
    expect(screen.getByRole("button", { name: "Datos de la Empresa" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("tab", { name: /Activos/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Histórico/ })).toBeInTheDocument();
    expect(screen.queryByText(/CIEC:/)).not.toBeInTheDocument();
  });

  it("alta: «Enviar a SISLA» deshabilitado hasta completar y lo que falta se marca en el campo", () => {
    ruta("/solicitudes/nueva/:tipo", "/solicitudes/nueva/alta", <NuevaSolicitud />);
    expect(screen.getByRole("button", { name: /Enviar a SISLA/ })).toBeDisabled();
    expect(screen.getByRole("radiogroup", { name: "Sale a comer" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ver Qué Falta/ }));
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(3);
  });

  it("preaviso de baja: sólo quién y su último día", () => {
    const e = datos.empleados.find((x) => x.estatus === "activo")!;
    ruta("/solicitudes/nueva/:tipo", `/solicitudes/nueva/baja?preaviso=1&empleado=${e.id}`, <NuevaSolicitud />);
    expect(screen.getByRole("heading", { level: 1, name: "Avisar Baja" })).toBeInTheDocument();
    expect(screen.queryByText("3. Motivo")).not.toBeInTheDocument();
  });

  it("baja completa: motivo con ayuda ⓘ", () => {
    ruta("/solicitudes/nueva/:tipo", "/solicitudes/nueva/baja", <NuevaSolicitud />);
    expect(screen.getByRole("button", { name: "Ayuda: Motivos de baja" })).toBeInTheDocument();
  });

  it("detalle de cada solicitud y del cálculo por aprobar", () => {
    for (const s of datos.solicitudes) {
      const { unmount } = ruta("/solicitudes/:id", `/solicitudes/${s.id}`, <DetalleSolicitud />);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(String(s.folio));
      unmount();
    }
    const c = datos.calculos.find((x) => x.estado === "pendiente_aprobacion")!;
    ruta("/aprobaciones/:id", `/aprobaciones/${c.id}`, <AprobacionDetalle />);
    expect(screen.getByRole("button", { name: /Aprobar/ })).toBeInTheDocument();
  });
});
