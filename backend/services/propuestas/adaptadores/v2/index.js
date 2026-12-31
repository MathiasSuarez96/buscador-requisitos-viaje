/**
 * Registro de adaptadores 2.0 (H3.2). Separado del registro 1.0 (../index.js) para que
 * elegirAdaptador de 1.0 nunca los vea. Lo usa la orquestación H3.3 (orquestar-aplicacion-v2.js).
 * Cada adaptador acepta solo propuestas cuya única fuente es SU URL y SU esquema de hechos: las
 * compatibilidades no se superponen (govuk-check-uk-visa y su variante de frontera comparten URL).
 *
 * INTERFAZ (objeto congelado): nombre y version (texto técnico), compatibilidad(propuesta) pura,
 * soporta(propuesta) pura, revalidar(propuesta, opciones) y proyectarRevalidacion(resultado).
 * elegirAdaptadorV2 exige que EXACTAMENTE uno sea compatible; si no, ErrorSinAdaptadorV2.
 */
const checkmig = require('./migracion-colombia-checkmig');
const govukCheckUkVisa = require('./govuk-check-uk-visa');
const auswaertigesAmt = require('./auswaertiges-amt-visumpflicht');
const govukFrontera = require('./govuk-check-uk-visa-frontera');
const embajadaItalia = require('./embajada-italia-montevideo');
const comisionEtias = require('./comision-europea-etias');
const argentinaVisa = require('./argentina-extranjeros-turismo');
const argentinaDocumento = require('./argentina-migraciones-documentacion-turista');
const itamaraty = require('./itamaraty-qgrv');
const consuladoChile = require('./consulado-chile-visas');
const eurlexVisados = require('./eurlex-reglamento-visados');
const embajadaTailandia = require('./embajada-tailandia-buenos-aires');
const chinaVisa = require('./china-exencion-visa');
const vietnamVisa = require('./vietnam-evisa');
const camboyaVisa = require('./camboya-visa');

class ErrorSinAdaptadorV2 extends Error {
  constructor(mensaje, incompatibilidades) {
    super(mensaje);
    this.incompatibilidades = incompatibilidades;
  }
}

const NOMBRE_TECNICO = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const METODOS = ['compatibilidad', 'soporta', 'revalidar', 'proyectarRevalidacion'];

function validarAdaptadorV2(a) {
  if (a === null || typeof a !== 'object') throw new TypeError('Adaptador 2.0 inválido: no es un objeto.');
  if (!NOMBRE_TECNICO.test(a.nombre ?? '') || !NOMBRE_TECNICO.test(a.version ?? '')) throw new TypeError('Adaptador 2.0 inválido: nombre o version.');
  for (const m of METODOS) if (typeof a[m] !== 'function') throw new TypeError(`Adaptador 2.0 ${a.nombre}: falta ${m}().`);
  if (!Object.isFrozen(a)) throw new TypeError(`Adaptador 2.0 ${a.nombre}: debe estar congelado.`);
  return a;
}

const ADAPTADORES_V2 = Object.freeze([checkmig, govukCheckUkVisa, auswaertigesAmt, govukFrontera, embajadaItalia, comisionEtias, argentinaVisa, argentinaDocumento, itamaraty, consuladoChile, eurlexVisados, embajadaTailandia, chinaVisa, vietnamVisa, camboyaVisa].map(validarAdaptadorV2));

function elegirAdaptadorV2(propuesta, adaptadores = ADAPTADORES_V2) {
  const evaluados = adaptadores.map(validarAdaptadorV2).map(a => ({ a, c: a.compatibilidad(propuesta) }));
  const compatibles = evaluados.filter(e => e.c.compatible === true);
  const incompatibilidades = evaluados.filter(e => !e.c.compatible).map(e => ({ adaptador: e.a.nombre, codigo: e.c.codigo }));
  if (compatibles.length !== 1) {
    throw new ErrorSinAdaptadorV2(`La propuesta debe ser compatible con exactamente un adaptador 2.0 (compatibles: ${compatibles.length}).`, incompatibilidades);
  }
  return compatibles[0].a;
}

module.exports = { ADAPTADORES_V2, ErrorSinAdaptadorV2, validarAdaptadorV2, elegirAdaptadorV2 };
