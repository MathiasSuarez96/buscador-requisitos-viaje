/**
 * Adaptador 2.0 de solo lectura: visa de turismo de Tailandia para pasaporte ordinario uruguayo
 * (tres páginas de la embajada en Buenos Aires). Ver ../../fuentes/embajada-tailandia-buenos-aires-visa.js.
 */
const F = require('../../fuentes/embajada-tailandia-buenos-aires-visa');
const { crearAdaptadorHechosV2 } = require('./fabrica-adaptador-hechos');

module.exports = crearAdaptadorHechosV2({
  nombre: 'embajada-tailandia-buenos-aires', version: '1', fuenteNombre: F.FUENTE_NOMBRE, url: F.URL_PAGINA, esquema: F.ESQUEMA_HECHOS,
  campos: F.CAMPOS, leerPagina: F.leerPagina, extraer: F.extraer, normalizarHechos: F.normalizarHechos
});
