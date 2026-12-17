import type { ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  ArrowLeftRight,
  Building2,
  Calculator,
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
import { TemaToggle } from "@/components/TemaToggle";
import { SelectorRolDemo } from "@/components/SelectorRolDemo";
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
  { to: "/calculadora", etiqueta: "Calculadora", icono: Calculator },
];

const SISLA: Opcion[] = [{ to: "/bandeja", etiqueta: "Bandeja", icono: Inbox }];

const CONFIGURACION: Opcion[] = [
  { to: "/empresa", etiqueta: "Empresa", icono: Building2 },
  { to: "/configuracion/parametros", etiqueta: "Parámetros", icono: SlidersHorizontal },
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

function Opciones({ opciones }: { opciones: Opcion[] }) {
  const { pathname } = useLocation();
  return (
    <SidebarMenu>
      {opciones.map(({ to, etiqueta, icono: Icono }) => (
        <SidebarMenuItem key={to}>
          <SidebarMenuButton asChild isActive={to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`)}>
            <NavLink to={to} end={to === "/"}>
              <Icono />
              <span>{etiqueta}</span>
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
            <Grupo titulo="Configuración" opciones={CONFIGURACION}>
              <Opciones opciones={CONFIGURACION} />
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
            {puedeCambiarEmpresa(empresas.length) && (
              <Button asChild variant="outline" size="sm">
                <Link to="/empresas">
                  <ArrowLeftRight className="mr-1.5 h-4 w-4" />
                  Cambiar Empresa
                </Link>
              </Button>
            )}
            <TemaToggle />
          </div>
        </header>
        <div className="min-w-0 flex-1 space-y-6 p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
