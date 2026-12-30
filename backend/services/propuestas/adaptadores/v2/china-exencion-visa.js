/**
 * Adaptador 2.0 de solo lectura: exención de visa de China (embajada en Uruguay y Migraciones de China).
 * Ver ../../fuentes/china-exencion-visa.js.
 */
const F = require('../../fuentes/china-exencion-visa');
const { crearAdaptadorHechosV2 } = require('./fabrica-adaptador-hechos');

module.exports = crearAdaptadorHechosV2({
  nombre: 'china-exencion-visa', version: '1', fuenteNombre: F.FUENTE_NOMBRE, url: F.URL_PAGINA, esquema: F.ESQUEMA_HECHOS,
  campos: F.CAMPOS, leerPagina: F.leerPagina, extraer: F.extraer, normalizarHechos: F.normalizarHechos
});
