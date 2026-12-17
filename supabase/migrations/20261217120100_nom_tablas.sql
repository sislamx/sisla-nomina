-- Nómina · Etapa 1 (2/6): tablas. RLS activada en todas; políticas y GRANT en la migración 4/6.
-- Integridad por empresa: las tablas hijas llevan empresa_id y una FK compuesta (x_id, empresa_id), así una
-- nómina, empleado, solicitud o cálculo nunca queda ligado a algo de otra empresa.
--
-- NUNCA se guardan aquí CIEC, e.firma, CSD, contraseñas ni accesos a portales (sección 4.1): se quedan sólo
-- del lado de SISLA, fuera de este sistema. Tampoco cuentas bancarias ni CLABE.

-- ── Perfiles (quién usa la app y con qué rol) ─────────────────────────────
CREATE TABLE public.nom_perfiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id),
  nombre text NOT NULL CHECK (btrim(nombre) <> ''),
  correo text NOT NULL CHECK (correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  rol public.nom_rol NOT NULL DEFAULT 'cliente',
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Empresas (clientes de nómina); las captura SISLA (sección 3.1) ────────
CREATE TABLE public.nom_empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razon_social text NOT NULL CHECK (btrim(razon_social) <> ''),
  rfc text NOT NULL UNIQUE CHECK (rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'),
  nombre_corto text NOT NULL CHECK (btrim(nombre_corto) <> ''),
  domicilio_imss text,
  -- Contacto registrado en el buzón IMSS (quién recibe las notificaciones).
  buzon_imss_contacto text,
  buzon_imss_correo text CHECK (buzon_imss_correo IS NULL OR buzon_imss_correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Zona del salario mínimo que aplica (parámetro salario_minimo).
  zona_salario_minimo text NOT NULL DEFAULT 'general' CHECK (zona_salario_minimo IN ('general', 'frontera_norte')),
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Asignaciones: usuarios de cada empresa ────────────────────────────────
-- Cliente: acceso a la empresa, con puede_solicitar / puede_aprobar.
-- Nominista: empresas que opera (los permisos de cliente no aplican). Socio y admin ven todas; si se les
-- asigna una empresa, cuenta como «mis empresas» en la Bandeja.
CREATE TABLE public.nom_empresa_usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  user_id uuid NOT NULL REFERENCES public.nom_perfiles (user_id),
  puede_solicitar boolean NOT NULL DEFAULT false,
  puede_aprobar boolean NOT NULL DEFAULT false,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, user_id)
);
CREATE INDEX nom_empresa_usuarios_user ON public.nom_empresa_usuarios (user_id) WHERE activo;

-- ── Registros patronales IMSS ─────────────────────────────────────────────
CREATE TABLE public.nom_registros_patronales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  registro_patronal text NOT NULL CHECK (registro_patronal ~ '^[A-Z0-9]{11}$'),
  estado text NOT NULL CHECK (btrim(estado) <> ''), -- estado de la república (catálogo en la app)
  prima_riesgo numeric(7, 5) CHECK (prima_riesgo BETWEEN 0 AND 100), -- en %, p. ej. 0.54355
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (registro_patronal),
  UNIQUE (id, empresa_id)
);

-- ── Vigencias de la empresa (semáforo en pantalla) ────────────────────────
CREATE TABLE public.nom_empresa_vigencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  concepto text NOT NULL CHECK (btrim(concepto) <> ''), -- p. ej. «Opinión de cumplimiento IMSS»
  vence date NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Documentos de la empresa (tarjeta patronal, constancias, acuses) ──────
CREATE TABLE public.nom_empresa_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  tipo public.nom_tipo_documento NOT NULL,
  nombre text NOT NULL CHECK (btrim(nombre) <> ''),
  archivo_path text NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nom_empresa_documentos_ruta CHECK (archivo_path LIKE empresa_id::text || '/documentos/%')
);

-- ── Avisos tipo banner (todas las empresas si empresa_id es NULL) ─────────
CREATE TABLE public.nom_avisos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid REFERENCES public.nom_empresas (id),
  titulo text NOT NULL CHECK (btrim(titulo) <> ''),
  texto text,
  ligas jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(ligas) = 'array'), -- [{ "texto": "…", "url": "https://…" }]
  vigente_desde date NOT NULL DEFAULT CURRENT_DATE,
  vigente_hasta date,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Nóminas de cada empresa ───────────────────────────────────────────────
