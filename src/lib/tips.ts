// Ayuda «Cómo funciona» de cada página (ícono ⓘ junto al título).
import type { Tip } from "@/components/PageHeader";

export const TIP_INICIO: Tip = {
  texto: "Resumen de la empresa: solicitudes abiertas, cálculos por aprobar y próximas fechas del calendario.",
};

export const TIP_BANDEJA: Tip = {
  texto: "Solicitudes abiertas de las empresas que atiendes, agrupadas por empresa. Las extemporáneas van primero.",
  pasos: [
    "Toma la solicitud recibida (queda a tu nombre, En Cálculo).",
    "Si falta algo, regrésala con una nota: el cliente ve qué falta en Mis Solicitudes.",
    "En una baja, sube el documento del cálculo y espera la confirmación de pago del cliente.",
    "Marca el aviso como presentado ante el IMSS y cierra con el acuse (y la carta firmada en una baja).",
  ],
};

export const TIP_PADRON: Tip = {
  texto: "Datos de la empresa (arriba, plegados) y su padrón: activos e histórico.",
  pasos: [
    "Revisa y corrige las vacaciones de cada persona: el portal es la referencia.",
    "Avisa una baja desde el renglón de la persona.",
    "Solicita un alta con el botón de arriba.",
  ],
};

export const TIP_SOLICITUDES: Tip = {
  texto: "Altas, bajas y demás solicitudes de la empresa, con su folio y su estado.",
  pasos: [
    "Guarda como borrador cuantas veces quieras; «Enviar a SISLA» se habilita cuando está completa.",
    "Ya enviada no se edita. Si falta algo, SISLA la regresa con una nota y aquí ves qué falta.",
    "En una baja, confirma el pago cuando SISLA te entregue el documento: el aviso al IMSS se presenta después.",
  ],
};

export const TIP_APROBACIONES: Tip = {
  texto: "Cálculos de nómina que SISLA te manda para aprobar. Sólo los aprueba quien tiene permiso en la empresa.",
  pasos: ["Abre el cálculo y revisa los totales.", "Apruébalo o pide cambios con un comentario."],
};

export const TIP_CALENDARIO: Tip = {
  texto: "Fechas de cada periodo: límite de incidencias, entrega del cálculo, dispersión y timbrado.",
};

export const TIP_CALCULADORA: Tip = {
  texto: "Estimado de percepciones y deducciones de una persona. Sujeto a revisión de SISLA.",
};

export const TIP_EMPRESA: Tip = {
  texto: "Configuración de la empresa. La edita un socio; el resto del personal de SISLA la consulta.",
};

export const TIP_PARAMETROS: Tip = {
  texto: "Jornada máxima semanal, salario mínimo y días inhábiles que usan las validaciones y los plazos.",
  pasos: [
    "Un cambio es una fila nueva con su fecha de vigencia: la historia no se reescribe.",
    "Los días inhábiles no cuentan para el plazo de 5 días hábiles del IMSS (además de sábados y domingos).",
  ],
};
