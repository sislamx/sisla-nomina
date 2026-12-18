import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AvisoRecarga } from "@/components/AvisoRecarga";
import { AuthProvider } from "@/hooks/useAuth";
import { ConEmpresas } from "@/hooks/useEmpresa";
import { RutaProtegida } from "@/components/RutaProtegida";
import { RutaEmpresa } from "@/components/RutaEmpresa";
import { RutaSisla } from "@/components/RutaSisla";
import { AppLayout } from "@/components/AppLayout";
import Login from "@/pages/Login";
import Restablecer from "@/pages/Restablecer";
import Empresas from "@/pages/Empresas";
import Inicio from "@/pages/Inicio";
import Bandeja from "@/pages/Bandeja";
import Padron from "@/pages/Padron";
import Solicitudes from "@/pages/Solicitudes";
import NuevaSolicitud from "@/pages/NuevaSolicitud";
import DetalleSolicitud from "@/pages/DetalleSolicitud";
import Aprobaciones from "@/pages/Aprobaciones";
import AprobacionDetalle from "@/pages/AprobacionDetalle";
import Calendario from "@/pages/Calendario";
import Calculadora from "@/pages/Calculadora";
import EmpresaConfig from "@/pages/empresa/EmpresaConfig";
import Parametros from "@/pages/Parametros";
import Usuarios from "@/pages/Usuarios";
import CambiosPorAprobar from "@/pages/CambiosPorAprobar";
import MiCuenta from "@/pages/MiCuenta";
import { RutaConfig } from "@/components/RutaConfig";
import { CALCULADORA_ACTIVA } from "@/lib/flags";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <AvisoRecarga />
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/restablecer" element={<Restablecer />} />
              <Route element={<RutaProtegida />}>
                <Route element={<ConEmpresas />}>
                  {/* Pantalla de entrada: elegir la empresa (a pantalla completa). */}
                  <Route path="/empresas" element={<Empresas />} />
                  <Route element={<RutaEmpresa />}>
                    <Route element={<AppLayout />}>
                      <Route path="/" element={<Inicio />} />
                      <Route path="/padron" element={<Padron />} />
                      <Route path="/solicitudes" element={<Solicitudes />} />
                      <Route path="/solicitudes/nueva/:tipo" element={<NuevaSolicitud />} />
                      <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
                      <Route path="/aprobaciones" element={<Aprobaciones />} />
                      {/* Liga del correo «enviar-aprobacion»: la aprobación se hace aquí, con sesión. */}
                      <Route path="/aprobaciones/:id" element={<AprobacionDetalle />} />
                      <Route path="/calendario" element={<Calendario />} />
                      <Route path="/mi-cuenta" element={<MiCuenta />} />
                      {CALCULADORA_ACTIVA && <Route path="/calculadora" element={<Calculadora />} />}
                      <Route element={<RutaSisla />}>
                        <Route path="/bandeja" element={<Bandeja />} />
                        <Route path="/empresa" element={<EmpresaConfig />} />
                        <Route path="/configuracion/parametros" element={<Parametros />} />
                      </Route>
                      {/* Sólo socio y admin. */}
                      <Route element={<RutaConfig />}>
                        <Route path="/configuracion/usuarios" element={<Usuarios />} />
                        <Route path="/configuracion/cambios" element={<CambiosPorAprobar />} />
                      </Route>
                      {/* Nombre anterior de la pantalla del padrón. */}
                      <Route path="/plantilla" element={<Navigate to="/padron" replace />} />
                    </Route>
                  </Route>
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