CREATE TABLE public.nom_nominas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  -- Asimilados no cotizan al IMSS: el registro patronal puede ir vacío.
  registro_patronal_id uuid,
  nombre text NOT NULL CHECK (btrim(nombre) <> ''),
  periodicidad public.nom_periodicidad NOT NULL,
  tipo public.nom_tipo_nomina NOT NULL DEFAULT 'sueldos',
  encargado_id uuid REFERENCES public.nom_perfiles (user_id), -- encargado de SISLA
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, nombre),
  UNIQUE (id, empresa_id),
  FOREIGN KEY (registro_patronal_id, empresa_id) REFERENCES public.nom_registros_patronales (id, empresa_id)
);

-- ── Padrón de empleados (activos e histórico) ─────────────────────────────
-- SIN cuentas bancarias ni CLABE. En pantalla sólo nombre, puesto, inicio, sueldo y periodicidad.
-- Los campos pueden cambiar cuando llegue el Excel de Nominpaq (carga pendiente; ver README).
-- Quien no viene de Nominpaq entra al histórico al cerrarse su baja «no está en la lista» (sección 3.3):
-- sin número de empleado ni nómina.
CREATE TABLE public.nom_empleados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  nomina_id uuid,
  numero_empleado text CHECK (numero_empleado IS NULL OR btrim(numero_empleado) <> ''), -- de Nominpaq, opcional
  nombre text NOT NULL CHECK (btrim(nombre) <> ''),
  rfc text CHECK (rfc ~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$'),
  curp text CHECK (curp ~ '^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[A-Z0-9][0-9]$'),
  nss text CHECK (nss ~ '^[0-9]{11}$'),
  puesto text,
  fecha_ingreso date,
  sueldo numeric(12, 2) CHECK (sueldo >= 0), -- por periodo
  periodicidad public.nom_periodicidad,
  salario_diario numeric(12, 2) CHECK (salario_diario >= 0),
  sdi numeric(12, 2) CHECK (sdi >= 0),
  estatus public.nom_estatus_empleado NOT NULL DEFAULT 'activo',
  origen public.nom_origen_empleado NOT NULL DEFAULT 'nominpaq',
  fecha_baja date,
  motivo_baja public.nom_motivo_baja,
  acuse_baja_path text,
  carta_baja_path text,
  solicitud_baja_id uuid,
  solicitud_alta_id uuid, -- alta tramitada en el portal (al cerrarse la crea el servidor)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, numero_empleado),
  UNIQUE (id, empresa_id),
  FOREIGN KEY (nomina_id, empresa_id) REFERENCES public.nom_nominas (id, empresa_id),
  CONSTRAINT nom_empleados_baja CHECK ((estatus = 'baja') = (fecha_baja IS NOT NULL)),
  CONSTRAINT nom_empleados_fechas CHECK (fecha_baja IS NULL OR fecha_ingreso IS NULL OR fecha_baja >= fecha_ingreso)
);
CREATE INDEX nom_empleados_empresa_estatus ON public.nom_empleados (empresa_id, estatus);

-- ── Vacaciones (el portal es la referencia; Nominpaq se alinea a él) ──────
-- REGLA (sección 3.4): ninguna carga de Nominpaq sobrescribe las vacaciones. Los totales sólo cambian por
-- un movimiento (nom_vacaciones_movimientos); nadie tiene UPDATE directo, ni el service role, y un trigger
-- rechaza cualquier cambio que no venga de un movimiento.
CREATE TABLE public.nom_vacaciones (
  empleado_id uuid PRIMARY KEY,
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  dias_corresponden numeric(6, 2) NOT NULL DEFAULT 0 CHECK (dias_corresponden >= 0),
  dias_tomados numeric(6, 2) NOT NULL DEFAULT 0 CHECK (dias_tomados >= 0),
  saldo numeric(6, 2) GENERATED ALWAYS AS (dias_corresponden - dias_tomados) STORED,
  actualizado_por uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (empleado_id, empresa_id) REFERENCES public.nom_empleados (id, empresa_id)
);

