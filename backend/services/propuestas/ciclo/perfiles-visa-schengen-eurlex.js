/**
 * Lote visa Schengen (EUR-Lex): el requisito `visa` de los cinco destinos Schengen del catálogo que
 * todavía citan IATA (AT, HR, FI, FR, PT). Hoy dicen «No requiere visa. 90 días dentro de cualquier
 * período de 180 días en el Espacio Schengen. Requiere pasaje de regreso/continuación.»
 *
 * Fuente: Reglamento (UE) 2018/1806, versión consolidada vigente en EUR-Lex
 * (eurlex-reglamento-visados.js). Uruguay figura en el Anexo II, la lista de países cuyos nacionales
 * están exentos de visado para cruzar las fronteras exteriores de los Estados miembros en estancias
 * cortas. Es la misma norma para los cinco destinos: un solo adaptador, una sola política.
 * DE (Auswärtiges Amt) e IT (Embajada en Montevideo) ya tienen fuente oficial propia y no cambian.
 *
 * Cada perfil migra la PROCEDENCIA (perfil-procedencia.js): `obligatorio` sigue en "no"; cambian
 * descripción (redacción propia) y fuente. Se retira «Requiere pasaje de regreso/continuación»: el
 * Anexo II no lo dice. No se declara falso: deja de publicarse.
 * La descripción repite el contexto de la fuente: nacionales de Uruguay, estancias «inferiores a N días
 * por período de P días» (redacción del título del anexo). No menciona documento ni motivo, porque el
 * anexo no los dice. El artículo 6 permite excepciones nacionales, por ejemplo para actividades
 * remuneradas: por eso remite a la fuente para trabajar.
 *
 * Política única eurlex-reglamento-visados-uy@1 para los cinco: no habilita ningún otro requisito ni destino.
 */
const { crearPerfilProcedencia } = require('./perfil-procedencia');
const adaptador = require('../adaptadores/v2/eurlex-reglamento-visados');
const { URL_PAGINA } = require('../fuentes/eurlex-reglamento-visados');

const DESTINOS = Object.freeze(['AT', 'HR', 'FI', 'FR', 'PT']);

// Pura. Descripción canónica (también la usan las pruebas).
const descripcionVisaSchengen = h => `Según el Reglamento (UE) 2018/1806, Uruguay figura en la lista de terceros países cuyos nacionales están exentos de la obligación de visado para cruzar las fronteras exteriores de los Estados miembros, para estancias inferiores a ${h.estancia_corta.dias} días por período de ${h.estancia_corta.periodo_dias} días (Anexo II). Para estancias más largas, o para trabajar, consultar la fuente oficial.`;

const PERFILES_VISA_SCHENGEN = Object.freeze(DESTINOS.map(iso => crearPerfilProcedencia({
  nombre: `eurlex-visa-${iso.toLowerCase()}`,
  politica: { nombre: 'eurlex-reglamento-visados-uy', version: '1' },
  adaptador,
  destino: { codigo_iso: iso },
  requisito: { tipo: 'visa', nombre: undefined },
  contexto_viajero: { nacionalidad: 'UY', documento: 'no lo indica esta fuente', motivo: 'estancia corta (el anexo no detalla motivos)', duracion: 'inferior a N días por período de P (según la fuente)' },
  campo_evidencia: 'visa',
  canonico: h => ({ obligatorio: 'no', descripcion: descripcionVisaSchengen(h), fuente: URL_PAGINA })
})));

module.exports = { PERFILES_VISA_SCHENGEN, DESTINOS, descripcionVisaSchengen };
