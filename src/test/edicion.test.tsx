// Edición y ajustes: reglas puras, Edge Function gestionar-usuario y pantallas.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { camposCambiados, camposPropuestos, destinoCambio, indicePendientes, rutaDocumento, vacio, type CambioPropuesto } from "@/lib/edicion";
import { contrasenaTemporal, duracionBloqueo, validarPeticion } from "../../supabase/functions/_shared/usuarios";
import { permisos } from "@/lib/permisos";
import { CALCULADORA_ACTIVA, LOGIN_MICROSOFT } from "@/lib/flags";

const estado = vi.hoisted(() => ({
  rol: "socio" as "socio" | "admin" | "nominista" | "cliente",
  cambios: [] as unknown[],
  resolver: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ session: null, loading: false, user: { id: "yo" }, signOut: vi.fn() }) }));
vi.mock("@/hooks/usePerfil", () => ({
  usePerfil: () => ({ data: { user_id: "yo", nombre: "Persona Ficticia", correo: "p@example.invalid", rol: estado.rol, activo: true } }),
  useAsignaciones: () => ({ data: [] }),
}));
vi.mock("@/hooks/useEmpresa", async () => {
  const { EMPRESAS_EJEMPLO } = await import("@/lib/ejemplo");
  return { useEmpresa: () => ({ empresa: EMPRESAS_EJEMPLO[0], empresas: EMPRESAS_EJEMPLO, cargando: false, error: false, elegir: vi.fn(), olvidar: vi.fn() }) };
});
vi.mock("@/hooks/usePermisos", async () => {
  const { permisos: p } = await import("@/lib/permisos");
  const { EMPRESAS_EJEMPLO } = await import("@/lib/ejemplo");
  return {
    usePermisos: () =>
      p(
        { user_id: "yo", nombre: "Persona Ficticia", correo: "p@example.invalid", rol: estado.rol, activo: true },
        estado.rol === "nominista" ? [{ empresa_id: EMPRESAS_EJEMPLO[0].id, user_id: "yo", puede_solicitar: false, puede_aprobar: false, activo: true }] : [],
        EMPRESAS_EJEMPLO[0].id,
      ),
  };
});
vi.mock("@/hooks/useConfig", async (orig) => {
  const o = await orig<typeof import("@/hooks/useConfig")>();
  const mut = () => ({ mutate: vi.fn(), isPending: false });
  return {
    ...o,
    useConfigEmpresa: (id: string) => ({ data: o.configDemo(id), isLoading: false }),
    useCambiosPendientes: () => ({ data: estado.cambios, isLoading: false }),
    useResolverCambio: () => ({ mutate: estado.resolver, isPending: false }),
    useNotificaciones: () => ({ data: [] }),
    useMarcarLeidas: mut,
    useGuardarEmpresa: mut,
    useSubirDocumento: mut,
    useGuardarAviso: mut,
  };
});

import { AppLayout } from "@/components/AppLayout";
import EmpresaConfig from "@/pages/empresa/EmpresaConfig";
import CambiosPorAprobar from "@/pages/CambiosPorAprobar";
import { EMPRESAS_EJEMPLO, datosEjemplo } from "@/lib/ejemplo";

const EMPRESA = EMPRESAS_EJEMPLO[0];
const registroDemo = datosEjemplo(EMPRESA.id).registros[0];

