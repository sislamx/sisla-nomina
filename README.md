# SISLA Nómina

Portal de nómina de Sánchez Isla y Compañía, S.C. Es hermano de SISLA Facturación: misma base técnica, otro proyecto de Supabase.

Confidencial: uso interno.

## Qué es

Por este portal el cliente le pide a SISLA los movimientos de nómina (altas, bajas y finiquitos, cambios de salario y otras solicitudes), consulta su empresa y su padrón, lleva el saldo de vacaciones y aprueba los cálculos. SISLA trabaja todo desde su **Bandeja**. La especificación funcional de la fase 1 está en [`docs/prd-portal-nominas-fase-1.md`](docs/prd-portal-nominas-fase-1.md) (de Diego). Cuando el prompt de ajuste y el PRD dicen cosas distintas, se sigue el ajuste.

**Etapa 1 (esta rama):** base técnica, migraciones **aplicadas** al proyecto `kngbofxkcmuobhdsghrj` (17-dic-2026; la de edición, `20261218120000_nom_edicion`, el 18-dic-2026; con `supabase db push`; sólo la empresa de prueba ficticia), pantallas conectadas a la base, Edge Functions `enviar-aprobacion` y `gestionar-usuario` **desplegadas** (18-dic-2026, igual que la migración de roles `20261219120000_nom_roles`) y pruebas.

## Reglas

- **No se toca** el repo `sisla-facturacion` ni su Supabase (`pwxewhknecrnacnhpkfz`), ni `plataformasisla` ni su Supabase (`ufgpgisqwpinekofjtmf`). Facturación sólo se lee como referencia.
- Supabase de este proyecto: **`kngbofxkcmuobhdsghrj`** (`https://kngbofxkcmuobhdsghrj.supabase.co`).
- Nunca se guardan e.firma, CSD, CIEC, contraseñas, accesos a portales ni datos personales en el código, los logs o los commits. El portal **no muestra ni guarda** CIEC, e.firma ni accesos.
- Las migraciones ya están aplicadas: un cambio de esquema va en una **migración nueva**, nunca editando una aplicada.
- Nada se borra: todas las tablas `nom_` rechazan `DELETE` (trigger). Lo que termina se **cancela** o se da de **baja**.
- Una empresa nunca ve datos de otra: RLS en todas las tablas; llaves foráneas compuestas `(id, empresa_id)`; archivos en `{empresa_id}/…`.
- Textos en español de México, en Title Case en botones, pestañas y títulos.

## Cómo correrlo

Requisitos: Node 22 y npm.

```bash
npm install
cp .env.example .env.local   # llena sólo VITE_SUPABASE_PUBLISHABLE_KEY (nunca la service role)
npm run dev                  # http://localhost:8082 (puerto fijo)
npm run test                 # vitest: lógica, pantallas y migraciones en una base local (PGlite)
npm run build
npm run lint
```

**Modo de demostración:** con `VITE_MODO_DEMO="true"` en `.env.local`, `npm run dev` entra sin Supabase, con datos de ejemplo y un selector **Demo** arriba para ver la app como socio, admin, nominista o cliente. Sólo existe en desarrollo: en un build de producción queda apagado siempre.

**Windows Application Control:** igual que en Facturación, `package.json` sustituye `rollup` por `@rollup/wasm-node` (overrides) y se usa `@vitejs/plugin-react` (Babel) para no cargar binarios nativos bloqueados.

**Pruebas de la base:** `npm run test` aplica las migraciones en una base Postgres local (PGlite, con `auth` y `storage` simulados) y prueba RLS, permisos, plazos, folios, flujo de baja y vacaciones. Además, `supabase/tests/*.sql` son pruebas que **se revierten solas** (todo pasa dentro de un bloque que termina en error con el resultado): se pueden correr en el SQL Editor del proyecto una vez aplicadas las migraciones, sin dejar rastro.

## Inicio de sesión

