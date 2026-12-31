/**
 * Perfil de ALTA de Camboya (KH): embajadas de Camboya en Bangkok y en Londres.
 *
 * KH no está en el catálogo (29 destinos al 30/12/2026). Figura en config/altas-destinos.json, pero sin la política
 * alta-camboya@1 cargada el alta solo informa: no escribe.
 *
 * Qué publica el alta:
 *  - visa y validez_pasaporte: CONFIRMADOS solo con dos lecturas con los mismos hechos. Las descripciones son las de los
 *    perfiles de mantenimiento (../ciclo/perfiles-camboya.js).
 *  - formulario_digital y vacuna: 'verificar', con lo que se sabe y la fecha de esa revisión manual. Esta lectura NO los
 *    respalda; por eso no llevan fuente ni fecha de verificación. Fuentes en docs/camboya-visa.md.
 *  - tasa_aeropuerto, documentacion_menor: 'verificar', sin dato.
 *
 * Política automática: alta-camboya@1 (solo crea KH; no modifica destinos existentes).
 */
const adaptador = require('../adaptadores/v2/camboya-visa');
const { canonicoVisa, canonicoPasaporte } = require('../ciclo/perfiles-camboya');

const PENDIENTE = 'Pendiente de verificar con una fuente oficial para viajeros uruguayos. Todavía no hay un dato confirmado.';
// Revisión manual del 30/12/2026.
const A_VERIFICAR = Object.freeze({
  formulario_digital: 'Pendiente de verificar para ingresos por tierra o por agua. Si llega en avión es obligatoria: es la Cambodia e-Arrival, una declaración de migraciones, aduana y salud. '
    + 'La completan todos los viajeros, aunque ya tengan visa, dentro de los 7 días previos a la llegada. Es gratis. Se hace en https://arrival.gov.kh o en la aplicación oficial Cambodia e-Arrival; guardar el código QR para mostrarlo al llegar. '
    + 'No es una visa ni la reemplaza. Hay sitios que imitan al oficial. '
    + 'Migraciones de Camboya pide que la completen todos los viajeros, pero solo se confirmó su puesta en marcha en los aeropuertos (consulta del 30/12/2026).',
  vacuna: 'Pendiente de verificar con una fuente camboyana vigente. Según la lista de la OMS de noviembre de 2022, revisada en enero de 2023, Camboya pide certificado de fiebre amarilla desde 1 año de edad a quienes llegan de un país con riesgo, '
    + 'y también si pasaron más de 12 horas en tránsito en un aeropuerto de uno de esos países. Uruguay no figura como país con riesgo. En la región sí figuran Brasil, Paraguay, Bolivia, Perú, Colombia, Ecuador, Venezuela, Panamá y las provincias argentinas de Misiones y Corrientes. '
    + 'Revisar el itinerario y las escalas, y confirmar antes de viajar.',
  tasa_aeropuerto: PENDIENTE,
  documentacion_menor: PENDIENTE
});

// Pura. Hechos confirmados → requisitos del destino nuevo (sin _id; los asigna el servicio).
function construirRequisitos(hechos, { hoy }) {
  if (hechos.visa_requerida !== 'si') throw new TypeError('perfil-alta-camboya: los hechos no confirman que se necesita visa.');
  const confirmado = (tipo, canonico) => ({ tipo, ...canonico(hechos), fecha_verificacion: hoy, estado: 'confirmado' });
  return [confirmado('visa', canonicoVisa), confirmado('validez_pasaporte', canonicoPasaporte),
    ...Object.entries(A_VERIFICAR).map(([tipo, descripcion]) => ({ tipo, obligatorio: 'verificar', descripcion, estado: 'verificar' }))];
}

module.exports = Object.freeze({
  nombre: 'camboya-visa',
  version: '1',
  politica: Object.freeze({ nombre: 'alta-camboya', version: '1' }),
  adaptador,
  destino: Object.freeze({ codigo_iso: 'KH', pais: 'Camboya' }),
  contexto_viajero: Object.freeze({ nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo', duracion: 'según la fuente (días)' }),
  campo_evidencia: 'visa',
  requisitos_confirmables: Object.freeze(['visa', 'validez_pasaporte']),
  requisitos_a_verificar: Object.freeze(Object.keys(A_VERIFICAR)),
  construirRequisitos
});