describe("reglas de edición (espejo de la base)", () => {
  it("socio/admin aplican; nominista aplica sólo si el campo está vacío", () => {
    expect(destinoCambio(true, "Nuevo León")).toBe("aplica");
    expect(destinoCambio(false, null)).toBe("aplica");
    expect(destinoCambio(false, "   ")).toBe("aplica");
    expect(destinoCambio(false, "Nuevo León")).toBe("propone");
    expect(destinoCambio(false, 0)).toBe("propone");
    expect(vacio("")).toBe(true);
    expect(vacio(false)).toBe(false);
  });

  it("sólo se mandan los campos que cambiaron", () => {
    const original = { id: "x", estado: "Nuevo León", prima_riesgo: 0.54355, domicilio: null };
    expect(camposCambiados(original, { estado: "Nuevo León ", prima_riesgo: "0.54355", domicilio: "" })).toEqual({});
    expect(camposCambiados(original, { estado: "Coahuila", prima_riesgo: "1.2", domicilio: "Calle 1" })).toEqual({ estado: "Coahuila", prima_riesgo: 1.2, domicilio: "Calle 1" });
  });

  it("tras guardar, los campos que no quedaron como se pidió son los propuestos", () => {
    expect(camposPropuestos({ estado: "Coahuila", prima_riesgo: "0.5" }, { estado: "Nuevo León", prima_riesgo: 0.5 })).toEqual(["estado"]);
  });

  it("índice de pendientes por tabla, registro y campo", () => {
    const c = { id: "c", tabla: "nom_nominas", registro_id: "r", campo: "nombre", estado: "pendiente" } as CambioPropuesto;
    expect(indicePendientes([c, { ...c, id: "d", campo: "tipo", estado: "aprobado" }]).size).toBe(1);
  });

  it("ruta de documento dentro de la carpeta de la empresa y sin caracteres raros", () => {
    expect(rutaDocumento("emp", "Constancia Situación (2026).pdf", "abc" as ReturnType<typeof crypto.randomUUID>)).toBe("emp/documentos/abc-Constancia_Situacion_2026_.pdf");
  });

  it("admin configura igual que el socio; el nominista no", () => {
    const perfil = (rol: "socio" | "admin" | "nominista") => ({ user_id: "u", nombre: "X", correo: "x@example.invalid", rol, activo: true });
    expect(permisos(perfil("admin"), [], "e").configura).toBe(true);
    expect(permisos(perfil("socio"), [], "e").configura).toBe(true);
    expect(permisos(perfil("nominista"), [], "e").configura).toBe(false);
  });

  it("banderas: calculadora y login con Microsoft apagados", () => {
    expect(CALCULADORA_ACTIVA).toBe(false);
    expect(LOGIN_MICROSOFT).toBe(false);
  });
});

describe("gestionar-usuario (reglas de la Edge Function)", () => {
  it("valida y normaliza el alta; nunca acepta un UUID capturado para crear", () => {
    expect(validarPeticion({ accion: "crear", correo: " Ana@Example.Invalid ", nombre: " Ana  Pérez ", rol: "cliente", modo: "invitacion", user_id: "x" })).toEqual({
      accion: "crear",
      correo: "ana@example.invalid",
      nombre: "Ana Pérez",
      rol: "cliente",
      modo: "invitacion",
    });
    expect(validarPeticion({ accion: "crear", correo: "no-es-correo", nombre: "A", rol: "cliente", modo: "invitacion" })).toMatch(/correo/);
    expect(validarPeticion({ accion: "crear", correo: "a@b.mx", nombre: "A", rol: "dios", modo: "invitacion" })).toMatch(/rol/);
    expect(validarPeticion({ accion: "borrar", user_id: "x" })).toMatch(/no válida/);
  });

  it("desactivar bloquea en Auth; reactivar lo revierte; nunca borra", () => {
    expect(duracionBloqueo("desactivar")).toBe("876000h");
    expect(duracionBloqueo("reactivar")).toBe("none");
    expect(validarPeticion({ accion: "desactivar", user_id: "00000000-0000-4000-8000-000000000001" })).toEqual({ accion: "desactivar", user_id: "00000000-0000-4000-8000-000000000001" });
    expect(validarPeticion({ accion: "desactivar", user_id: "abc" })).toMatch(/persona/);
  });

  it("contraseña temporal de 16 caracteres sin ambiguos", () => {
    const c = contrasenaTemporal();
    expect(c).toHaveLength(16);
    expect(c).not.toMatch(/[0O1lI]/);
  });
});

const conRouter = (el: React.ReactNode) => render(<MemoryRouter>{el}</MemoryRouter>);

