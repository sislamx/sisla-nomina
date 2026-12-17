# Portal de Nóminas SISLA — Fase 1: Solicitudes

> Especificación funcional para construir el portal. Escrita para quien lo desarrolle.
> Espejo del portal de Facturación en diseño, imagen y funcionamiento.
>
> Elaboró: Diego Sánchez Isla · 17 de diciembre de 2026 · Borrador 1.0
> Confidencial — Uso interno

---

## 1. Por qué

Las solicitudes de nómina llegan hoy por WhatsApp, incompletas y en desorden. Cada una genera varias idas y vueltas que consumen tiempo del socio, del gerente y del nominista, en un servicio que además no está bien cobrado.

El caso que originó esta especificación (baja en Pingoli, 15–16 de diciembre de 2026) tomó siete intercambios y dos recálculos completos del finiquito. Ninguno por un error de cálculo: todos por datos que no se pidieron de entrada.

| # | Lo que pasó | Campo que lo evita |
|---|---|---|
| 1 | La solicitud llegó con nombre y dos fechas | Formulario con campos obligatorios |
| 2 | El sistema no aceptó la fecha; la persona no estaba de alta | ¿Es uno de estos empleados? |
| 3 | No venía el sueldo | Sueldo y periodicidad obligatorios |
| 4 | Horas después, el sueldo había subido | ¿Es este el sueldo que recibe? |
| 5 | Faltó el nombre completo | Nombre completo obligatorio |
| 6 | Tres horas después aparecieron días y propinas | Conceptos pendientes, sí o no |
| 7 | Hubo que explicar el criterio de cálculo por chat | Memoria de cálculo en el documento |

**Objetivo de la fase 1:** que la solicitud llegue completa a la primera y que el cliente deje de usar WhatsApp para pedir altas y bajas.

---

## 2. Alcance

**Entra:** solicitud de alta · preaviso y solicitud de baja · consulta de empresa y padrón de empleados · registro y saldo de vacaciones · seguimiento de solicitudes · bandeja de SISLA.

**No entra (fase 2):** cálculo del finiquito dentro del portal · generación automática de cartas · incidencias del periodo (faltas, horas extra, permisos, descuentos) · recibos para el empleado · reloj checador.

**Principio de diseño:** el portal nunca pregunta si un trabajador está dado de alta. Pregunta cifras y fechas. La diferencia entre lo registrado y lo informado es un resultado del sistema, no una declaración del cliente.

---

## 3. Origen y sincronización de los datos

No hay conexión en vivo con Nominpaq. La información se mueve por archivo, en los momentos que se describen abajo.

### 3.1 Alta de la empresa

La captura SISLA, no el cliente. Se valida contra dos documentos: la Tarjeta de Identificación Patronal y la constancia de situación fiscal de la empresa. Con eso quedan los datos básicos.

> **Por definir:** qué documento se podría subir para que los datos se extraigan solos y se eliminen los errores de captura manual.

### 3.2 Carga inicial del padrón

Se descarga de Nominpaq un reporte completo y se carga al portal, de modo que la empresa arranque con toda su historia, no sólo con los activos de hoy.

### 3.3 Empleados que no vienen de Nominpaq

El reporte de Nominpaq sólo trae a los registrados. Los que no lo están nunca aparecerán ahí, y son precisamente los que generan los finiquitos complicados.

No se capturan por separado: cuando el cliente solicita una baja de alguien que no está en la lista, al cerrarse esa solicitud la persona queda en el histórico del padrón. El propio flujo lo va poblando. Unos registros traen número de empleado de Nominpaq y otros no; no existe ninguna otra marca que los distinga.

### 3.4 Qué pisa qué

| Dato | Lo carga Nominpaq | Lo sobrescribe la carga |
|---|---|---|
| Sueldos registrados, fechas de alta, número de empleado, cálculos | Sí | Sí |
| Vacaciones registradas por el cliente | No | **Nunca** |
| Preavisos, solicitudes, sueldos informados por el cliente | No | **Nunca** |

La carga mensual **no modifica las vacaciones del portal**. Cuando hay diferencia, la señala para que la corrección se haga en Nominpaq. El portal es la referencia; Nominpaq se alinea a él.

