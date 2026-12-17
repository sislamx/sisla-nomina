import { useEffect } from "react";
import { toast } from "sonner";
import { AVISO_RECARGA, avisoTrasRecarga } from "@/lib/recargaModulos";

/** Si la app se acaba de recargar por una versión nueva, lo avisa una vez. */
export function AvisoRecarga() {
  useEffect(() => {
    if (avisoTrasRecarga()) toast.info(AVISO_RECARGA, { duration: 8000 });
  }, []);
  return null;
}
