/**
 * Perfil de ALTA de Vietnam (VN): Autoridad Nacional de Turismo y Departamento de Inmigración de Vietnam.
 *
 * VN no está en el catálogo (28 destinos al 30/12/2026). No se activa solo: hace falta agregar VN a
 * config/altas-destinos.json y cargar la política alta-vietnam@1, después de revisión y autorización.
 *
 * Qué publica el alta:
 *  - visa y validez_pasaporte: CONFIRMADOS solo con dos lecturas con los mismos hechos. Las descripciones son las de los
 *    perfiles de mantenimiento (../ciclo/perfiles-vietnam.js).
 *  - formulario_digital y vacuna: 'verificar', con lo que se sabe y la fecha de esa revisión manual. Esta lectura NO los
 *    respalda; por eso no llevan fuente ni fecha de verificación. Fuentes en docs/vietnam-visa.md.
 *  - tasa_aeropuerto, documentacion_menor: 'verificar', sin dato.
 *
 * Política automática: alta-vietnam@1 (solo crea VN; no modifica destinos existentes).
 */
const adaptador = require('../adaptadores/v2/vietnam-evisa');
const { canonicoVisa, canonicoPasaporte } = require('../ciclo/perfiles-vietnam');

const PENDIENTE = 'Pendiente de verificar con una fuente oficial para viajeros uruguayos. Todavía no hay un dato confirmado.';
// Revisión manual del 30/12/2026.
const A_VERIFICAR = Object.freeze({
  formulario_digital: 'Pendiente de verificar si es obligatoria. Migraciones de Vietnam tiene una declaración previa a la llegada, en línea: https://prearrival.immigration.gov.vn. '
    + 'Según un aviso oficial de Vietnam del 30/09/2026, es un plan piloto voluntario en los aeropuertos Tan Son Nhat (Ciudad Ho Chi Minh), Noi Bai (Hanói), Da Nang, Cam Ranh y Phu Quoc. '
    + 'Vietnam Airlines, en cambio, la exige en los cuatro primeros (consulta del 30/12/2026). Si llega por uno de los cinco, conviene completarla dentro de los 3 días previos al ingreso y llevar el código QR. '
    + 'Hay sitios falsos que cobran: usar solo el enlace oficial. No reemplaza la visa.',
  vacuna: 'Pendiente de verificar. Vietnam no figura entre los países que piden certificado de fiebre amarilla en la lista de la OMS de noviembre de 2022, revisada en enero de 2023; falta confirmarlo con una fuente vietnamita vigente. '
    + 'Vietnam puede pedir una declaración de salud ante un brote: su Ministerio de Salud aclaró el 01/07/2026 que no es una exigencia permanente para todos los viajeros. Confirmar antes de viajar.',
  tasa_aeropuerto: PENDIENTE,
  documentacion_menor: PENDIENTE
});

// Pura. Hechos confirmados → requisitos del destino nuevo (sin _id; los asigna el servicio).
function construirRequisitos(hechos, { hoy }) {
  if (hechos.visa_requerida !== 'si') throw new TypeError('perfil-alta-vietnam: los hechos no confirman que se necesita visa.');
  const confirmado = (tipo, canonico) => ({ tipo, ...canonico(hechos), fecha_verificacion: hoy, estado: 'confirmado' });
  return [confirmado('visa', canonicoVisa), confirmado('validez_pasaporte', canonicoPasaporte),
    ...Object.entries(A_VERIFICAR).map(([tipo, descripcion]) => ({ tipo, obligatorio: 'verificar', descripcion, estado: 'verificar' }))];
}

module.exports = Object.freeze({
  nombre: 'vietnam-evisa',
  version: '1',
  politica: Object.freeze({ nombre: 'alta-vietnam', version: '1' }),
  adaptador,
  destino: Object.freeze({ codigo_iso: 'VN', pais: 'Vietnam' }),
  contexto_viajero: Object.freeze({ nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo', duracion: 'según la fuente (días)' }),
  campo_evidencia: 'visa',
  requisitos_confirmables: Object.freeze(['visa', 'validez_pasaporte']),
  requisitos_a_verificar: Object.freeze(Object.keys(A_VERIFICAR)),
  construirRequisitos
});