### 3.5 Reporte mensual de diferencias

Cada mes el portal genera un reporte para el contador encargado con **sólo lo que no cuadra** entre el portal y Nominpaq: vacaciones registradas por el cliente que no están capturadas, altas y bajas tramitadas sin solicitud en el portal, sueldos que no coinciden. El formato exacto se resuelve en desarrollo, con el criterio de que sea corto y accionable: un reporte de tres renglones se revisa, uno de seiscientos no lo abre nadie.

### 3.6 Alertas

- **Movimiento en Nominpaq sin respaldo en el portal** (un alta, una baja o un cambio de sueldo que nadie solicitó ahí): alerta urgente, a revisar con el encargado. Es el control interno del modelo.
- **Validación periódica:** se descarga de Nominpaq un documento de situación actual y se contrasta con el padrón del portal, para confirmar que siguen cuadrando. La mecánica se define en desarrollo.

---

## 4. Pantallas del cliente

### 4.1 Mi empresa y mis empleados

Una sola pantalla. El bloque de empresa va arriba, plegado por omisión; el padrón ocupa el resto, porque es lo que se usa a diario.

**Bloque de empresa** (consulta, plegado)

| Elemento | Contenido |
|---|---|
| Datos patronales | Registro patronal con su prima de riesgo, razón social, RFC, domicilio ante el IMSS |
| Contacto del buzón IMSS | Quién está registrado como contacto |
| Vigencias | Qué vence y cuándo, con semáforo |
| Documentos | Tarjeta patronal, constancias y acuses, para descargar |
| Avisos | Banner de la reforma de jornada, con liga al decreto y al memorándum de SISLA |

> **Las credenciales de acceso no se muestran.** CIEC, e.firma y accesos a portales se quedan sólo del lado de SISLA, para que el cliente no haga movimientos por su cuenta.

**Padrón — activos**

| Elemento | Contenido |
|---|---|
| Por persona | Nombre, puesto, desde cuándo, sueldo y periodicidad. Sin datos personales de más |
| Vacaciones | Días que le corresponden por antigüedad, tomados y saldo. Editable para registrar nuevas |
| Acciones | Avisar una baja desde el renglón; botón de solicitar un alta arriba del padrón |

El saldo visible es deliberado: nadie llena un reporte de vacaciones, pero todos corrigen un número que les parece mal. Es la forma de cerrar la diferencia entre lo que trae Nominpaq y la realidad, que hoy aparece hasta el finiquito.

**Padrón — histórico**

Quienes ya salieron, con fecha y motivo de la baja, el acuse del IMSS y la carta firmada. Resuelve la pregunta de "¿dónde quedó la baja de X?" sin que llegue a SISLA.

### 4.2 Mis solicitudes

Folio, estado de cada solicitud, qué falta si está detenida, y los documentos resueltos para descargar. Sin esta pantalla el cliente vuelve a preguntar por WhatsApp y no se gana nada.

---

## 5. Flujo de la baja

El aviso a SISLA y el aviso al IMSS son dos cosas distintas, con dos relojes distintos.

1. **Preaviso.** El cliente registra que viene una baja: quién y cuál fue el último día. No dispara nada ante la autoridad. Sirve para que SISLA agende y no reciba la solicitud a las dos de la tarde para el mismo día. Desde aquí corre un contador visible de días transcurridos y cuotas acumuladas.
2. **Solicitud completa.** El formulario de la sección 6, precargado con lo del preaviso.
3. **Cálculo y documento.** Fuera del portal en esta fase.
4. **Confirmación de pago.** El cliente marca que pagó. **Requisito, no cortesía.**
5. **Aviso al IMSS.** SISLA lo presenta sólo después del paso 4.

El preaviso se puede cancelar mientras no se haya presentado el aviso al IMSS, sin consecuencia. Un reingreso posterior queda registrado con folio y fecha, para poder cobrarlo.

---

## 6. Formulario de solicitud de baja

### Bloque 1 — Quién

