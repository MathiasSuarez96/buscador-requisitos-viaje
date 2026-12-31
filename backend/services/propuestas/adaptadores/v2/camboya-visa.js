/**
 * Adaptador 2.0 de solo lectura: visa y pasaporte para Camboya (embajadas de Camboya en Bangkok y en Londres).
 * Ver ../../fuentes/camboya-visa.js.
 */
const F = require('../../fuentes/camboya-visa');
const { crearAdaptadorHechosV2 } = require('./fabrica-adaptador-hechos');

module.exports = crearAdaptadorHechosV2({
  nombre: 'camboya-visa', version: '1', fuenteNombre: F.FUENTE_NOMBRE, url: F.URL_PAGINA, esquema: F.ESQUEMA_HECHOS,
  campos: F.CAMPOS, leerPagina: F.leerPagina, extraer: F.extraer, normalizarHechos: F.normalizarHechos
});