describe("pantallas de edición", () => {
  it("menú: sin Calculadora; socio ve Cambios por Aprobar, Usuarios y la campana", () => {
    estado.rol = "socio";
    estado.cambios = [];
    conRouter(<AppLayout />);
    expect(screen.queryByRole("link", { name: /Calculadora/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Cambios por Aprobar/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Usuarios/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Avisos/ })).toBeInTheDocument();
  });

  it("menú: el nominista edita Empresa pero no ve Usuarios ni Cambios por Aprobar", () => {
    estado.rol = "nominista";
    conRouter(<AppLayout />);
    expect(screen.getByRole("link", { name: /^Empresa$/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Usuarios/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Cambios por Aprobar/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Avisos/ })).toBeInTheDocument();
  });

  it("menú: el cliente no ve configuración ni la campana", () => {
    estado.rol = "cliente";
    conRouter(<AppLayout />);
    expect(screen.queryByRole("link", { name: /^Empresa$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Avisos/ })).toBeNull();
  });

  it("empresa: un campo con cambio pendiente lo dice y no se puede volver a cambiar", () => {
    estado.rol = "nominista";
    estado.cambios = [
      { id: "c1", empresa_id: EMPRESA.id, tabla: "nom_empresas", registro_id: EMPRESA.id, campo: "domicilio_imss", valor_anterior: EMPRESA.domicilio_imss, valor_propuesto: "Calle Nueva 1", estado: "pendiente" },
      { id: "c2", empresa_id: EMPRESA.id, tabla: "nom_registros_patronales", registro_id: registroDemo.id, campo: "estado", valor_anterior: "Nuevo León", valor_propuesto: "Coahuila", estado: "pendiente" },
    ];
    conRouter(<EmpresaConfig />);
    expect(screen.getByText("Cambio pendiente de aprobación")).toBeInTheDocument();
    expect(screen.getByLabelText("Domicilio ante el IMSS")).toBeDisabled();
    expect(screen.getByText(/tu cambio queda pendiente/)).toBeInTheDocument();
    // Cambiar un campo con valor avisa que quedará propuesto.
    fireEvent.change(screen.getByLabelText(/Nombre Corto/), { target: { value: "Otro Nombre" } });
    expect(screen.getByText(/quedará pendiente de aprobación/)).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Avisos" })).toBeNull();
  });

  it("empresa: socio ve la pestaña Avisos y edita sin aviso de propuesta", () => {
    estado.rol = "admin";
    estado.cambios = [];
    conRouter(<EmpresaConfig />);
    expect(screen.getByRole("tab", { name: "Avisos" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Nombre Corto/), { target: { value: "Otro Nombre" } });
    expect(screen.queryByText(/quedará pendiente de aprobación/)).toBeNull();
    expect(screen.getByRole("button", { name: "Guardar Cambios" })).toBeEnabled();
  });

  it("cambios por aprobar: aprobar directo; rechazar exige motivo", () => {
    estado.rol = "admin";
    estado.cambios = [
      { id: "c1", empresa_id: EMPRESA.id, empresa: EMPRESA.nombre_corto, tabla: "nom_registros_patronales", registro_id: "r", campo: "estado", valor_anterior: "Nuevo León", valor_propuesto: "Coahuila", estado: "pendiente", proponente: "Nominista Ficticio", propuesto_at: "2026-12-18T16:00:00Z" },
    ];
    conRouter(<CambiosPorAprobar />);
    expect(screen.getByText("Coahuila")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Aprobar/ }));
    expect(estado.resolver).toHaveBeenCalledWith({ id: "c1", aprobar: true });
    fireEvent.click(screen.getAllByRole("button", { name: /Rechazar/ })[0]);
    const confirmar = screen.getAllByRole("button", { name: "Rechazar" }).at(-1)!;
    expect(confirmar).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Motivo del Rechazo/), { target: { value: "El IMSS no lo ha confirmado" } });
    expect(confirmar).toBeEnabled();
  });
});
