import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ session: null, loading: false, user: null, signOut: vi.fn() }) }));
vi.mock("@/hooks/useDatos", async () => {
  const { datosDemo } = await vi.importActual<typeof import("@/hooks/useDatos")>("@/hooks/useDatos");
  return { useDatos: () => datosDemo("e0000000-0000-4000-8000-000000000001") };
});
vi.mock("@/hooks/usePermisos", () => ({
  usePermisos: () => ({ perfil: null, global: false, sisla: false, socio: false, opera: false, solicita: true, aprueba: false, asignadas: new Set() }),
}));

import Login from "@/pages/Login";
import Calculadora, { LEYENDA_CALCULADORA } from "@/pages/Calculadora";
import Solicitudes from "@/pages/Solicitudes";

describe("pantallas", () => {
  it("login: sólo correo y contraseña; el botón de Microsoft no se muestra", () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText(/correo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/contraseña/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Microsoft/ })).toBeNull();
    expect(screen.queryByText(/Microsoft/)).toBeNull();
  });

  it("calculadora (apagada en el menú, el código se conserva): leyenda de estimado", () => {
    render(<Calculadora />);
    expect(screen.getAllByText(new RegExp(LEYENDA_CALCULADORA)).length).toBeGreaterThan(0);
    expect(LEYENDA_CALCULADORA).toBe("Estimado, sujeto a revisión de SISLA");
  });

  it("solicitudes: pestañas y la de Incidencias deshabilitada («Próximamente»)", () => {
    render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );
    for (const t of ["Altas", "Bajas y Finiquitos", "Cambios de Salario", "Otras"]) expect(screen.getByRole("tab", { name: new RegExp(t) })).toBeEnabled();
    expect(screen.getByRole("tab", { name: /Incidencias/ })).toBeDisabled();
    expect(screen.getByText("Próximamente")).toBeInTheDocument();
  });
});