- **Sólo correo y contraseña.** **No hay registro público** (`enable_signup = false`): cada persona se da de alta en **Configuración › Usuarios**.
- **«Iniciar Sesión con Microsoft»** (proveedor `azure`): el código existe pero está **apagado y el botón no se muestra** (`src/lib/flags.ts`). Se enciende con `VITE_LOGIN_MICROSOFT="true"` y `[auth.external.azure] enabled = true` en `supabase/config.toml`, una vez registrada la app en Entra ID (el secreto va en `SUPABASE_AUTH_EXTERNAL_AZURE_SECRET`, nunca en el repo).
- El **equipo SISLA** entrará con Microsoft en las dos apps (Facturación y Nómina). Los **clientes** entran con el **mismo correo** que usan en Facturación.

## Roles

| Rol | Qué ve | Qué hace |
|---|---|---|
| `socio` | Todas las empresas | Todo, incluida la configuración (empresas, registros patronales, nóminas, vigencias, documentos, avisos, usuarios, parámetros, días inhábiles) y aprobar cambios propuestos |
| `admin` | Todas las empresas | **Igual que el socio** (desde `20261218120000_nom_edicion`): opera y configura |
| `nominista` | Sólo sus empresas asignadas (`nom_empresa_usuarios`) | Opera sus empresas. En los datos de la empresa llena lo vacío y **propone** cambios a lo que ya tiene valor. No ve Usuarios ni Cambios por Aprobar; Parámetros en lectura. La Bandeja abre en «Mis Empresas» |
| `cliente` | Sólo sus empresas asignadas | Por empresa: `puede_solicitar` (solicitudes y vacaciones) y `puede_aprobar` (cálculos) |

Aprobar un cálculo requiere `puede_aprobar` en la empresa, también para el personal de SISLA. Las funciones de permisos viven en `private` (`SECURITY DEFINER`) y se exponen con envolturas `SECURITY INVOKER` en `public` (`nom_puede_ver_empresa`, `nom_puede_operar`, `nom_puede_solicitar`, `nom_puede_aprobar`, `nom_es_sisla`, `nom_es_socio`).

## Solicitudes

Tipos: `alta`, `baja`, `cambio_salario`, `otra`. **Incidencias** es fase 2: la pestaña se ve deshabilitada con «Próximamente» y la base rechaza esas solicitudes.

Folio consecutivo único (`N-0042`), lo pone la base.

### Estados

| Estado | Significado |
|---|---|
| `preavisada` | Sólo bajas: el cliente avisó quién se va y su último día; luego completa la solicitud ya precargada |
| `borrador` | Guardada sin enviar (sin límite de borradores) |
| `recibida` | Enviada a SISLA; desde aquí el cliente ya no la edita |
| `falta_informacion` | SISLA la regresó con una nota (no existe «rechazada»); el cliente la completa y la reenvía |
| `en_calculo` | SISLA la tomó |
| `pendiente_pago` | Sólo bajas: SISLA subió el documento del cálculo; el cliente confirma el pago |
| `presentada_imss` | Aviso presentado ante el IMSS (en una baja, nunca antes de la confirmación de pago) |
| `cerrada` | Cerrada con acuse del IMSS (en una baja, además con la carta firmada) |
| `cancelada` | Sólo antes de presentar algo ante el IMSS |

**Alta cerrada:** al pasar a «cerrada», el servidor crea a la persona en `nom_empleados` como activa, origen `portal`, con nombre, NSS, puesto, fecha de ingreso (primer día), sueldo y periodicidad de la solicitud (RFC y CURP si vienen). Si en la empresa ya hay alguien activo con el mismo NSS, RFC o CURP, no se duplica. **La futura carga de Nominpaq la empata por número de empleado, RFC o CURP en vez de duplicarla.**

**Flujo de baja:** preaviso → solicitud completa → cálculo (fuera del portal) → el cliente confirma el pago → SISLA marca «presentada ante el IMSS» → cerrada con acuse y carta firmada. Al cerrarse, la persona pasa al **Histórico** del padrón (si «no estaba en la lista», se crea en el histórico; el número de Nominpaq es opcional).