CREATE TABLE public.nom_vacaciones_movimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  empleado_id uuid NOT NULL,
  tipo public.nom_tipo_mov_vacaciones NOT NULL,
  -- tomados: días > 0 que se suman a lo tomado. correccion: ajuste (+/−) a lo tomado.
  -- corresponden: nuevo total de días que le corresponden (lo fija SISLA).
  dias numeric(6, 2) NOT NULL,
  fecha_inicio date,
  fecha_fin date,
  nota text,
  creado_por uuid NOT NULL DEFAULT auth.uid(), -- quién
  created_at timestamptz NOT NULL DEFAULT now(), -- cuándo
  FOREIGN KEY (empleado_id, empresa_id) REFERENCES public.nom_empleados (id, empresa_id),
  CONSTRAINT nom_vacaciones_mov_dias CHECK (
    (tipo = 'tomados' AND dias > 0) OR (tipo = 'correccion' AND dias <> 0) OR (tipo = 'corresponden' AND dias >= 0)),
  CONSTRAINT nom_vacaciones_mov_fechas CHECK (fecha_fin IS NULL OR fecha_inicio IS NULL OR fecha_fin >= fecha_inicio)
);
CREATE INDEX nom_vacaciones_mov_empleado ON public.nom_vacaciones_movimientos (empleado_id, created_at);

-- ── Solicitudes del cliente a SISLA (secciones 5, 6, 7, 10 y 11) ──────────
CREATE TABLE public.nom_solicitudes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio bigint NOT NULL UNIQUE, -- consecutivo; lo pone el servidor
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  nomina_id uuid,
  empleado_id uuid, -- NULL en un alta o en una baja «no está en la lista»
  tipo public.nom_tipo_solicitud NOT NULL,
  estado public.nom_estado_solicitud NOT NULL DEFAULT 'borrador',
  datos jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(datos) = 'object'),
  -- Plazo IMSS de 5 días hábiles (art. 15 fr. I LSS): lo calcula el servidor desde la fecha del movimiento.
  fecha_movimiento date,
  fecha_limite_imss date,
  extemporanea boolean NOT NULL DEFAULT false,
  nota_sisla text, -- qué falta (falta_informacion)
  documento_path text, -- cálculo / documento entregado por SISLA
  acuse_imss_path text,
  carta_firmada_path text,
  creada_por uuid NOT NULL DEFAULT auth.uid() REFERENCES public.nom_perfiles (user_id),
  atendida_por uuid REFERENCES public.nom_perfiles (user_id),
  pago_confirmado_por uuid REFERENCES public.nom_perfiles (user_id),
  presentada_imss_por uuid REFERENCES public.nom_perfiles (user_id),
  cancelada_por uuid REFERENCES public.nom_perfiles (user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  enviada_at timestamptz,
  atendida_at timestamptz,
  pago_confirmado_at timestamptz,
  presentada_imss_at timestamptz,
  cerrada_at timestamptz,
  cancelada_at timestamptz,
  FOREIGN KEY (nomina_id, empresa_id) REFERENCES public.nom_nominas (id, empresa_id),
  FOREIGN KEY (empleado_id, empresa_id) REFERENCES public.nom_empleados (id, empresa_id),
  CONSTRAINT nom_solicitudes_nota CHECK (estado <> 'falta_informacion' OR btrim(coalesce(nota_sisla, '')) <> ''),
  CONSTRAINT nom_solicitudes_preaviso CHECK (estado <> 'preavisada' OR tipo = 'baja'),
  CONSTRAINT nom_solicitudes_rutas CHECK (
        (documento_path IS NULL OR documento_path LIKE empresa_id::text || '/solicitudes/%')
    AND (acuse_imss_path IS NULL OR acuse_imss_path LIKE empresa_id::text || '/imss/%')
    AND (carta_firmada_path IS NULL OR carta_firmada_path LIKE empresa_id::text || '/imss/%'))
);
CREATE INDEX nom_solicitudes_empresa_estado ON public.nom_solicitudes (empresa_id, estado);
ALTER TABLE public.nom_empleados
  ADD CONSTRAINT nom_empleados_solicitud_baja FOREIGN KEY (solicitud_baja_id) REFERENCES public.nom_solicitudes (id);