| Campo | Regla | Obligatorio |
|---|---|---|
| Empleado | Lista de los que lleva SISLA, más la opción "no está en la lista" | Sí |
| Nombre, inicio, sueldo, periodicidad | Se autorrellenan si lo eligió de la lista; si no, los captura | Sí |
| El sueldo capturado es | Neto o bruto. Sólo aparece cuando no está en la lista | Sí |

Leyenda junto al nombre: así saldrá en los documentos; verificar contra una identificación oficial, o la carta pierde validez.

### Bloque 2 — Lo que recibe hoy

| Campo | Regla | Obligatorio |
|---|---|---|
| Confirmación del sueldo | Se muestra el monto y se pregunta si es lo que recibe. No avanza sin respuesta | Sí |
| Monto total y desde cuándo | Sólo si contestó que no | Si aplica |

Esta pregunta cubre dos casos sin nombrar ninguno: el aumento que no nos avisaron y el complemento que se paga aparte. Con la respuesta, el sistema ya tiene lo necesario para los dos cálculos.

### Bloque 3 — La baja

| Campo | Regla | Obligatorio |
|---|---|---|
| Último día de trabajo | No anterior al inicio. Si pasaron más de cinco días hábiles, avisa que el plazo corrió | Sí |
| Motivo | Ver textos de la sección 8 | Sí |
| Observaciones | Obligatorias en todo motivo que no sea renuncia | Según motivo |

### Bloque 4 — Lo que se le debe

Cada concepto con sí o no explícito, sin valor por omisión.

| Campo | Regla |
|---|---|
| Días de sueldo pendientes | Sí o no, y cuántos |
| Propinas | Sí o no, y el monto |
| Horas extra, comisiones o bonos | Sí o no, y el detalle |
| Reembolsos pendientes | Sí o no, y el monto |
| Adeudos a favor de la empresa | Sí o no, y el monto |
| Vacaciones tomadas | Se muestra el saldo que lleva el portal y se pide confirmar o corregir |

### Bloque 5 — Cierre

| Campo | Regla | Obligatorio |
|---|---|---|
| Para cuándo se necesita | Fecha en que lo quiere firmado | Sí |

No se pide carta de renuncia ni identificación: de todos modos se firma otra carta con el cálculo, y pedir la identificación añade fricción sin resolver nada.

---

## 7. Formulario de solicitud de alta

Versión corta. El expediente (identificación, comprobante de domicilio, acta, currículum, contrato) se queda con el cliente; SISLA sólo necesita lo que se captura para el registro.

| Bloque | Campo | Regla |
|---|---|---|
| Quién | Nombre completo | Misma leyenda que en la baja |
| | Número de seguro social | Once dígitos, o marcar que no tiene para tramitarlo |
| | Constancia de situación fiscal | Se adjunta. De ahí salen RFC y CURP. Debe incluir el régimen de sueldos y salarios |
| | Domicilio | Texto libre |
| El puesto | Primer día de trabajo | Dispara el plazo de cinco días hábiles |
| | Puesto | Texto libre |
| | Jornada y horario | Ver sección 9 |
| El sueldo | Sueldo por periodo y periodicidad | Semanal, catorcenal, quincenal o mensual |
| | El monto indicado es | Neto o bruto. Si es neto, avisar que se registrará el bruto equivalente |
| | Prestaciones | Las de ley por omisión; casilla para indicar superiores, con detalle |
| Descuentos | INFONAVIT, FONACOT, pensión | Sí o no en cada uno; si marca alguno, SISLA pide el detalle aparte |

---

## 8. Textos de ayuda — motivos de baja

Se despliegan al pulsar el icono de información junto al campo.

| Motivo | Texto | Frecuencia |
|---|---|---|
| Renuncia | La persona decide irse por su voluntad. | La más común |
| Despido injustificado | La empresa decide terminar la relación. Es el caso de casi todos los despidos, incluso cuando hay un motivo de por medio como bajo desempeño. | Común |
| Terminación de contrato | El contrato por tiempo u obra determinada llegó a su fin. No aplica si el contrato es por tiempo indeterminado. | Común |
| Abandono | Más de tres faltas en treinta días, sin permiso ni causa justificada. Requiere aviso por escrito y evidencia. Antes de elegirlo, hay que hablarlo con nosotros. | Poco común |
| Rescisión justificada | Sólo para las causas graves que marca la ley, con pruebas y aviso por escrito a la persona. Bajo rendimiento o no hacer bien el trabajo no entran aquí. | Rara vez |