**Plazo IMSS:** 5 días hábiles (art. 15 fr. I LSS) desde el primer día (alta) o el último día trabajado (baja), sin sábados, domingos ni los días de `nom_dias_inhabiles` (los edita un socio). Si al enviarse ya venció, queda marcada **extemporánea**. En la baja se ve un contador de días desde el último día trabajado.

**Envío:** «Enviar a SISLA» se habilita sólo con todo completo; lo que falta se marca en el propio campo. La base vuelve a revisar con `nom_faltantes` y rechaza lo incompleto.

**Validaciones del alta (sección 9):** no deja continuar si el horario rebasa la jornada máxima semanal del año del primer día (48 h en 2026, 46 h en 2027, 44 h en 2028, 42 h en 2029, 40 h desde 2030) o si el salario diario queda abajo del mínimo vigente (parámetros). Si **no sale a comer** fuera del lugar de trabajo, la comida cuenta como jornada (art. 64 LFT). Trabajar en domingo da un aviso de prima dominical que no bloquea.

### Contenido de `nom_solicitudes.datos` (jsonb)

- **Alta:** `nombre_completo`, `nss` (11 dígitos) o `nss_en_tramite`, `csf_path` (`{empresa}/solicitudes/…`), `domicilio`, `primer_dia`, `puesto`, `horario` (`{dias:[{dia,entrada,salida}], comida_minutos}`), `sale_a_comer`, `sueldo`, `periodicidad` (semanal, catorcenal, quincenal, veintiochenal, mensual), `monto_es` (neto o bruto), `prestaciones_superiores` + `prestaciones_detalle`, `infonavit`, `fonacot`, `pension`.
- **Baja:** `nombre_completo`, `ultimo_dia`, `no_en_lista` + `numero_nominpaq`, `fecha_inicio`, `sueldo`, `periodicidad`, `sueldo_es` (si no está en la lista), `sueldo_confirmado` (si no: `sueldo_real_monto`, `sueldo_real_desde`), `motivo`, `observaciones` (obligatorias salvo renuncia), `dias_pendientes`/`propinas`/`extras`/`reembolsos`/`adeudos` (`{aplica, dias|monto|detalle}`), `vacaciones_confirmadas` (si no: `vacaciones_tomadas`), `para_cuando`.
- **Cambio de salario:** `nuevo_sueldo`, `desde` (pendiente de confirmar con Nóminas).
- **Otra:** `descripcion`.

## Edición de datos de la empresa y cambios propuestos

Datos generales, registros patronales (con prima de riesgo), nóminas (periodicidad, tipo, encargado), vigencias y documentos (subir y reemplazar) se editan en **Configuración › Empresa**. La regla vive en la base (trigger `private.nom_empresa_cambios`, migración `20261218120000_nom_edicion.sql`), campo por campo:

- **Socio o admin:** se aplica de inmediato.
- **Nominista asignado:** si el campo está **vacío**, lo llena y se aplica; si **ya tiene valor**, el cambio queda en `nom_cambios_propuestos` (`pendiente`) y **no se aplica**. En pantalla el campo muestra «Cambio pendiente de aprobación». Un registro nuevo (p. ej. otro registro patronal) se aplica porque sólo llena campos vacíos.
- **Configuración › Cambios por Aprobar** (socio y admin): **aprobar** → el servidor aplica el cambio (`nom_resolver_cambio`; nadie lo aplica a mano y se rechaza si el campo cambió desde que se propuso); **rechazar** exige motivo.
- Reemplazar un documento sube un archivo nuevo y cambia su ruta; el anterior se conserva (nada se borra).
- Cada cambio (aplicado o propuesto), aprobación y rechazo queda en `nom_bitacora` con valor anterior y nuevo, quién y cuándo, y genera un **aviso interno** (`nom_notificaciones`, campana del encabezado) para socios, admins y el nominista asignado a esa empresa; **nunca a clientes**. Se marcan como leídos.

