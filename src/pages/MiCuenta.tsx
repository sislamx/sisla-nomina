import { PageHeader } from "@/components/PageHeader";
import { CambiarContrasena } from "@/components/cuenta/CambiarContrasena";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { usePerfil } from "@/hooks/usePerfil";
import { ROL_ETIQUETA } from "@/lib/nomina";

/** Mi Cuenta (menú del usuario): datos de la cuenta y cambio de contraseña con la sesión iniciada. */
export default function MiCuenta() {
  const { user } = useAuth();
  const { data: perfil } = usePerfil();
  const correo = perfil?.correo ?? user?.email ?? "";
  return (
    <>
      <PageHeader titulo="Mi Cuenta" nivel={1} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos de la Cuenta</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Nombre</dt>
                <dd>{perfil?.nombre ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Correo</dt>
                <dd>{correo || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Rol</dt>
                <dd>{perfil ? ROL_ETIQUETA[perfil.rol] : "—"}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">El nombre, el correo y el rol los cambia un socio o un admin en Configuración › Usuarios.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cambiar Contraseña</CardTitle>
          </CardHeader>
          <CardContent>
            <CambiarContrasena correo={correo} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