El abandono es, en estricto sentido, una de las causas de rescisión justificada. Se presentan separados porque el cliente los piensa distinto, pero ambos llevan a la misma advertencia.

---

## 9. Jornada y validaciones

**Base precargada:** lunes a viernes de 9:00 a 18:00, con una hora de comida incluida, que debe quedar indicada en pantalla. Son 40 horas y cumplen el máximo de hoy y el de 2030.

**Modificable**, con estas reglas:

- Si el horario capturado rebasa el máximo semanal del año en curso, **no deja continuar** hasta corregirlo. El máximo se parametriza: 48 horas hasta 2026, 46 en 2027, 44 en 2028, 42 en 2029, 40 desde 2030.
- Si el salario diario resultante queda por debajo del mínimo vigente, **no deja continuar**. El mínimo se parametriza y se actualiza cada año.
- Si marcan domingo como día laborado, **aviso informativo** sobre la prima dominical, sin bloquear.
- No se pactan horas extra por adelantado. El tiempo extraordinario se mide contra la jornada pactada de cada trabajador, no contra el máximo legal: quien tiene 40 horas pactadas y trabaja 41 generó una hora extra aunque el tope del año sean 46.

---

## 10. Estados de una solicitud

| Estado | Cuándo |
|---|---|
| Preavisada | Sólo para bajas. El cliente avisó, la solicitud completa no llega |
| Recibida | Solicitud completa enviada |
| Falta información | SISLA la regresó con nota; el cliente ve qué falta |
| En cálculo | Asignada y en proceso |
| Pendiente de pago | Documento entregado, esperando la confirmación del cliente |
| Presentada ante el IMSS | Aviso tramitado |
| Cerrada | Con acuse y documentos en el histórico |
| Cancelada | El cliente echó atrás el preaviso o la solicitud antes de que se presentara nada |

---

## 11. Comportamiento general

- No se envía incompleto. Lo que falte se marca en el campo, no en un mensaje al final.
- Se guarda como borrador cuantas veces quiera; el botón de enviar se habilita sólo cuando está completo.
- Ya enviada, el cliente no la edita. Si falta algo, SISLA la regresa con nota y él lo ve en Mis solicitudes.
- Toda solicitud toma folio y queda como evidencia de lo que el cliente pidió y cuándo.

---

## 12. Lado de SISLA

### 12.1 Bandeja

Idea a modelar en desarrollo, según lo que la plataforma permita:

- La bandeja se organiza por empresa, y cada empresa está asociada a su contador.
- El contador ve las empresas que tiene asignadas; los socios ven todas.
- La asignación vive en un módulo de administración donde se ligan empresas, usuarios y permisos.

Desde la bandeja: tomar la solicitud, pedir información faltante, subir el documento del cálculo, registrar la confirmación de pago y marcar el aviso al IMSS como presentado.

### 12.2 Lo que dispara una solicitud al llegar

1. Folio y asignación al encargado del cliente.
2. Reloj de cinco días hábiles. Si ya venció, entra marcada como extemporánea.
3. **El motivo decide el documento:** renuncia y terminación de contrato dan finiquito; despido injustificado da liquidación con indemnización.
4. **El motivo decide la prima de antigüedad:** en renuncia sólo procede con quince años o más de servicio; en despido siempre. Topada conforme a ley.
5. **Si hay diferencia** entre lo registrado y lo informado por el cliente: se generan los dos cálculos y la nota de advertencia, sin que nadie tenga que acordarse de pedirla.

### 12.3 Los dos cálculos

Estructura que ya se usa a mano en los archivos de Pingoli, y que el sistema debe reproducir:

| Dato | Cálculo por nómina | Cálculo complementario |
|---|---|---|
| Fecha de ingreso | La registrada | La real informada |
| Salario diario | El registrado | El total informado |
| Propinas y conceptos por fuera | No aparecen | Renglón propio |
| Resultado | Lo que se paga por nómina | El total menos el anterior |