Los **avisos** (banners) los editan socio y admin, sin propuesta.

## Usuarios

**Configuración › Usuarios** (socio y admin) es la **única** vía para crear personas: la Edge Function `gestionar-usuario` (service role) crea la cuenta en Auth —con **invitación por correo de Supabase** o con **contraseña temporal** que se muestra una sola vez y no se guarda— y su perfil **con el mismo UUID**. Nunca se captura un UUID a mano; la app no tiene permiso de insertar perfiles.

- El **correo del perfil sale siempre de `auth.users`**: lo copia la base al crear el perfil y un trigger lo sigue cuando cambia en Auth. Es **único sin distinguir mayúsculas** (`lower(correo)`).
- **Nunca se borra una cuenta.** «Desactivar» pone `activo = false` y **bloquea** el acceso en Auth (ban), conservando UUID e historia; «Reactivar» lo revierte. Sólo se hace por la Edge Function (la base rechaza cambiar `activo` desde la app). Nadie cambia su propio rol ni se desactiva a sí mismo.
- Rol y asignación de empresas (`puede_solicitar`, `puede_aprobar`) se cambian en la misma pantalla; todo queda en bitácora.
- **Seguridad de roles** (migración `20261219120000_nom_roles`): sólo un **socio** crea, cambia de rol, desactiva o reactiva a un socio o a un admin, y sólo un socio asigna esos roles. El **admin** crea y maneja sólo noministas y clientes. La regla vive en la base (trigger `nom_perfiles_jerarquia`), en la Edge Function y en la pantalla (que sólo ofrece lo permitido). La Edge Function escribe perfiles sólo con `public.nom_gestionar_perfil` (sólo service role), que recibe quién actúa y la base vuelve a revisar.
- **Corregir nombre** (lápiz junto al nombre): socio y admin, con la misma regla de roles (sólo un socio corrige a un socio o admin; migración `20261220120000_nom_usuarios_ajustes`); cada quien puede corregir el suyo. Queda en la bitácora con valor anterior y nuevo.
- **Nueva Contraseña Temporal** (por persona activa, nunca la propia: para eso está Mi Cuenta): `gestionar-usuario` (`accion: "temporal"`) genera una nueva, pone la marca de cambio obligatorio y la devuelve una vez; misma regla de roles; la bitácora la anota (`contrasena_temporal`) sin la contraseña.
- La ventana de la contraseña temporal (alta o nueva) tiene **Copiar** y no se cierra hasta marcar **«Ya la copié»**. **Desactivar** pide confirmación.
- Vista **`nom_control_cuentas`** (socio y admin): cuentas de Auth sin perfil, perfiles cuyo correo no coincide con Auth y correos repetidos. **Debe salir vacía**; la pantalla la muestra arriba.

## Mi Cuenta

Menú del usuario (arriba a la derecha) › **Mi Cuenta**: datos de la cuenta y cambio de contraseña con la sesión iniciada (contraseña actual, nueva y confirmación; mínimo 8 caracteres; la actual se comprueba antes de cambiarla). Al crear una cuenta con **contraseña temporal**, `gestionar-usuario` la marca (`user_metadata.debe_cambiar_contrasena`) y el portal **pide cambiarla antes de dejar usarlo**; la marca se quita al fijar la nueva (aquí o con «Olvidé mi contraseña»). Es una regla de la app para el primer acceso; la protección de los datos sigue siendo la RLS.

## Parámetros y días inhábiles

Socio y admin agregan **una fila nueva por vigencia** (jornada máxima, salario mínimo); una fila existente **nunca se reescribe** (no hay permiso de `UPDATE` y un trigger lo impide). Los días inhábiles se agregan o se quitan (`activo = false`); su fecha no cambia.

## Funciones apagadas

`src/lib/flags.ts`: la **Calculadora** está apagada (sin menú ni ruta; el código se conserva) y el **login con Microsoft** no se muestra. Inicio ya no tiene «Próximas Fechas»: el calendario vive sólo en su sección.

## Cálculos de nómina

