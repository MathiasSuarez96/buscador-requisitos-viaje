/**
 * TH visa: hoy en 'verificar', con datos de una charla de la embajada (corrección manual del 21/10/2026).
 * El perfil la reemplaza por lo que publica la Embajada de Tailandia en Buenos Aires y la confirma.
 * Política propia embajada-tailandia-th-visa-uy@1: solo ese requisito. No cubre TDAC, pasaporte ni vacuna.
 *
 * La descripción separa los tres plazos (validez de la visa, estadía permitida, demora del trámite). Deja
 * de publicarse lo que estas páginas no dicen: «solo desde PC», «formulario en inglés» (lo dice el portal, que
 * no se puede leer como HTML; ver docs/tailandia-visa.md) y la demora de 7 a 10 días.
 */
const { crearPerfilProcedencia } = require('./perfil-procedencia');
const adaptador = require('../adaptadores/v2/embajada-tailandia-buenos-aires');
const { URL_PAGINA } = require('../fuentes/embajada-tailandia-buenos-aires-visa');

// Pura. Descripción canónica (también la usan las pruebas).
const descripcionThVisa = h => {
  const u = h.una_entrada, m = h.multiples_entradas, d = h.demora_dias_habiles, a = h.anticipacion_meses;
  const meses = n => `${n} ${n === 1 ? 'mes' : 'meses'}`;
  const estadia = u.estadia_dias === m.estadia_dias ? `hasta ${u.estadia_dias} días por ingreso` : `hasta ${u.estadia_dias} días (una entrada) o hasta ${m.estadia_dias} días por ingreso (múltiples entradas)`;
  return `Con pasaporte común uruguayo se necesita visa: hay que tramitar la e-Visa en thaievisa.go.th antes de ingresar a Tailandia y llevarla impresa. Visa de turista, según la Embajada de Tailandia en Buenos Aires: una entrada, USD ${u.arancel_usd}; múltiples entradas, USD ${m.arancel_usd}. `
    + `Validez de la visa (plazo para usarla): ${meses(u.validez_meses)} desde la emisión la de una entrada; ${meses(m.validez_meses)} la de múltiples. Estadía permitida con esa visa: ${estadia}; Migraciones de Tailandia fija la estadía concreta al ingresar. `
    + `Demora del trámite: en general, de ${d.min} a ${d.max} días hábiles desde que la solicitud está completa; puede tardar más. Pedirla al menos ${meses(a.min)} antes del viaje y no más de ${meses(a.max)} antes. `
    + 'El arancel se paga en persona en esa embajada, en efectivo, en dólares y con el importe exacto; no se devuelve. Los uruguayos que estén fuera de Argentina, Paraguay y Uruguay deben tramitarla ante la embajada o el consulado tailandés del lugar donde se encuentran.';
};

const thVisa = crearPerfilProcedencia({
  nombre: 'embajada-th-visa',
  politica: { nombre: 'embajada-tailandia-th-visa-uy', version: '1' },
  adaptador,
  destino: { codigo_iso: 'TH' },
  requisito: { tipo: 'visa', nombre: undefined },
  contexto_viajero: { nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo', duracion: 'según la fuente (días por ingreso)' },
  campo_evidencia: 'visa',
  estados_admitidos: ['verificar', 'confirmado'],
  canonico: h => ({ obligatorio: 'si', descripcion: descripcionThVisa(h), fuente: URL_PAGINA, estado: 'confirmado' })
});

module.exports = { thVisa, descripcionThVisa };
