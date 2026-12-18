// Mi Cuenta: cambio de contraseña con sesión y cambio obligatorio tras una contraseña temporal.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  sesion: { user: { id: "u1", email: "persona@example.invalid", user_metadata: {} as Record<string, unknown> } },
}));
// Fuera del modo demostración (el .env.local de desarrollo puede tenerlo encendido).
vi.mock("@/lib/demo", () => ({ MODO_DEMO: false, rolDemo: () => "socio", cambiarRolDemo: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: auth.signInWithPassword, updateUser: auth.updateUser } },
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ session: auth.sesion, user: auth.sesion.user, loading: false, recuperando: false, signOut: vi.fn() }),
}));
vi.mock("@/hooks/usePerfil", () => ({
  usePerfil: () => ({ data: { user_id: "u1", nombre: "Persona Ficticia", correo: "persona@example.invalid", rol: "cliente", activo: true }, isLoading: false, isError: false }),
}));

import { cambiarContrasena, debeCambiarContrasena, validarCambio } from "@/lib/cuenta";
import { RutaProtegida } from "@/components/RutaProtegida";
import MiCuenta from "@/pages/MiCuenta";

beforeEach(() => {
  auth.signInWithPassword.mockReset();
  auth.updateUser.mockReset();
  auth.sesion.user.user_metadata = {};
});

describe("validación del cambio de contraseña", () => {
  it("pide la actual, mínimo 8 caracteres, distinta de la actual y confirmación igual", () => {
    expect(validarCambio({ actual: "", nueva: "abcdefgh", confirmacion: "abcdefgh" })).toMatch(/actual/);
    expect(validarCambio({ actual: "vieja123", nueva: "corta", confirmacion: "corta" })).toMatch(/8 caracteres/);
    expect(validarCambio({ actual: "vieja1234", nueva: "vieja1234", confirmacion: "vieja1234" })).toMatch(/distinta/);
    expect(validarCambio({ actual: "vieja123", nueva: "nueva1234", confirmacion: "nueva12345" })).toMatch(/no coincide/);
    expect(validarCambio({ actual: "vieja123", nueva: "nueva1234", confirmacion: "nueva1234" })).toBeNull();
  });

  it("sólo la marca explícita obliga a cambiarla", () => {
    expect(debeCambiarContrasena({ user_metadata: { debe_cambiar_contrasena: true } })).toBe(true);
    expect(debeCambiarContrasena({ user_metadata: { debe_cambiar_contrasena: false } })).toBe(false);
    expect(debeCambiarContrasena({ user_metadata: {} })).toBe(false);
    expect(debeCambiarContrasena(null)).toBe(false);
  });
});

describe("cambiar la contraseña", () => {
  it("si la actual no es correcta, no cambia nada", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    expect(await cambiarContrasena("persona@example.invalid", "mala", "nueva1234")).toBe("La contraseña actual no es correcta.");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("con la actual correcta, fija la nueva y quita la marca de contraseña temporal", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    auth.updateUser.mockResolvedValue({ error: null });
    expect(await cambiarContrasena("persona@example.invalid", "vieja123", "nueva1234")).toBeNull();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "persona@example.invalid", password: "vieja123" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "nueva1234", data: { debe_cambiar_contrasena: false } });
  });
});

const conRuta = () =>
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route element={<RutaProtegida />}>
          <Route path="/" element={<p>Portal</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe("pantallas", () => {
  it("con contraseña temporal pide cambiarla antes de dejar usar el portal", () => {
    auth.sesion.user.user_metadata = { debe_cambiar_contrasena: true };
    conRuta();
    expect(screen.getByText("Cambia tu Contraseña")).toBeInTheDocument();
    expect(screen.getByLabelText("Contraseña Actual")).toBeInTheDocument();
    expect(screen.queryByText("Portal")).not.toBeInTheDocument();
  });

  it("sin la marca entra directo al portal", () => {
    conRuta();
    expect(screen.getByText("Portal")).toBeInTheDocument();
  });

  it("Mi Cuenta: datos de la cuenta y los tres campos de contraseña", () => {
    render(
      <MemoryRouter>
        <MiCuenta />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Mi Cuenta" })).toBeInTheDocument();
    expect(screen.getByText("persona@example.invalid")).toBeInTheDocument();
    for (const l of ["Contraseña Actual", "Nueva Contraseña", "Confirma la Nueva Contraseña"]) expect(screen.getByLabelText(l)).toHaveAttribute("type", "password");
  });
});
