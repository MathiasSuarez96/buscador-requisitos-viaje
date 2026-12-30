/**
 * Fuente de solo lectura: tres páginas de la Embajada Real de Tailandia en Buenos Aires (concurrente en
 * Uruguay). Respaldan la VISA de turismo para pasaporte ordinario uruguayo:
 *   general  «General Information»: quién necesita visa.
 *   tipos    «Types of Visa»: validez, estadía y arancel de la visa de turista «TR».
 *   tramite  «Electronic Visa Application (e-Visa)»: pago, demora y anticipación.
 *
 * Tres plazos distintos, que nunca se mezclan: VALIDEZ de la visa (desde la emisión, para ingresar),
 * ESTADÍA permitida (desde cada ingreso) y DEMORA del trámite (días hábiles desde la solicitud completa).
 *
 * Cuentan solo los textos anclados completos de abajo (U, G, S, M, F, V, P, C, D, A), una sola vez cada uno:
 *   - U tiene que seguir al título «Uruguayan and Paraguayan Nationals:».
 *   - S, M, F y V tienen que estar en la sección «Tourist Visa “TR”» (termina en «Transit Visa»): la página
 *     repite arancel y validez para otras visas.
 *   - La validez se publica dos veces (días y meses): meses × 30 tiene que dar los días.
 * CADA otro texto de <main> tiene que ser uno de los conocidos al 29/12/2026 (huellas por página en
 * textos-conocidos/embajada-tailandia-buenos-aires-visa.json). Solo varían libremente el contador de
 * visitas y las fechas de carga y actualización. Texto nuevo o cambiado → ambiguo.
 *
 * ESTADÍA, diferencia entre páginas: la general dice «For example, … a tourist visa for no more than 30 or 90
 * days» (texto G); la de tipos dice 60 días por ingreso para la visa TR. Se publica 60 porque G es un ejemplo
 * que no nombra la TR ni una nacionalidad, y S y M describen exactamente la visa que se tramita. El portal
 * nacional thaievisa.go.th también dice 60 (se comprobó a mano: es una aplicación de JavaScript). G está
 * anclado y figura en la evidencia de la lectura: si cambia, la lectura es ambigua. La estadía concreta la
 * fija Migraciones al ingresar (mismo texto G), y la descripción lo dice.
 *
 * - leerPagina(): tres consultas GET (lectura-http-oficial.js), host buenos-aires.thaiembassy.org.
 * - extraer(sobre): pura. `sobre` = JSON { general, tipos, tramite } con los tres cuerpos. Campo 'visa'.
 * - normalizarHechos(valores): pura. 'embajada-tailandia-buenos-aires-visa-hechos-v1'.
 */
const { createHash } = require('node:crypto');
const { leerPaginaOficial, marcadoPrincipal, recortar, segmentosTexto } = require('./lectura-http-oficial');

