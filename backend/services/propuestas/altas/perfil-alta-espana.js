/**
 * Perfil de ALTA de España (ES) desde el Reglamento (UE) 2018/1806 en EUR-Lex (misma fuente y misma
 * lectura que los perfiles eurlex-visa-* de AT, HR, FI, FR y PT).
 *
 * Por qué España: no está en el catálogo (28 destinos al 02/12/2026). Se prepara como operación
 * SEPARADA del lote de visa Schengen. No se activa sola: hace falta agregar ES a config/altas-destinos.json
 * y cargar la política alta-eurlex-espana@1, después de revisión y autorización.
 *
 * Ámbito: el reglamento obliga a los Estados miembros que aplican la política común de visados
 * (artículo 15: «directamente aplicable en los Estados miembros de conformidad con los Tratados»).
 * España es Estado miembro y aplica el acervo Schengen completo; no tiene la exclusión de Irlanda.
 * La fuente no nombra a España: el alcance sale de su condición de Estado miembro, no de una lectura.
 *
 * Qué publica el alta (contrato actual del Destino, los seis tipos del catálogo):
 *  - visa: CONFIRMADO solo con dos lecturas con los mismos hechos. Descripción = la del lote
 *    (descripcionVisaSchengen), fuente = ficha EUR-Lex, fecha_verificacion = día de la lectura.
 *  - formulario_digital, vacuna, validez_pasaporte, tasa_aeropuerto, documentacion_menor: esta fuente
 *    no los cubre → 'verificar', sin fuente ni fecha. Nunca se copian de otro país Schengen.
 *
 * Política automática: alta-eurlex-espana@1 (solo crea ES; no modifica destinos existentes).
 */
const adaptador = require('../adaptadores/v2/eurlex-reglamento-visados');
const { URL_PAGINA } = require('../fuentes/eurlex-reglamento-visados');
const { descripcionVisaSchengen } = require('../ciclo/perfiles-visa-schengen-eurlex');

const PENDIENTE = 'Pendiente de verificar con una fuente oficial para viajeros uruguayos. Todavía no hay un dato confirmado.';
const A_VERIFICAR = Object.freeze(['formulario_digital', 'vacuna', 'validez_pasaporte', 'tasa_aeropuerto', 'documentacion_menor']);

// Pura. Hechos confirmados → requisitos del destino nuevo (sin _id; los asigna el servicio).
// La fuente solo confirma la EXENCIÓN; si dijera otra cosa, el adaptador no da hechos (queda ambiguo).
function construirRequisitos(hechos, { hoy }) {
  if (hechos.visado_requerido !== 'no') throw new TypeError('perfil-alta-espana: los hechos no confirman la exención de visado.');
  const visa = { tipo: 'visa', obligatorio: 'no', descripcion: descripcionVisaSchengen(hechos), fuente: URL_PAGINA, fecha_verificacion: hoy, estado: 'confirmado' };
  return [visa, ...A_VERIFICAR.map(tipo => ({ tipo, obligatorio: 'verificar', descripcion: PENDIENTE, estado: 'verificar' }))];
}

module.exports = Object.freeze({
  nombre: 'eurlex-espana',
  version: '1',
  politica: Object.freeze({ nombre: 'alta-eurlex-espana', version: '1' }),
  adaptador,
  destino: Object.freeze({ codigo_iso: 'ES', pais: 'España' }),
  contexto_viajero: Object.freeze({ nacionalidad: 'UY', documento: 'no lo indica esta fuente', motivo: 'estancia corta', duracion: 'no superior a N días por período de P (artículo 4, apartado 1)' }),
  campo_evidencia: 'visa',
  requisitos_confirmables: Object.freeze(['visa']),
  requisitos_a_verificar: A_VERIFICAR,
  construirRequisitos
});
