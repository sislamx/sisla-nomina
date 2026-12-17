import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";
import { toast } from "sonner";

/** Descarga un archivo del bucket privado "nomina" con una liga firmada de 60 segundos. */
export async function descargar(ruta: string | null, ejemplo = false) {
  if (!ruta) return;
  if (ejemplo || MODO_DEMO) {
    toast.info("Documento de ejemplo: no hay archivo que descargar.");
    return;
  }
  const { data, error } = await supabase.storage.from("nomina").createSignedUrl(ruta, 60);
  if (error || !data) {
    toast.error("No se pudo descargar el documento.");
    return;
  }
  window.open(data.signedUrl, "_blank", "noopener");
}
