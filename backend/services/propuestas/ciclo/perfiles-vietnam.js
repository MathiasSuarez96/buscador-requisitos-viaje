/**
 * Vietnam: visa y validez del pasaporte para turismo con pasaporte ordinario uruguayo. Una sola lectura (vietnam-evisa),
 * un perfil y una política por requisito. Mantienen lo que publica el alta (../altas/perfil-alta-vietnam.js), que usa
 * estas mismas descripciones. No sirven mientras VN no esté en el catálogo.
 *
 * El arancel, la demora y el portal van en la descripción, no en `costo`, `plazo_antes_del_vuelo` o `link`: el ciclo no
 * renueva requisitos con esos campos.
 */
const { crearPerfilProcedencia } = require('./perfil-procedencia');
const adaptador = require('../adaptadores/v2/vietnam-evisa');
const { URL_PAGINA } = require('../fuentes/vietnam-evisa');

// Puras.
const descripcionVnVisa = h => 'Necesita visa para viajar por turismo a Vietnam con pasaporte común uruguayo. Puede pedir la visa electrónica (e-Visa) antes de viajar, estando fuera de Vietnam, '
  + `en el portal oficial ${h.evisa_portal}. Vigencia: hasta ${h.evisa_vigencia_dias_max} días. Arancel oficial: USD ${h.evisa_una_entrada_usd} para una sola entrada o USD ${h.evisa_multiple_usd} para entradas múltiples. `
  + 'Si va a salir de Vietnam y volver a entrar, necesita la de entradas múltiples. El pago es electrónico y no se devuelve si rechazan la solicitud. '
  + `Demora informada: ${h.evisa_demora_dias_habiles_min} a ${h.evisa_demora_dias_habiles_max} días hábiles. La demora del trámite no cuenta como parte de la vigencia: la estadía tiene que quedar dentro de las fechas que figuran en la e-Visa. `
  + `Se ingresa por el punto que indica la e-Visa, que tiene que coincidir con el viaje; hay ${h.evisa_puntos_ingreso} puntos habilitados para entrar y salir. `
  + `Excepción: no necesita visa para estar hasta ${h.phu_quoc_dias_max} días solo en la isla de Phu Quoc si llega a su aeropuerto en vuelo directo desde el exterior o con conexión por la zona de tránsito internacional de un aeropuerto vietnamita. Para ir al resto del país necesita visa.`;
const descripcionVnPasaporte = h => `El pasaporte debe tener al menos ${h.pasaporte_meses_min} meses de validez desde la fecha de ingreso a Vietnam y ${h.pasaporte_paginas_min} páginas en blanco para los sellos.`;
const canonicoVisa = h => ({ obligatorio: 'si', descripcion: descripcionVnVisa(h), fuente: URL_PAGINA });
const canonicoPasaporte = h => ({ obligatorio: 'si', descripcion: descripcionVnPasaporte(h), fuente: URL_PAGINA });

const comun = {
  adaptador, destino: { codigo_iso: 'VN' },
  contexto_viajero: { nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo', duracion: 'según la fuente (días)' }
};

const vnVisa = crearPerfilProcedencia({
  ...comun,
  nombre: 'vietnam-visa', politica: { nombre: 'vietnam-evisa-visa-uy', version: '1' },
  requisito: { tipo: 'visa', nombre: undefined },
  campo_evidencia: 'visa',
  canonico: canonicoVisa
});

const vnPasaporte = crearPerfilProcedencia({
  ...comun,
  nombre: 'vietnam-pasaporte', politica: { nombre: 'vietnam-evisa-pasaporte-uy', version: '1' },
  requisito: { tipo: 'validez_pasaporte', nombre: undefined },
  campo_evidencia: 'pasaporte',
  canonico: canonicoPasaporte
});

module.exports = { vnVisa, vnPasaporte, canonicoVisa, canonicoPasaporte, descripcionVnVisa, descripcionVnPasaporte };