const HOST_OFICIAL = 'buenos-aires.thaiembassy.org';
const URL_PAGINA = `https://${HOST_OFICIAL}/en/publicservice/general-information`;
const URLS = Object.freeze({
  general: URL_PAGINA,
  tipos: `https://${HOST_OFICIAL}/en/publicservice/types-of-visa`,
  tramite: `https://${HOST_OFICIAL}/en/publicservice/electronic-visa-application-e-visa`
});
const PAGINAS = Object.freeze(Object.keys(URLS));
const FUENTE_NOMBRE = 'Embajada Real de Tailandia en Buenos Aires';
const AGENTE = 'buscador-requisitos-viaje/adaptador-embajada-tailandia';
const ESQUEMA_HECHOS = 'embajada-tailandia-buenos-aires-visa-hechos-v1';
const CAMPOS = Object.freeze(['visa']);
const CONTEXTO = Object.freeze({ nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo' });

const TITULO_U = 'Uruguayan and Paraguayan Nationals:';
const TITULO_TR = 'Tourist Visa “TR” (Single Entry / Multiple Entries)';
const FIN_TR = 'Transit Visa';
// Cada ancla: página, comienzo que la identifica (también si cambió el resto) y redacción completa admitida.
const ANCLAS = Object.freeze({
  U: { pagina: 'general', inicio: /ordinary passport holders of (?:uruguay|paraguay)/i, texto: /^- Ordinary passport holders of Uruguay and Paraguay are required to apply for an e-Visa at https:\/\/www\.thaievisa\.go\.th\/ prior to entry into Thailand\.$/ },
  G: { pagina: 'general', inicio: /tourist visa for no more than/i, texto: /^Please note that the validity of the visa is different from the period of stay\. .* The length of stay depends on the type of visa\. (For example, a transit visa is permitted for no more than 30 days, a tourist visa for no more than 30 or 90 days), and a non-immigrant visa for no more than 90 days from the date of arrival\. (The period of stay granted by the immigration authority is stamped in your passport at the time of entry\.)$/ },
  S: { pagina: 'tipos', inicio: /^Single-Entry Tourist Visa/i, texto: /^Single-Entry Tourist Visa is valid for one entry into Thailand for purposes such as tourism, recreational learning, participation in MICE \(Meetings, Incentives, Conferences, Exhibitions – only if supported by the Thailand Convention and Exhibition Bureau \), visiting family residing in Thailand \(less than 60 days\), or medical treatment \(less than 60 days\)\. (This visa is valid for (\d{1,3}) days from the date of issuance and permits a stay of (\d{1,3}) days from the date of entry), with the possibility of extending the stay for additional 30 days at any Thai immigration office\. Once you leave the country, the visa is no longer invalid\.$/ },
  M: { pagina: 'tipos', inicio: /^Multiple-Entries Tourist Visa/i, texto: /^Multiple-Entries Tourist Visa allows multiple entries into Thailand while the visa continues to remain valid\. (This valid is valid for (\d{1,3}) days and permits a stay of (\d{1,3}) days per each entry from the date of entry)\.$/ },
  F: { pagina: 'tipos', seccion: true, inicio: /^Visa processing fee/i, texto: /^(Visa processing fee: (\d{1,4}) USD \(single entry\) or (\d{1,4}) USD \(multiple entry\))$/ },
  V: { pagina: 'tipos', seccion: true, inicio: /^Visa validity/i, texto: /^(Visa validity: (\d{1,2}) months \(single entry\) or (\d{1,2}) months \(multiple entry\))$/ },
  P: { pagina: 'tramite', inicio: /^Payment must be made/i, texto: /^Payment must be made in person at the Royal Thai Embassy in Buenos Aires, in cash only\. Your application will not be considered, until the payment has been completed\.$/ },
  C: { pagina: 'tramite', inicio: /^The system accepts only/i, texto: /^The system accepts only cash payments in U\.S\. dollar bills with exact change\.$/ },
  D: { pagina: 'tramite', inicio: /^For most applications/i, texto: /^(For most applications, visa processing is expected to take (\d{1,2}) to (\d{1,2}) business days after the complete application has been submitted), namely when all the required documents have been duly submitted\. Some applications may take longer\. Please take into account the Embassy’s official holidays\.$/ },
  A: { pagina: 'tramite', inicio: /^You should apply for an electronic visa/i, texto: /^You should apply for an electronic visa at least (\d{1,2}) months? before your intended travel date\. Do not apply more than (\d{1,2}) months in advance, as your visa may expire before your trip\.$/ }
});
const CONOCIDOS = Object.fromEntries(Object.entries(require('./textos-conocidos/embajada-tailandia-buenos-aires-visa.json').huellas).map(([p, l]) => [p, new Set(l)]));
const huella = t => createHash('sha256').update(t).digest('hex').slice(0, 16);
// Datos del gestor de contenidos que cambian solos: visitas y fechas de carga («นำเข้า») y actualización («ปรับปรุง»).
const VARIABLE = /^(?:จำนวนผู้เยี่ยมชมเว็บไซต์ )?\d{1,3}(?:,\d{3})+$|^\| [\d,]+ view$|^จำนวนผู้เยี่ยมชมเว็บไซต์$|^วันที่(?:นำเข้า|ปรับปรุง)ข้อมูล \d{1,2} [A-Z][a-z]{2} \d{4}$/;

const ambiguo = (motivo, ev = []) => ({ estado: 'ambiguo', valor: null, evidencia: ev.slice(0, 5).map(recortar), motivo });

function extraerCampo(sobre) {
  const seg = {};
  for (const p of PAGINAS) {
    const main = marcadoPrincipal(sobre[p]);
    if (main === null) return ambiguo(`sin_evidencia: la página ${p} no tiene exactamente un <main>`);
    seg[p] = segmentosTexto(main).map(t => t.normalize('NFC'));
  }
  const inicio = seg.tipos.indexOf(TITULO_TR), fin = seg.tipos.indexOf(FIN_TR, inicio + 1);
  if (inicio < 0 || seg.tipos.lastIndexOf(TITULO_TR) !== inicio || fin < 0) return ambiguo('sin_evidencia: no se puede delimitar la sección de la visa de turista');

  const m = {}, anclados = { general: new Set(), tipos: new Set(), tramite: new Set() };
  for (const [k, a] of Object.entries(ANCLAS)) {
    const enSeccion = i => i > inicio && i < fin;
    const indices = seg[a.pagina].flatMap((t, i) => (a.inicio.test(t) && (!a.seccion || enSeccion(i)) ? [i] : []));
    if (indices.length !== 1) return ambiguo(`sin_evidencia: el texto ${k} aparece ${indices.length} veces en la página ${a.pagina}`, indices.map(i => seg[a.pagina][i]));
    const [i] = indices, t = seg[a.pagina][i];
    if (a.pagina === 'tipos' && !enSeccion(i)) return ambiguo(`no_reconocido: el texto ${k} está fuera de la sección de la visa de turista`, [t]);
    if (k === 'U' && seg.general[i - 1] !== TITULO_U) return ambiguo('no_reconocido: el texto U no está bajo el título de los uruguayos', [t]);
    m[k] = t.match(a.texto);
    if (!m[k]) return ambiguo(`no_reconocido: el texto ${k} no tiene la redacción admitida`, [t]);
    anclados[a.pagina].add(i);
  }
  const nuevos = PAGINAS.flatMap(p => seg[p].filter((t, i) => !anclados[p].has(i) && !VARIABLE.test(t) && !CONOCIDOS[p].has(huella(t))));
  if (nuevos.length) return ambiguo(`condicionada: hay textos nuevos o cambiados (${nuevos.length}); no se interpretan`, [m.U[0], ...nuevos]);

  const n = (k, i) => Number(m[k][i]);
  const entrada = (visa, i) => ({ validez_dias: n(visa, 2), validez_meses: n('V', i), estadia_dias: n(visa, 3), arancel_usd: n('F', i) });
  const valor = { requerida: 'si', una_entrada: entrada('S', 2), multiples_entradas: entrada('M', 3),
    demora_dias_habiles: { min: n('D', 2), max: n('D', 3) }, anticipacion_meses: { min: n('A', 1), max: n('A', 2) } };
  for (const e of [valor.una_entrada, valor.multiples_entradas]) {
    if (e.validez_meses * 30 !== e.validez_dias) return ambiguo('contradiccion: la validez en días y en meses no coincide', [m.S[1], m.M[1], m.V[1]]);
  }
  return { estado: 'ok', valor, evidencia: [m.U[0], `${m.G[1]}. ${m.G[2]}`, m.S[1], m.M[1], m.F[1], m.V[1], m.P[0], m.C[0], m.D[1], m.A[0]].map(recortar) };
}

// Pura. `sobre` es el JSON que arma leerPagina con los tres cuerpos como texto.
function extraer(sobre, fuente = {}) {
  let s;
  try { s = JSON.parse(sobre); } catch { s = null; }
  const visa = s === null || typeof s !== 'object' || PAGINAS.some(p => typeof s[p] !== 'string')
    ? ambiguo('no_reconocido: lectura sin las tres páginas') : extraerCampo(s);
  return { estado: visa.estado, fuente: { ...fuente, contenido_sha256: createHash('sha256').update(String(sobre)).digest('hex') }, campos: { visa } };
}

const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const claves = (o, l) => o !== null && typeof o === 'object' && Object.keys(o).sort().join(',') === [...l].sort().join(',');
const entradaValida = e => claves(e, ['validez_dias', 'validez_meses', 'estadia_dias', 'arancel_usd']) && entero(e.validez_dias, 1, 366)
  && e.validez_meses * 30 === e.validez_dias && entero(e.estadia_dias, 1, 365) && entero(e.arancel_usd, 1, 2000);
const rangoValido = (r, max) => claves(r, ['min', 'max']) && entero(r.min, 1, max) && entero(r.max, r.min, max);

// Pura. Acepta los valores extraídos ({ visa }) o hechos ya normalizados.
function normalizarHechos(l) {
  const no = { ok: false, campo: 'visa' };
  const v = l?.visa ?? (l?.esquema === ESQUEMA_HECHOS ? { ...l, requerida: l.visa_requerida } : null);
  if (v === null || typeof v !== 'object' || v.requerida !== 'si') return no;
  if (!entradaValida(v.una_entrada) || !entradaValida(v.multiples_entradas) || !rangoValido(v.demora_dias_habiles, 60) || !rangoValido(v.anticipacion_meses, 12)) return no;
  if (l?.esquema === ESQUEMA_HECHOS && (l.tramite !== 'e_visa' || l.pago !== 'presencial_embajada_buenos_aires_efectivo_usd'
    || !claves(l.contexto, Object.keys(CONTEXTO)) || Object.keys(CONTEXTO).some(k => l.contexto[k] !== CONTEXTO[k]))) return no;
  return { ok: true, hechos: { esquema: ESQUEMA_HECHOS, contexto: { ...CONTEXTO }, visa_requerida: 'si', tramite: 'e_visa', pago: 'presencial_embajada_buenos_aires_efectivo_usd',
    una_entrada: { ...v.una_entrada }, multiples_entradas: { ...v.multiples_entradas },
    demora_dias_habiles: { ...v.demora_dias_habiles }, anticipacion_meses: { ...v.anticipacion_meses } } };
}

// Tres consultas en orden fijo. Si alguna falla, la fuente no está disponible.
async function leerPagina({ fetch, ahora, timeoutMs } = {}) {
  const op = { hosts: [HOST_OFICIAL], agente: AGENTE, fetch, ahora, ...(timeoutMs === undefined ? {} : { timeoutMs }) };
  const cuerpos = {}, paginas = {};
  let primera, ultima;
  for (const p of PAGINAS) {
    ultima = await leerPaginaOficial({ ...op, url: URLS[p] });
    primera ??= ultima;
    paginas[p] = { url_final: ultima.diagnostico.url_final, http_status: ultima.diagnostico.http_status ?? null };
    if (ultima.tipo === 'fallo') break;
    cuerpos[p] = ultima.html;
  }
  const diagnostico = { ...ultima.diagnostico, consultado_en: primera.diagnostico.consultado_en, paginas };
  if (ultima.tipo === 'fallo') return { ...ultima, diagnostico };
  return { tipo: 'respuesta', html: JSON.stringify(cuerpos), recibida_en: ultima.recibida_en, diagnostico };
}

module.exports = { URL_PAGINA, URLS, PAGINAS, HOST_OFICIAL, FUENTE_NOMBRE, ESQUEMA_HECHOS, CAMPOS, CONTEXTO, ANCLAS, VARIABLE, huella, extraer, normalizarHechos, leerPagina };