Estados: `borrador` → `pendiente_aprobacion` → `aprobado` o `cambios_solicitados`; además `reemplazado`. Cada versión nueva del mismo periodo y nómina toma el siguiente número de versión (lo pone el servidor). Cuando una versión pasa a pendiente de aprobación, el servidor marca como **`reemplazado`** las anteriores del mismo periodo que estén en borrador, pendiente o con cambios solicitados; ésas ya no se aprueban ni se modifican, y nadie puede marcar `reemplazado` a mano. Una versión aprobada no se toca. El cliente sólo ve lo que ya se le mandó a aprobación (`enviado_at`): la versión vigente y, como historial, las reemplazadas; nunca un borrador.

## Bitácora

`nom_bitacora` registra quién y cuándo: creación y cambios de estado de solicitudes y cálculos, confirmaciones de pago, y en el **padrón** cada alta y cada cambio de sueldo, salario diario, SDI, fecha de ingreso, estatus o fecha de baja (valor anterior y nuevo). La lee sólo quien opera la empresa.

## Vacaciones

`nom_vacaciones` (por persona: le corresponden, tomados y saldo calculado) sólo cambia a través de `nom_vacaciones_movimientos`, que registra quién y cuándo. El cliente con `puede_solicitar` registra días tomados o correcciones; lo que le corresponde lo fija SISLA.

**Ninguna carga de Nominpaq sobrescribe las vacaciones del portal.** La regla está en la base: un trigger rechaza cualquier cambio directo a `nom_vacaciones` que no venga de un movimiento, y el service role sólo tiene `SELECT` sobre esa tabla. El portal es la referencia; Nominpaq se alinea a él.

## Tablas (migraciones `supabase/migrations/202612*_nom_*.sql`)

| Tabla | Para qué |
|---|---|
| `nom_perfiles` | Usuario, nombre, correo y rol |
| `nom_empresas` | Empresa: razón social, RFC, domicilio ante el IMSS, contacto del buzón IMSS, zona de salario mínimo |
| `nom_empresa_usuarios` | Asignación usuario ↔ empresa con `puede_solicitar` y `puede_aprobar` |
| `nom_registros_patronales` | Registros patronales con prima de riesgo |
| `nom_empresa_vigencias` | Vigencias con semáforo (rojo < 15 días, amarillo < 60) |
| `nom_empresa_documentos` | Tarjeta patronal, constancias, acuses (`{empresa}/documentos/…`) |
| `nom_avisos` | Avisos tipo banner con ligas |
| `nom_nominas` | Nóminas de la empresa (periodicidad, tipo, encargado) |
| `nom_empleados` | Padrón: nombre, puesto, desde, sueldo, periodicidad, estatus y datos de la baja |
| `nom_vacaciones`, `nom_vacaciones_movimientos` | Vacaciones y su historial |
| `nom_solicitudes` | Solicitudes con folio, estado, plazo IMSS, documentos y sellos de quién y cuándo |
| `nom_calculos` | Cálculos de nómina por aprobar (versión, totales, aprobación, reemplazo) |
| `nom_calendario` | Fechas de cada periodo |
| `nom_parametros` | Jornada máxima y salario mínimo por vigencia (socio y admin agregan; no se reescriben) |
| `nom_dias_inhabiles` | Días inhábiles para el plazo IMSS (socio y admin) |
| `nom_cambios_propuestos` | Cambios del nominista pendientes de aprobación (aprobado / rechazado con motivo) |
| `nom_notificaciones` | Avisos internos de la campana (sólo personal de SISLA) |
| `nom_bitacora` | Quién hizo qué y cuándo |
| `nom_accesos` | Quién consultó o exportó el padrón |

Storage: bucket privado **`nomina`** con rutas `{empresa_id}/solicitudes/…`, `{empresa_id}/imss/…`, `{empresa_id}/calculos/…` y `{empresa_id}/documentos/…`.

