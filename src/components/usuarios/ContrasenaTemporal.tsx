import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Muestra UNA vez una contraseña temporal (al dar de alta o al generar una nueva). Con «Copiar», y no se cierra
 * (ni con Escape ni con clic fuera) hasta marcar «Ya la copié». La contraseña no se guarda en ningún lado.
 */
export function ContrasenaTemporal({ correo, contrasena, onCerrar }: { correo: string; contrasena: string; onCerrar: () => void }) {
  const [copiada, setCopiada] = useState(false);
  const [confirmada, setConfirmada] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(contrasena);
      setCopiada(true);
      toast.success("Contraseña copiada.");
    } catch {
      toast.error("No se pudo copiar; selecciónala y cópiala a mano.");
    }
  };

  return (
    <AlertDialog open>
      <AlertDialogContent onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Contraseña Temporal</AlertDialogTitle>
          <AlertDialogDescription>
            Entrégala por un medio seguro. No se vuelve a mostrar ni se guarda; la persona debe cambiarla al entrar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 text-sm">
          <div>{correo}</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 select-all rounded-md border bg-muted px-3 py-2 font-mono text-base" aria-label="Contraseña temporal">
              {contrasena}
            </div>
            <Button type="button" variant="outline" onClick={copiar}>
              {copiada ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
              Copiar
            </Button>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <Checkbox id="ya-la-copie" checked={confirmada} onCheckedChange={(v) => setConfirmada(v === true)} />
            <Label htmlFor="ya-la-copie">Ya la copié</Label>
          </div>
        </div>
        <AlertDialogFooter>
          <Button onClick={onCerrar} disabled={!confirmada}>
            Cerrar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
