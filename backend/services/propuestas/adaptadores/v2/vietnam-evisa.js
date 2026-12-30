/**
 * Adaptador 2.0 de solo lectura: visa y pasaporte para Vietnam (Autoridad Nacional de Turismo y Departamento de Inmigración).
 * Ver ../../fuentes/vietnam-evisa.js.
 */
const F = require('../../fuentes/vietnam-evisa');
const { crearAdaptadorHechosV2 } = require('./fabrica-adaptador-hechos');

module.exports = crearAdaptadorHechosV2({
  nombre: 'vietnam-evisa', version: '1', fuenteNombre: F.FUENTE_NOMBRE, url: F.URL_PAGINA, esquema: F.ESQUEMA_HECHOS,
  campos: F.CAMPOS, leerPagina: F.leerPagina, extraer: F.extraer, normalizarHechos: F.normalizarHechos
});