-- ── Cálculos de nómina (versiones; la aprobación la hace el cliente) ──────
CREATE TABLE public.nom_calculos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  nomina_id uuid NOT NULL,
  periodo_desde date NOT NULL,
  periodo_hasta date NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1), -- la pone el servidor
  archivo_path text, -- en storage "nomina": {empresa_id}/calculos/…
  totales jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(totales) = 'object'),
  estado public.nom_estado_calculo NOT NULL DEFAULT 'borrador',
  aprobado_por uuid REFERENCES public.nom_perfiles (user_id),
  aprobado_at timestamptz,
  comentario_cliente text,
  enviado_at timestamptz, -- primera vez que se mandó a aprobación (lo pone el servidor); antes, el cliente no la ve
  creado_por uuid REFERENCES public.nom_perfiles (user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (nomina_id, empresa_id) REFERENCES public.nom_nominas (id, empresa_id),
  UNIQUE (nomina_id, periodo_desde, periodo_hasta, version),
  CONSTRAINT nom_calculos_periodo CHECK (periodo_hasta >= periodo_desde),
  CONSTRAINT nom_calculos_aprobado CHECK ((estado = 'aprobado') = (aprobado_por IS NOT NULL AND aprobado_at IS NOT NULL)),
  CONSTRAINT nom_calculos_archivo CHECK (archivo_path IS NULL OR archivo_path LIKE empresa_id::text || '/calculos/%')
);
CREATE INDEX nom_calculos_empresa_estado ON public.nom_calculos (empresa_id, estado);

-- ── Calendario de cada nómina ─────────────────────────────────────────────
CREATE TABLE public.nom_calendario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  nomina_id uuid NOT NULL,
  periodo_desde date NOT NULL,
  periodo_hasta date NOT NULL,
  fecha_limite_incidencias date,
  fecha_entrega_calculo date,
  fecha_dispersion date,
  fecha_timbrado date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (nomina_id, empresa_id) REFERENCES public.nom_nominas (id, empresa_id),
  UNIQUE (nomina_id, periodo_desde),
  CONSTRAINT nom_calendario_periodo CHECK (periodo_hasta >= periodo_desde)
);

-- ── Parámetros (jornada máxima, salario mínimo, UMA…) por vigencia ────────
CREATE TABLE public.nom_parametros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anio integer NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
  vigente_desde date NOT NULL,
  clave text NOT NULL CHECK (clave ~ '^[a-z0-9_]+$'),
  valor jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clave, vigente_desde),
  CONSTRAINT nom_parametros_anio CHECK (anio = extract(year FROM vigente_desde))
);

-- ── Días inhábiles para el plazo IMSS (además de sábados y domingos) ──────
CREATE TABLE public.nom_dias_inhabiles (
  fecha date PRIMARY KEY,
  descripcion text NOT NULL CHECK (btrim(descripcion) <> ''),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── Bitácora (sólo la escriben los triggers) ──────────────────────────────
CREATE TABLE public.nom_bitacora (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid REFERENCES public.nom_empresas (id),
  usuario_id uuid, -- quién (null: sistema / service role)
  tabla text NOT NULL, -- qué
  registro_id uuid NOT NULL,
  accion text NOT NULL,
  detalle jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now() -- cuándo
);
CREATE INDEX nom_bitacora_registro ON public.nom_bitacora (registro_id);

-- ── Accesos al padrón (quién consulta o exporta) ──────────────────────────
CREATE TABLE public.nom_accesos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.nom_empresas (id),
  usuario_id uuid NOT NULL DEFAULT auth.uid(),
  accion public.nom_accion_acceso NOT NULL,
  recurso text NOT NULL DEFAULT 'padron',
  detalle jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(detalle) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nom_accesos_empresa ON public.nom_accesos (empresa_id, created_at DESC);

-- ── RLS en todas, sin privilegios por omisión, updated_at y sin borrado ───
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nom_perfiles', 'nom_empresas', 'nom_empresa_usuarios', 'nom_registros_patronales',
    'nom_empresa_vigencias', 'nom_empresa_documentos', 'nom_avisos', 'nom_nominas', 'nom_empleados',
    'nom_vacaciones', 'nom_vacaciones_movimientos', 'nom_solicitudes', 'nom_calculos', 'nom_calendario',
    'nom_parametros', 'nom_dias_inhabiles', 'nom_bitacora', 'nom_accesos']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    -- Quita los privilegios por omisión (DELETE, TRUNCATE, REFERENCES, TRIGGER…); los GRANT explícitos van en 4/6.
    -- service_role también: TRUNCATE no dispara el trigger de no borrar.
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated, service_role', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.nom_no_borrar()',
                   t || '_no_borrar', t);
    IF t NOT IN ('nom_bitacora', 'nom_accesos', 'nom_vacaciones_movimientos') THEN
      EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.nom_set_updated_at()',
                     t || '_updated_at', t);
    END IF;
  END LOOP;
END $$;
