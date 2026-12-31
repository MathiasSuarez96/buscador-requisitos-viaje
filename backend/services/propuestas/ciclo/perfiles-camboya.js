/**
 * Camboya: visa y validez del pasaporte para turismo con pasaporte ordinario uruguayo. Una sola lectura (camboya-visa),
 * un perfil y una política por requisito. Mantienen lo que publica el alta (../altas/perfil-alta-camboya.js), que usa
 * estas mismas descripciones. No sirven mientras KH no esté en el catálogo.
 *
 * El arancel, la demora y el portal van en la descripción, no en `costo`, `plazo_antes_del_vuelo` o `link`: el ciclo no
 * renueva requisitos con esos campos.
 */
const { crearPerfilProcedencia } = require('./perfil-procedencia');
const adaptador = require('../adaptadores/v2/camboya-visa');
const { URL_PAGINA } = require('../fuentes/camboya-visa');

// Puras.
const descripcionKhVisa = h => 'Necesita visa para viajar por turismo a Camboya con pasaporte común uruguayo. Hay tres formas de obtenerla: '
  + `visa electrónica (e-Visa) en línea, en el portal oficial ${h.evisa_portal}; visa al llegar; o en una embajada de Camboya, que también la emite en formato electrónico. `
  + `Vigencia de la e-Visa de turismo: ${h.vigencia_meses} meses, y hay que ingresar antes de que venza. Estadía: hasta ${h.estadia_dias_max} días desde el ingreso. Es de una sola entrada: si sale de Camboya y quiere volver, necesita otra visa. `
  + `Se puede prorrogar una sola vez, por ${h.prorroga_dias} días, en Migraciones de Camboya y antes de que venza la estadía. `
  + `Trámite presencial en la embajada en Bangkok: arancel de USD ${h.embajada_bangkok_arancel_usd}, sin devolución, y al menos ${h.embajada_bangkok_demora_dias_habiles_min} días hábiles, que empiezan a contar cuando la embajada termina de revisar la solicitud y de cargarla en el sistema. `
  + 'Para el portal en línea, la visa al llegar y otras embajadas, el arancel y la demora no están confirmados: consultarlos antes de hacer el trámite. '
  + 'La e-Visa en línea sirve para ingresar solo por los aeropuertos de Phnom Penh (Techo), Siem Reap (Angkor) y Sihanoukville, y por tierra en Bavet (desde Vietnam) y Tropaeng Kreal (desde Laos); para otros puntos hay que tramitarla en una embajada. '
  + `La visa al llegar se tramita en esos tres aeropuertos, en ${h.al_llegar_pasos_desde_vietnam} pasos desde Vietnam, en Tropaeng Kreal y en el puerto de Phnom Penh, pero no en el puerto de Sihanoukville. `
  + 'Si va a volar sin visa aprobada, confirmar antes con la aerolínea que le permita embarcar. '
  + 'Los cruces terrestres entre Tailandia y Camboya están cerrados.';
const descripcionKhPasaporte = h => `El pasaporte debe tener al menos ${h.pasaporte_meses_min} meses de validez desde la fecha prevista de ingreso a Camboya, tanto con e-Visa como con visa al llegar o de una embajada.`;
const canonicoVisa = h => ({ obligatorio: 'si', descripcion: descripcionKhVisa(h), fuente: URL_PAGINA });
const canonicoPasaporte = h => ({ obligatorio: 'si', descripcion: descripcionKhPasaporte(h), fuente: URL_PAGINA });

const comun = {
  adaptador, destino: { codigo_iso: 'KH' },
  contexto_viajero: { nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo', duracion: 'según la fuente (días)' }
};

const khVisa = crearPerfilProcedencia({
  ...comun,
  nombre: 'camboya-visa', politica: { nombre: 'camboya-visa-uy', version: '1' },
  requisito: { tipo: 'visa', nombre: undefined },
  campo_evidencia: 'visa',
  canonico: canonicoVisa
});

const khPasaporte = crearPerfilProcedencia({
  ...comun,
  nombre: 'camboya-pasaporte', politica: { nombre: 'camboya-pasaporte-uy', version: '1' },
  requisito: { tipo: 'validez_pasaporte', nombre: undefined },
  campo_evidencia: 'pasaporte',
  canonico: canonicoPasaporte
});

module.exports = { khVisa, khPasaporte, canonicoVisa, canonicoPasaporte, descripcionKhVisa, descripcionKhPasaporte };
