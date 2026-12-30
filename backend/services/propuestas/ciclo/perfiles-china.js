/**
 * China continental: dos requisitos de IATA a la Embajada de China en Uruguay y Migraciones de China. Una sola lectura
 * (china-exencion-visa), un perfil y una política por requisito.
 *
 *  embajada-cn-visa       visa. «¿Necesita visa?» para turismo con pasaporte ordinario uruguayo, con duración, vencimiento
 *                         y condiciones. Política embajada-china-cn-visa-uy@1.
 *  embajada-cn-pasaporte  validez_pasaporte. Las dos reglas oficiales, cada una con su autor: la embajada pide N meses al
 *                         pasaporte uruguayo y Migraciones, que cubra la estadía. Se publica la de la embajada como lo que
 *                         hay que cumplir, porque es la más exigente y la única dirigida a uruguayos.
 *                         Política embajada-china-cn-pasaporte-uy@1.
 *
 * Los meses de las dos descripciones salen del mismo hecho. Hong Kong y Macao no entran.
 */
const { crearPerfilProcedencia } = require('./perfil-procedencia');
const adaptador = require('../adaptadores/v2/china-exencion-visa');
const { URL_PAGINA } = require('../fuentes/china-exencion-visa');

const fechaCorta = f => String(f).split('-').reverse().join('/');
// Pura.
const descripcionCnVisa = h => `No necesita visa para viajar por turismo a China continental hasta ${h.estadia_dias_max} días con pasaporte común uruguayo. La exención rige hasta las 24:00 del ${fechaCorta(h.exencion_hasta)}. `
  + `Los ${h.estadia_dias_max} días se cuentan desde el día siguiente al ingreso y se puede ingresar más de una vez. `
  + `Condiciones de la Embajada de China en Uruguay: el pasaporte debe indicar nacionalidad uruguaya y tener al menos ${h.pasaporte_meses_min_segun_embajada} meses de validez. `
  + 'La misma exención cubre negocios, visitas a familiares o amigos, intercambios y tránsito, con el mismo máximo de días. No sirve para trabajar, estudiar ni hacer prensa. '
  + `Para esos motivos o para más de ${h.estadia_dias_max} días hay que tramitar la visa antes de viajar. Migraciones de China recomienda llevar pasajes, reservas de alojamiento o invitación que respalden el motivo del viaje, y decide el ingreso en la frontera.`;

const descripcionCnPasaporte = h => `Para entrar a China continental con la exención de visa, la Embajada de China en Uruguay pide que el pasaporte uruguayo tenga al menos ${h.pasaporte_meses_min_segun_embajada} meses de validez. `
  + 'Migraciones de China indica, para todos los extranjeros, que cubra como mínimo toda la estadía.';

const comun = {
  adaptador, destino: { codigo_iso: 'CN' },
  contexto_viajero: { nacionalidad: 'UY (indicada en el pasaporte)', documento: 'pasaporte ordinario', motivo: 'turismo', duracion: 'según la fuente (días)' }
};

const cnVisa = crearPerfilProcedencia({
  ...comun,
  nombre: 'embajada-cn-visa', politica: { nombre: 'embajada-china-cn-visa-uy', version: '1' },
  requisito: { tipo: 'visa', nombre: undefined },
  campo_evidencia: 'visa',
  canonico: h => ({ obligatorio: 'no', descripcion: descripcionCnVisa(h), fuente: URL_PAGINA })
});

const cnPasaporte = crearPerfilProcedencia({
  ...comun,
  nombre: 'embajada-cn-pasaporte', politica: { nombre: 'embajada-china-cn-pasaporte-uy', version: '1' },
  requisito: { tipo: 'validez_pasaporte', nombre: undefined },
  campo_evidencia: 'pasaporte',
  canonico: h => ({ obligatorio: 'si', descripcion: descripcionCnPasaporte(h), fuente: URL_PAGINA })
});

module.exports = { cnVisa, cnPasaporte, descripcionCnVisa, descripcionCnPasaporte };
