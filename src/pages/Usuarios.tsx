import { useMemo, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, KeyRound, Pencil, Plus, Power, PowerOff } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ContrasenaTemporal } from "@/components/usuarios/ContrasenaTemporal";
import { useAuth } from "@/hooks/useAuth";
import { usePerfil } from "@/hooks/usePerfil";
import { puedeGestionar } from "@/lib/permisos";
import { useActualizarPerfil, useControlCuentas, useGestionarUsuario, useGuardarAsignacion, useTodasEmpresas, useUsuarios } from "@/hooks/useConfig";
import type { AsignacionUsuario, PerfilUsuario } from "@/lib/edicion";
import { ROL_ETIQUETA, type Rol } from "@/lib/nomina";

const ROLES: Rol[] = ["socio", "admin", "nominista", "cliente"];

/**
 * Usuarios (sólo socio y admin). Las personas se crean aquí y sólo aquí: la Edge Function gestionar-usuario crea la
 * cuenta en Auth y su perfil con el mismo UUID (invitación por correo de Supabase o contraseña temporal). Nunca se
 * borra a nadie: desactivar bloquea el acceso y conserva su historia.
 */
export default function Usuarios() {
  const { user } = useAuth();
  const { data: yo } = usePerfil();
  const { data, isLoading } = useUsuarios();
  const { data: empresas = [] } = useTodasEmpresas();
  const { data: control = [] } = useControlCuentas();
  const gestionar = useGestionarUsuario();
  const actualizar = useActualizarPerfil();
  const [alta, setAlta] = useState<{ nombre: string; correo: string; rol: Rol; modo: "invitacion" | "temporal" } | null>(null);
  const [temporal, setTemporal] = useState<{ correo: string; contrasena: string } | null>(null);
  const [asignar, setAsignar] = useState<PerfilUsuario | null>(null);
  const [editar, setEditar] = useState<{ perfil: PerfilUsuario; nombre: string } | null>(null);
  const [confirmar, setConfirmar] = useState<{ perfil: PerfilUsuario; accion: "desactivar" | "temporal" } | null>(null);

  const ejecutar = (perfil: PerfilUsuario, accion: "desactivar" | "reactivar" | "temporal") =>
    gestionar.mutate(
      { accion, user_id: perfil.user_id },
      {
        onSuccess: (r) => {
          if (!r) return;
          if (accion === "temporal" && r.contrasena_temporal) setTemporal({ correo: perfil.correo, contrasena: r.contrasena_temporal });
          else toast.success(accion === "desactivar" ? "Acceso bloqueado." : "Acceso reactivado.");
        },
      },
    );
  const perfiles = data?.perfiles ?? [];
  const asignaciones = data?.asignaciones ?? [];
  const nombreEmpresa = useMemo(() => new Map(empresas.map((e) => [e.id, e.nombre_corto])), [empresas]);
  // Sólo un socio maneja a socios y admins y asigna esos roles; el admin, sólo noministas y clientes.
  const rolesAlta = ROLES.filter((r) => puedeGestionar(yo?.rol, null, r));

  return (
    <>
      <PageHeader titulo="Usuarios" nivel={1} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">No hay registro público: cada persona se da de alta aquí. Nunca se borra una cuenta; se desactiva.</p>
        <Button size="sm" disabled={!rolesAlta.length} onClick={() => setAlta({ nombre: "", correo: "", rol: "cliente", modo: "invitacion" })}>
          <Plus className="mr-1.5 h-4 w-4" />
          Dar de Alta
        </Button>
      </div>

      <section aria-label="Control de cuentas" className={`rounded-lg border p-4 text-sm ${control.length ? "border-destructive" : ""}`}>
        {control.length ? (
          <>
            <p className="flex items-center gap-2 font-medium text-destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden /> Control de cuentas: {control.length} por revisar
            </p>
            <ul className="mt-2 list-inside list-disc">
              {control.map((p) => (
                <li key={`${p.problema}-${p.user_id}`}>
                  {p.problema}: {p.correo_auth ?? p.correo_perfil ?? p.user_id}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="flex items-center gap-2 text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-status-success" aria-hidden /> Control de cuentas: todo cuadra (Auth y perfiles coinciden, sin correos repetidos).
          </p>
        )}
      </section>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Correo</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Empresas</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {perfiles.map((p) => {
              const propio = p.user_id === user?.id;
              const maneja = puedeGestionar(yo?.rol, p.rol, null);
              const suyas = asignaciones.filter((a) => a.user_id === p.user_id && a.activo);
              return (
                <TableRow key={p.user_id} className={p.activo ? "" : "text-muted-foreground"}>
                  <TableCell className="font-medium">
                    <span className="inline-flex items-center gap-1">
                      {p.nombre}
                      {(propio || maneja) && (
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Editar nombre de ${p.nombre}`} onClick={() => setEditar({ perfil: p, nombre: p.nombre })}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>{p.correo}</TableCell>
                  <TableCell>
                    <Select
                      value={p.rol}
                      disabled={propio || !maneja || actualizar.isPending}
                      onValueChange={(rol) => actualizar.mutate({ user_id: p.user_id, valores: { rol: rol as Rol } })}
                    >
                      <SelectTrigger className="h-8 w-36" aria-label={`Rol de ${p.nombre}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.filter((r) => r === p.rol || puedeGestionar(yo?.rol, p.rol, r)).map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROL_ETIQUETA[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-xs">
                    {p.rol === "socio" || p.rol === "admin" ? "Todas" : suyas.map((a) => nombreEmpresa.get(a.empresa_id) ?? "—").join(", ") || "—"}
                  </TableCell>
                  <TableCell>{p.activo ? "Activo" : "Desactivado"}</TableCell>
                  <TableCell className="space-x-1 whitespace-nowrap text-right">
                    {(p.rol === "cliente" || p.rol === "nominista") && (
                      <Button variant="ghost" size="sm" onClick={() => setAsignar(p)}>
                        <Building2 className="mr-1 h-4 w-4" />
                        Empresas
                      </Button>
                    )}
                    {!propio && maneja && p.activo && (
                      <Button variant="ghost" size="sm" disabled={gestionar.isPending} onClick={() => setConfirmar({ perfil: p, accion: "temporal" })}>
                        <KeyRound className="mr-1 h-4 w-4" />
                        Nueva Contraseña Temporal
                      </Button>
                    )}
                    {!propio && maneja && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={gestionar.isPending}
                        // Desactivar pide confirmación; reactivar va directo.
                        onClick={() => (p.activo ? setConfirmar({ perfil: p, accion: "desactivar" }) : ejecutar(p, "reactivar"))}
                      >
                        {p.activo ? <PowerOff className="mr-1 h-4 w-4" /> : <Power className="mr-1 h-4 w-4" />}
                        {p.activo ? "Desactivar" : "Reactivar"}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {!isLoading && !perfiles.length && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  Sin usuarios.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!alta} onOpenChange={(o) => !o && setAlta(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dar de Alta a una Persona</DialogTitle>
            <DialogDescription>Se crea su cuenta y su perfil juntos. Después asígnale empresas.</DialogDescription>
          </DialogHeader>
          {alta && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                gestionar.mutate(
                  { accion: "crear", ...alta, nombre: alta.nombre.trim(), correo: alta.correo.trim() },
                  {
                    onSuccess: (r) => {
                      if (!r) return;
                      if (r.contrasena_temporal) setTemporal({ correo: alta.correo.trim(), contrasena: r.contrasena_temporal });
                      else toast.success("Invitación enviada por correo.");
                      setAlta(null);
                    },
                  },
                );
              }}
            >
              <div>
                <Label htmlFor="alta-nombre">Nombre</Label>
                <Input id="alta-nombre" className="mt-1" value={alta.nombre} onChange={(e) => setAlta({ ...alta, nombre: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="alta-correo">Correo</Label>
                <Input id="alta-correo" className="mt-1" type="email" value={alta.correo} onChange={(e) => setAlta({ ...alta, correo: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="alta-rol">Rol</Label>
                <Select value={alta.rol} onValueChange={(r) => setAlta({ ...alta, rol: r as Rol })}>
                  <SelectTrigger id="alta-rol" className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {rolesAlta.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROL_ETIQUETA[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <RadioGroup value={alta.modo} onValueChange={(m) => setAlta({ ...alta, modo: m as "invitacion" | "temporal" })}>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="modo-invitacion" value="invitacion" />
                  <Label htmlFor="modo-invitacion">Invitación por correo (la persona elige su contraseña)</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="modo-temporal" value="temporal" />
                  <Label htmlFor="modo-temporal">Contraseña temporal (se muestra una sola vez)</Label>
                </div>
              </RadioGroup>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAlta(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={!alta.nombre.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(alta.correo.trim()) || gestionar.isPending}>
                  Dar de Alta
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {temporal && <ContrasenaTemporal correo={temporal.correo} contrasena={temporal.contrasena} onCerrar={() => setTemporal(null)} />}

      <AlertDialog open={!!confirmar} onOpenChange={(o) => !o && setConfirmar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmar?.accion === "desactivar" ? `¿Desactivar a ${confirmar.perfil.nombre}?` : `¿Nueva contraseña temporal para ${confirmar?.perfil.nombre}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmar?.accion === "desactivar"
                ? "Ya no podrá entrar. Su cuenta y su historia se conservan; puedes reactivarla después."
                : "Su contraseña actual deja de servir. La nueva se muestra una sola vez y deberá cambiarla al entrar."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction
              className={confirmar?.accion === "desactivar" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
              onClick={() => {
                if (confirmar) ejecutar(confirmar.perfil, confirmar.accion);
                setConfirmar(null);
              }}
            >
              {confirmar?.accion === "desactivar" ? "Desactivar" : "Generar Contraseña"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!editar} onOpenChange={(o) => !o && setEditar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Corregir Nombre</DialogTitle>
            <DialogDescription>Queda en la bitácora con el nombre anterior y el nuevo.</DialogDescription>
          </DialogHeader>
          {editar && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const nombre = editar.nombre.trim().replace(/\s+/g, " ");
                if (!nombre || nombre === editar.perfil.nombre) return;
                actualizar.mutate({ user_id: editar.perfil.user_id, valores: { nombre } }, { onSuccess: () => setEditar(null) });
              }}
            >
              <div>
                <Label htmlFor="editar-nombre">Nombre</Label>
                <Input id="editar-nombre" className="mt-1" value={editar.nombre} onChange={(e) => setEditar({ ...editar, nombre: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditar(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={!editar.nombre.trim() || editar.nombre.trim().replace(/\s+/g, " ") === editar.perfil.nombre || actualizar.isPending}>
                  Guardar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {asignar && <DialogoAsignaciones perfil={asignar} asignaciones={asignaciones.filter((a) => a.user_id === asignar.user_id)} empresas={empresas} cerrar={() => setAsignar(null)} />}
    </>
  );
}

function DialogoAsignaciones({
  perfil,
  asignaciones,
  empresas,
  cerrar,
}: {
  perfil: PerfilUsuario;
  asignaciones: AsignacionUsuario[];
  empresas: { id: string; nombre_corto: string; activa: boolean }[];
  cerrar: () => void;
}) {
  const guardar = useGuardarAsignacion();
  const cliente = perfil.rol === "cliente";
  return (
    <Dialog open onOpenChange={(o) => !o && cerrar()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Empresas de {perfil.nombre}</DialogTitle>
          <DialogDescription>
            {cliente ? "Marca las empresas que ve y si puede solicitar o aprobar cálculos en cada una." : "Marca las empresas que opera."} Cada cambio se guarda al momento.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empresa</TableHead>
                <TableHead className="text-center">Asignada</TableHead>
                {cliente && <TableHead className="text-center">Puede Solicitar</TableHead>}
                {cliente && <TableHead className="text-center">Puede Aprobar</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {empresas.map((e) => {
                const a = asignaciones.find((x) => x.empresa_id === e.id);
                const base = a ?? { empresa_id: e.id, user_id: perfil.user_id, puede_solicitar: false, puede_aprobar: false, activo: false };
                const cambiar = (v: Partial<AsignacionUsuario>) => guardar.mutate({ ...base, ...v });
                return (
                  <TableRow key={e.id}>
                    <TableCell>
                      {e.nombre_corto}
                      {!e.activa && <span className="ml-1 text-xs text-muted-foreground">(inactiva)</span>}
                    </TableCell>
                    <TableCell className="text-center">
                      <Checkbox aria-label={`Asignar ${e.nombre_corto}`} checked={!!a?.activo} disabled={guardar.isPending} onCheckedChange={(x) => cambiar({ activo: x === true })} />
                    </TableCell>
                    {cliente && (
                      <TableCell className="text-center">
                        <Checkbox aria-label={`Puede solicitar en ${e.nombre_corto}`} checked={!!a?.puede_solicitar} disabled={!a?.activo || guardar.isPending} onCheckedChange={(x) => cambiar({ puede_solicitar: x === true })} />
                      </TableCell>
                    )}
                    {cliente && (
                      <TableCell className="text-center">
                        <Checkbox aria-label={`Puede aprobar en ${e.nombre_corto}`} checked={!!a?.puede_aprobar} disabled={!a?.activo || guardar.isPending} onCheckedChange={(x) => cambiar({ puede_aprobar: x === true })} />
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <DialogFooter>
          <Button onClick={cerrar}>Listo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
