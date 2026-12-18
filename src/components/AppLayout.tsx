import type { ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  ArrowLeftRight,
  Building2,
  Calculator,
  ClipboardCheck,
  UserCog,
  CalendarDays,
  CheckSquare,
  FileText,
  Home,
  Inbox,
  LogOut,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePerfil } from "@/hooks/usePerfil";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CircleUser, KeyRound } from "lucide-react";
import { TemaToggle } from "@/components/TemaToggle";
import { SelectorRolDemo } from "@/components/SelectorRolDemo";
import { Campana } from "@/components/Campana";
import { useCambiosPendientes } from "@/hooks/useConfig";
import { CALCULADORA_ACTIVA } from "@/lib/flags";
import { puedeCambiarEmpresa, inicialesEmpresa } from "@/lib/empresas";
import { ROL_ETIQUETA, esSisla } from "@/lib/nomina";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

interface Opcion {
  to: string;
  etiqueta: string;
  icono: LucideIcon;
}

const GENERAL: Opcion[] = [{ to: "/", etiqueta: "Inicio", icono: Home }];

const NOMINA: Opcion[] = [
  { to: "/padron", etiqueta: "Empresa y Empleados", icono: Users },
  { to: "/solicitudes", etiqueta: "Solicitudes", icono: FileText },
  { to: "/aprobaciones", etiqueta: "Aprobaciones", icono: CheckSquare },
  { to: "/calendario", etiqueta: "Calendario", icono: CalendarDays },
  // Apagada (src/lib/flags.ts): no aparece en el menú ni tiene ruta.
  ...(CALCULADORA_ACTIVA ? [{ to: "/calculadora", etiqueta: "Calculadora", icono: Calculator }] : []),
];

const SISLA: Opcion[] = [{ to: "/bandeja", etiqueta: "Bandeja", icono: Inbox }];

const CONFIGURACION: Opcion[] = [
  { to: "/empresa", etiqueta: "Empresa", icono: Building2 },
  { to: "/configuracion/parametros", etiqueta: "Parámetros", icono: SlidersHorizontal },
];

/** Sólo socio y admin. */
const CONFIGURACION_GLOBAL: Opcion[] = [
  { to: "/configuracion/cambios", etiqueta: "Cambios por Aprobar", icono: ClipboardCheck },
  { to: "/configuracion/usuarios", etiqueta: "Usuarios", icono: UserCog },
];

/** Grupo del menú con título; se marca activo cuando la ruta está dentro de alguna de sus opciones. */
function Grupo({ titulo, opciones, children }: { titulo?: string; opciones: Opcion[]; children: ReactNode }) {
  const { pathname } = useLocation();
  const activo = opciones.some((o) => o.to !== "/" && (pathname === o.to || pathname.startsWith(`${o.to}/`)));
  return (
    <SidebarGroup role="group" aria-label={titulo ?? "General"} data-activo={activo || undefined}>
      {titulo && <SidebarGroupLabel className={cn(activo && "font-semibold text-sidebar-foreground")}>{titulo}</SidebarGroupLabel>}
      <SidebarGroupContent>{children}</SidebarGroupContent>
    </SidebarGroup>
  );
}

function Opciones({ opciones, cuentas }: { opciones: Opcion[]; cuentas?: Record<string, number> }) {
  const { pathname } = useLocation();
  return (
    <SidebarMenu>
      {opciones.map(({ to, etiqueta, icono: Icono }) => (
        <SidebarMenuItem key={to}>
          <SidebarMenuButton asChild isActive={to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`)}>
            <NavLink to={to} end={to === "/"}>
              <Icono />
              <span>{etiqueta}</span>
              {!!cuentas?.[to] && (
                <span className="ml-auto rounded-full bg-status-warning px-1.5 text-xs font-semibold text-status-warning-foreground" aria-label={`${cuentas[to]} pendientes`}>
                  {cuentas[to]}
                </span>
              )}
            </NavLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

export function AppLayout() {
  const { signOut } = useAuth();
  const { data: perfil } = usePerfil();
  const { empresa, empresas } = useEmpresa();
  const sisla = esSisla(perfil);
  const configura = !!perfil?.activo && (perfil.rol === "socio" || perfil.rol === "admin");
  const configuracion = configura ? [...CONFIGURACION, ...CONFIGURACION_GLOBAL] : CONFIGURACION;
  const { data: pendientes = [] } = useCambiosPendientes(null, configura);
  const cuentas = configura ? { "/configuracion/cambios": pendientes.length } : undefined;

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="px-4 py-4">
          <span className="text-base font-semibold text-sidebar-foreground">SISLA Nómina</span>
        </SidebarHeader>
        <SidebarContent>
          <Grupo opciones={GENERAL}>
            <Opciones opciones={GENERAL} />
          </Grupo>
          <Grupo titulo="Nómina" opciones={NOMINA}>
            <Opciones opciones={NOMINA} />
          </Grupo>
          {sisla && (
            <Grupo titulo="SISLA" opciones={SISLA}>
              <Opciones opciones={SISLA} />
            </Grupo>
          )}
          {sisla && (
            <Grupo titulo="Configuración" opciones={configuracion}>
              <Opciones opciones={configuracion} cuentas={cuentas} />
            </Grupo>
          )}
        </SidebarContent>
        <SidebarFooter>
          {perfil && (
            <div className="px-2 text-xs text-sidebar-foreground/80">
              <div className="truncate font-medium text-sidebar-foreground">{perfil.nombre}</div>
              <div>{ROL_ETIQUETA[perfil.rol]}</div>
            </div>
          )}
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={signOut}>
                <LogOut />
                <span>Cerrar Sesión</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      {/* min-w-0: el contenido nunca empuja la página más allá de la ventana. */}
      <SidebarInset className="min-w-0">
        <header className="flex min-h-14 flex-wrap items-center gap-3 border-b bg-card px-4 py-2" aria-label="Empresa actual">
          <SidebarTrigger className="md:hidden" />
          {empresa ? (
            <div className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-header text-xs font-semibold text-header-foreground">
                {inicialesEmpresa(empresa.nombre_corto)}
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{empresa.nombre_corto}</div>
                <div className="font-mono text-xs text-muted-foreground">{empresa.rfc}</div>
              </div>
            </div>
          ) : (
            <span className="text-sm font-semibold">SISLA Nómina</span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <SelectorRolDemo />
            {/* Avisos internos: sólo personal de SISLA, nunca clientes. */}
            {sisla && <Campana />}
            {puedeCambiarEmpresa(empresas.length) && (
              <Button asChild variant="outline" size="sm">
                <Link to="/empresas">
                  <ArrowLeftRight className="mr-1.5 h-4 w-4" />
                  Cambiar Empresa
                </Link>
              </Button>
            )}
            <TemaToggle />
            {/* Menú del usuario: Mi Cuenta y Cerrar Sesión. */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" aria-label="Menú del usuario">
                  <CircleUser className="h-5 w-5" />
                  <span className="ml-1.5 hidden max-w-40 truncate sm:inline">{perfil?.nombre.split(" ")[0] ?? "Mi Cuenta"}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {perfil && (
                  <DropdownMenuLabel className="font-normal">
                    <div className="truncate text-sm font-medium">{perfil.nombre}</div>
                    <div className="truncate text-xs text-muted-foreground">{perfil.correo}</div>
                  </DropdownMenuLabel>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/mi-cuenta">
                    <KeyRound className="mr-2 h-4 w-4" />
                    Mi Cuenta
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void signOut()}>
                  <LogOut className="mr-2 h-4 w-4" />
                  Cerrar Sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <div className="min-w-0 flex-1 space-y-6 p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
