-- Nómina · Etapa 1 (6/6): parámetros iniciales para las validaciones del alta (sección 9).
-- Después los mantiene un socio en Configuración → Parámetros (nueva fila con su vigente_desde; nunca se
-- reescribe la historia).

-- Jornada máxima semanal (reforma de jornada, DOF 1 de mayo de 2026): 48 h hasta 2026, 46 en 2027,
-- 44 en 2028, 42 en 2029 y 40 desde 2030.
INSERT INTO public.nom_parametros (anio, vigente_desde, clave, valor) VALUES
  (2026, '2026-01-01', 'jornada_maxima_semanal', '48'),
  (2027, '2027-01-01', 'jornada_maxima_semanal', '46'),
  (2028, '2028-01-01', 'jornada_maxima_semanal', '44'),
  (2029, '2029-01-01', 'jornada_maxima_semanal', '42'),
  (2030, '2030-01-01', 'jornada_maxima_semanal', '40');

-- Salario mínimo diario por zona. ⚠ VERIFICAR el de 2026 contra la resolución de la CONASAMI publicada en el DOF.
INSERT INTO public.nom_parametros (anio, vigente_desde, clave, valor) VALUES
  (2026, '2026-01-01', 'salario_minimo', '{"general": 315.04, "frontera_norte": 440.87}');
-- Montos anunciados por la CONASAMI el 7-dic-2026; confirmar contra la resolución publicada en el DOF antes
-- de usar en producción.
INSERT INTO public.nom_parametros (anio, vigente_desde, clave, valor) VALUES
  (2027, '2027-01-01', 'salario_minimo', '{"general": 348.12, "frontera_norte": 462.91}');

-- Días inhábiles para el plazo IMSS (además de sábados y domingos): los captura un socio en
-- Configuración → Parámetros. Se deja vacío a propósito: el calendario de días inhábiles del IMSS se
-- confirma cada año.