La nota de advertencia al cliente, con la contingencia estimada y acuse de recibido, es lo que coloca a SISLA del lado correcto del artículo 89 del CFF, que prevé expresamente que no se incurre en la sanción cuando se hace constar por escrito que el criterio puede ser contrario al de la autoridad.

---

## 13. Fundamento legal

- **Art. 15, fr. I LSS** — plazo no mayor de cinco días hábiles para comunicar altas, bajas y modificaciones de salario.
- **Art. 57 RACERF** — el aviso de baja presentado en tiempo surte efectos en la fecha señalada por el patrón; presentado fuera de plazo, surte efectos al día siguiente de su recepción por el Instituto, de modo que se siguen causando cuotas por los días intermedios.
- **Art. 28 LSS** — el salario base de cotización no puede ser inferior al salario mínimo.
- **Art. 304-B LSS** — multas por avisos extemporáneos.
- **Art. 47 LFT** — causas de rescisión sin responsabilidad para el patrón; la fracción X cubre más de tres faltas en treinta días.
- **Arts. 162 y 486 LFT** — prima de antigüedad: doce días por año, con tope de dos veces el salario mínimo; en separación voluntaria sólo con quince años o más de servicio.
- **Art. 89 LFT** — las indemnizaciones se calculan con el último salario diario; si es variable, con el promedio de los últimos treinta días efectivamente trabajados.
- **Arts. 76, 80 y 87 LFT** — vacaciones por antigüedad, prima vacacional del 25% y aguinaldo de quince días.
- **Art. 132, fr. XXXIV LFT** — registro electrónico de jornada, adicionado por el decreto del DOF del 1 de mayo de 2026.
- **Art. 93, fr. XIV LISR** — exenciones de aguinaldo y prima vacacional, que deben calcularse y resultar en cero cuando proceda, nunca asumirse en cero.

---

## 14. Pendientes por definir para el desarrollo

| Tema | Qué falta |
|---|---|
| Acceso del cliente | Confirmar si se reutiliza el acceso del portal de Facturación. Si es el mismo, el padrón de clientes y usuarios no se vuelve a construir |
| Extracción automática del alta de empresa | Qué documento se sube para que los datos salgan solos y se eviten errores de captura |
| Formato del reporte mensual de diferencias | Se resuelve en desarrollo, con el criterio de corto y accionable |
| Validación contra Nominpaq | Cada cuándo se descarga el documento de situación actual y cómo se contrasta |
| Modelo de permisos y módulo de administración | Cómo se ligan empresas, contadores y socios |
| Compromiso de tiempos de entrega | Cuántas horas desde que la solicitud llega completa, y cómo cambia si el preaviso fue tardío |
| Usuarios autorizados por empresa | Normalmente el socio, el director administrativo o el gerente. Formalizar nombre y correo, con acuse a ambos |
| Honorario del servicio | Por definir cliente por cliente. El cotizador ya tiene la regla de nómina |
| Calendario del registro electrónico de jornada | Las disposiciones de la STPS se publicaron en el DOF el 16 de diciembre de 2026. El escalonamiento reportado por prensa es: 251 o más trabajadores el 1 de mayo de 2027; de 51 a 250 el 1 de enero de 2029; de 11 a 50 el 1 de enero de 2030; de 1 a 10 exentas. **Confirmar contra el texto del DOF antes de comunicarlo a clientes.** Ningún cliente actual de SISLA alcanza el primer umbral |

---

## 15. Fase 2 — lo que sigue

Cálculo del finiquito dentro del portal, con memoria de cálculo impresa en el documento y validaciones contra Nominpaq, para que la revisión del gerente sea por excepción y no un rehacer completo. Tabla de vacaciones por antigüedad en lugar del factor fijo de doce días. Cálculo real del ISR. Generación automática de cartas y envío al cliente, igual que en el portal de Facturación. Después, las incidencias del periodo.

---

_SISLA · ADMINISTRACION/Sistemas/Plataforma Nóminas · Confidencial — Uso interno_
