// Ajustes de Usuarios: editar nombre, contraseña temporal nueva, ventana de la contraseña y confirmar desactivar.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { validarPeticion } from "../../supabase/functions/_shared/usuarios";

const estado = vi.hoisted(() => ({
  rol: "socio" as "socio" | "admin",
  gestionar: vi.fn(),
  actualizar: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ session: null, loading: false, user: { id: "yo" }, signOut: vi.fn() }) }));
vi.mock("@/hooks/usePerfil", () => ({
  usePerfil: () => ({ data: { user_id: "yo", nombre: "Yo Mismo", correo: "yo@example.invalid", rol: estado.rol, activo: true } }),
}));
const PERSONAS = [
  { user_id: "yo", nombre: "Yo Mismo", correo: "yo@example.invalid", rol: "socio", activo: true },
  { user_id: "s2", nombre: "Otro Socio", correo: "s2@example.invalid", rol: "socio", activo: true },
  { user_id: "n1", nombre: "Nominista Ficticio", correo: "n1@example.invalid", rol: "nominista", activo: true },
];
vi.mock("@/hooks/useConfig", () => ({
  useUsuarios: () => ({ data: { perfiles: PERSONAS, asignaciones: [] }, isLoading: false }),
  useTodasEmpresas: () => ({ data: [] }),
  useControlCuentas: () => ({ data: [] }),
  useGestionarUsuario: () => ({ mutate: estado.gestionar, isPending: false }),
  useActualizarPerfil: () => ({ mutate: estado.actualizar, isPending: false }),
  useGuardarAsignacion: () => ({ mutate: vi.fn(), isPending: false }),
}));

import Usuarios from "@/pages/Usuarios";
import { ContrasenaTemporal } from "@/components/usuarios/ContrasenaTemporal";

const pantalla = () =>
  render(
    <MemoryRouter>
      <Usuarios />
    </MemoryRouter>,
  );
const fila = (nombre: string) => screen.getByText(nombre).closest("tr")!;

beforeEach(() => {
  estado.rol = "socio";
  estado.gestionar.mockReset();
  estado.actualizar.mockReset();
});

describe("Edge Function: contraseña temporal nueva", () => {
  it("acepta «temporal» sólo con el UUID de la persona", () => {
    expect(validarPeticion({ accion: "temporal", user_id: "00000000-0000-4000-8000-000000000001" })).toEqual({ accion: "temporal", user_id: "00000000-0000-4000-8000-000000000001" });
    expect(validarPeticion({ accion: "temporal" })).toBe("Falta la persona.");
  });
});

describe("pantalla Usuarios", () => {
  it("socio: corrige el nombre de otra persona y se guarda sin espacios de más", () => {
    pantalla();
    fireEvent.click(within(fila("Nominista Ficticio")).getByRole("button", { name: "Editar nombre de Nominista Ficticio" }));
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "  Nominista   Corregido " } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(estado.actualizar).toHaveBeenCalledWith({ user_id: "n1", valores: { nombre: "Nominista Corregido" } }, expect.anything());
  });

  it("admin: no edita nombre ni da contraseña a un socio; sí a un nominista", () => {
    estado.rol = "admin";
    pantalla();
    expect(within(fila("Otro Socio")).queryByRole("button", { name: /Editar nombre/ })).toBeNull();
    expect(within(fila("Otro Socio")).queryByRole("button", { name: /Nueva Contraseña Temporal/ })).toBeNull();
    expect(within(fila("Nominista Ficticio")).getByRole("button", { name: /Editar nombre/ })).toBeInTheDocument();
    expect(within(fila("Nominista Ficticio")).getByRole("button", { name: /Nueva Contraseña Temporal/ })).toBeInTheDocument();
  });

  it("la propia cuenta no tiene «Nueva Contraseña Temporal» (para eso está Mi Cuenta)", () => {
    pantalla();
    expect(within(fila("Yo Mismo")).queryByRole("button", { name: /Nueva Contraseña Temporal/ })).toBeNull();
  });

  it("«Desactivar» pide confirmación antes de ejecutarse", () => {
    pantalla();
    fireEvent.click(within(fila("Nominista Ficticio")).getByRole("button", { name: /Desactivar/ }));
    expect(estado.gestionar).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: "¿Desactivar a Nominista Ficticio?" })).toHaveTextContent("Ya no podrá entrar");
    fireEvent.click(screen.getByRole("button", { name: "Desactivar" }));
    expect(estado.gestionar).toHaveBeenCalledWith({ accion: "desactivar", user_id: "n1" }, expect.anything());
  });

  it("«Nueva Contraseña Temporal» confirma y llama a la Edge Function", () => {
    pantalla();
    fireEvent.click(within(fila("Nominista Ficticio")).getByRole("button", { name: /Nueva Contraseña Temporal/ }));
    expect(estado.gestionar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Generar Contraseña" }));
    expect(estado.gestionar).toHaveBeenCalledWith({ accion: "temporal", user_id: "n1" }, expect.anything());
  });
});

describe("ventana de la contraseña temporal", () => {
  it("copia y no se cierra hasta marcar «Ya la copié»", async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escribir }, configurable: true });
    const cerrar = vi.fn();
    render(<ContrasenaTemporal correo="n1@example.invalid" contrasena="AbcdEfgh2345Jkmn" onCerrar={cerrar} />);
    fireEvent.click(screen.getByRole("button", { name: /Copiar/ }));
    expect(escribir).toHaveBeenCalledWith("AbcdEfgh2345Jkmn");
    const boton = screen.getByRole("button", { name: "Cerrar" });
    expect(boton).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Ya la copié"));
    expect(boton).toBeEnabled();
    fireEvent.click(boton);
    expect(cerrar).toHaveBeenCalled();
  });
});
