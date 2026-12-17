import { createClient } from "@supabase/supabase-js";
import { MODO_DEMO } from "@/lib/demo";

// Proyecto Supabase propio de nómina: kngbofxkcmuobhdsghrj (sisla-nomina).
// Nunca apuntar a sisla-facturacion ni al Hub. Sólo la publishable key: jamás la service role en el frontend.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!MODO_DEMO && (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY)) {
  throw new Error("Faltan VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY en .env.local");
}

// Los tipos generados (supabase gen types) se agregan cuando las migraciones estén aplicadas.
// import { supabase } from "@/integrations/supabase/client";
export const supabase = createClient(
  SUPABASE_URL || "https://kngbofxkcmuobhdsghrj.supabase.co",
  SUPABASE_PUBLISHABLE_KEY || "modo-demo-sin-llave",
  {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
    },
  },
);