El proyecto **no expone tablas automáticamente**: cada migración da sus `GRANT` explícitos y quita los privilegios por omisión (`DELETE`, `TRUNCATE`, etc.) a `anon`, `authenticated` y `service_role`.

## Edge Function `enviar-aprobacion` (desplegada)

`POST { calculo_id }` con la sesión de quien opera la empresa: pasa el cálculo a «pendiente de aprobación» y manda por Resend un correo a quienes pueden aprobar, con los totales y la liga `{NOM_APP_URL}/aprobaciones/{id}`. La aprobación se hace en el portal, con sesión. Secretos: `NOM_APP_URL` (puesto: `https://sisla-nomina.vercel.app`); para el correo, `RESEND_API_KEY` y `NOM_CORREO_REMITENTE` (**aún sin configurar**). Sin correo (o sin nadie que pueda aprobar) **no falla**: el cálculo queda pendiente y responde `{ correo: false, aviso }`, que la pantalla muestra.

## Edge Function `gestionar-usuario` (desplegada)

`POST { accion: "crear", correo, nombre, rol, modo: "invitacion" | "temporal" }` o `{ accion: "desactivar" | "reactivar", user_id }`, con la sesión de un socio o admin (`nom_es_config`) y la regla de roles. Secretos: `NOM_APP_URL` (la invitación regresa a `/restablecer`).

## Pantallas de operación

Inicio, Padrón (activos, histórico, vacaciones, bloque de empresa y avisos), Solicitudes (alta, baja con preaviso, cambio de salario, otras: borrador, envío, faltantes en el campo, confirmación de pago, cancelar), Bandeja y detalle (tomar, regresar con nota, subir documento → pendiente de pago, presentada ante el IMSS **con acuse**, cerrar —la baja **con carta firmada**—), Aprobaciones (SISLA **sube el cálculo** como borrador y lo **manda a aprobación**; el cliente aprueba o pide cambios) y Calendario (SISLA agrega periodos) **leen y escriben la base**. Los archivos van al bucket privado `nomina` y se descargan con signed URL de 60 s. El **modo demostración** (datos ficticios, nada se guarda) existe sólo en `npm run dev` con `VITE_MODO_DEMO="true"`.

## ⚠️ Empresa de prueba (DATO DE PRUEBA)

En `kngbofxkcmuobhdsghrj` existe **«EMPRESA DE PRUEBA, S.A. DE C.V.»** (RFC ficticio `EPR000101AA0`), cargada con un script local (no es migración) para revisar el portal: un registro patronal ficticio, nóminas «Quincenal Prueba» y «Semanal Prueba», 10 «Empleado Prueba 01…10» con RFC/CURP/NSS inventados y vacaciones, calendario de enero de 2027 y 3 solicitudes (preaviso de baja, otra recibida y cambio de salario en cálculo). **Se desactiva (`activa = false`) al cargar clientes reales**; nada se borra.

## Pendientes (no se construyen en esta etapa)

- Carga del reporte de Nominpaq y las reglas de «qué pisa qué».
- Reporte mensual de diferencias entre el portal y Nominpaq.
- Alertas de movimientos no soportados.
- Los dos cálculos (finiquito y nómina) con su nota de advertencia, y las fórmulas de la calculadora.
- Extracción automática de datos de la constancia de situación fiscal y de la tarjeta patronal.
- Campos definitivos del cambio de salario (marcados `TODO(Nóminas)`).
- Verificar los montos de salario mínimo cargados en `20261217120500_nom_parametros_iniciales.sql`: 2026 y 2027 (este último, anunciado por la CONASAMI el 7-dic-2026; confirmar contra la resolución publicada en el DOF antes de usar en producción). Capturar los días inhábiles.
- Configurar Resend (`RESEND_API_KEY`, `NOM_CORREO_REMITENTE`) y el inicio de sesión con Microsoft.
- Activar «Leaked password protection» en Supabase Auth (aviso de seguridad WARN).
- Avisos de rendimiento (nivel INFO) del proyecto: llaves foráneas sin índice e índices aún sin uso; revisarlos cuando haya datos reales.
