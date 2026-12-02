/**
 * Adaptador 2.0 de solo lectura para el Reglamento (UE) 2018/1806 en EUR-Lex (versión consolidada
 * vigente, Anexo II). Lo usan los perfiles de visa Schengen del catálogo que todavía citan IATA.
 * Ver ../../fuentes/eurlex-reglamento-visados.js.
 */
const F = require('../../fuentes/eurlex-reglamento-visados');
const { crearAdaptadorHechosV2 } = require('./fabrica-adaptador-hechos');

module.exports = crearAdaptadorHechosV2({
  nombre: 'eurlex-reglamento-visados', version: '1', fuenteNombre: F.FUENTE_NOMBRE, url: F.URL_PAGINA, esquema: F.ESQUEMA_HECHOS,
  campos: F.CAMPOS, leerPagina: F.leerPagina, extraer: F.extraer, normalizarHechos: F.normalizarHechos
});
