/**
 * Fuente de solo lectura: exención unilateral de visa de China para pasaporte ordinario uruguayo. Tres páginas:
 *   embajada  Embajada de China en Uruguay, aviso de prórroga en español: vencimiento, duración, motivos, lista de
 *             países y condiciones propias para pasaportes uruguayos.
 *   prorroga  Administración Nacional de Inmigración (NIA), «China Extends Visa-Free Policy…»: mismos datos.
 *   reglas    NIA, «Q&A on Unilateral Visa-Free Policy»: conteo de los días, reingresos, motivos excluidos.
 *
 * - Vencimiento: embajada y prorroga tienen que dar la MISMA fecha. En `reglas` la fecha es una imagen: no se lee.
 *   Pasado ese día (hora de Pekín) la lectura es ambigua aunque las páginas no cambien: nunca se sostiene
 *   «no necesita visa» con una exención vencida.
 * - Duración: las tres páginas tienen que dar los mismos días.
 * - Uruguay tiene que figurar, una vez, en las tres listas. Que cambie otro país no afecta.
 * - Validez del pasaporte: la embajada pide N meses y la NIA, que cubra la estadía. Se guardan por separado y con su
 *   propia evidencia (campo 'pasaporte'). Es una condición de esta exención: si la visa no se confirma, tampoco el pasaporte.
 * - Tránsito: es uno de los motivos de ESTA exención. La política de tránsito de 240 horas es otra y no se lee.
 *
 * Cuentan solo los textos anclados completos, una vez cada uno. CADA otro texto visible de las páginas tiene que ser
 * uno de los conocidos al 29/12/2026 (textos-conocidos/china-exencion-visa.json) y el contenido no puede tener otra
 * imagen o marco que los conocidos. Texto nuevo o cambiado → ambiguo.
 *
 * - leerPagina(): tres GET.  - extraer(sobre): pura. Campos 'visa' y 'pasaporte'.
 * - normalizarHechos(valores): pura. 'china-exencion-visa-hechos-v1'.
 */
const { createHash } = require('node:crypto');
const { leerPaginaOficial, recortar, segmentosTexto, interiorDiv } = require('./lectura-http-oficial');

const HOSTS = Object.freeze(['uy.china-embassy.gov.cn', 'en.nia.gov.cn']);
const URL_PAGINA = 'https://uy.china-embassy.gov.cn/esp/lsqws/zgqz/202511/t20251108_11749305.htm';
const URLS = Object.freeze({ embajada: URL_PAGINA, prorroga: 'https://en.nia.gov.cn/n147418/n147463/c243290/content.html', reglas: 'https://en.nia.gov.cn/n147418/n147463/c243408/content.html' });
const PAGINAS = Object.freeze(Object.keys(URLS));
const FUENTE_NOMBRE = 'Embajada de China en Uruguay y Administración Nacional de Inmigración de China';
const AGENTE = 'buscador-requisitos-viaje/adaptador-china-exencion-visa';
const ESQUEMA_HECHOS = 'china-exencion-visa-hechos-v1';
const CAMPOS = Object.freeze(['visa', 'pasaporte']);
const CONTEXTO = Object.freeze({ nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo' });
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMEROS = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];

// Cada ancla: página, comienzo que la identifica (también si cambió el resto) y redacción completa admitida.
const ANCLAS = Object.freeze({
  EV: { pagina: 'embajada', inicio: /^Con el fin de seguir facilitando/i, texto: /^Con el fin de seguir facilitando los intercambios entre ciudadanos chinos y extranjeros, China ha decidido prorrogar la política de exención unilateral de visado para ciudadanos de Francia y otros países \(véase la lista a continuación\) (hasta las 24:00 del (\d{1,2}) de ([a-z]+) de (\d{4}))\.$/ },
  EC: { pagina: 'embajada', inicio: /no necesitarán visado/i, texto: /^(Los ciudadanos de los países mencionados que posean pasaporte ordinario y viajen a China por motivos de negocios, turismo, visita a familiares o amigos, intercambios o tránsito, por un período no superior a (\d{1,3}) días, no necesitarán visado)\. Aquellos que no cumplan con los requisitos de exención deberán obtener el visado correspondiente antes de ingresar a China\.$/ },
  EL: { pagina: 'embajada', inicio: /^Lista de países/i, texto: /^Lista de países: (.+)\.$/ },
  EP: { pagina: 'embajada', inicio: /pasaportes uruguayos/i, texto: /^En el caso de los titulares de pasaportes uruguayos, la nacionalidad indicada en el pasaporte deberá ser uruguaya\. Asimismo, el pasaporte deberá tener una validez mínima de ([a-z]+) meses\.$/ },
  PV: { pagina: 'prorroga', inicio: /^The China Consular Service website/i, texto: /^The China Consular Service website today announced that, to further facilitate exchanges between Chinese and foreign nationals, China has (decided to extend its unilateral visa-free policy for France and \d{1,3} other countries \(see the list below\) until ([A-Z][a-z]+) (\d{1,2}), (\d{4}))\.$/ },
  PC: { pagina: 'prorroga', inicio: /^Holders of ordinary passports/i, texto: /^(Holders of ordinary passports from the countries listed below may enter China without a visa for business, tourism, visiting relatives and friends, exchange visits, or transit, for stays of no more than (\d{1,3}) days)\. Those who do not meet the visa-free requirements must still obtain a visa before traveling to China\.$/ },
  PL: { pagina: 'prorroga', inicio: /^France, /, texto: /^(France, .+)\.$/ },
  RL: { pagina: 'reglas', inicio: /^A[:：] ?Nationals holding/i, texto: /^A: Nationals holding valid ordinary passports of \d{1,3} countries, namely (.+) are exempted from visa requirement if coming to China for the purpose of business, tourism, family or friends visits, exchange and transit\. They can stay in China for no more than (\d{1,3}) days without a visa\.$/ },
  RM: { pagina: 'reglas', inicio: /Visa waiver does not apply to those/i, texto: /^A: Foreign nationals traveling for the purpose of business, tourism, family or friends visit，exchange and transit that meet the visa waiver requirements can be allowed to enter China without a visa upon examination and approval in accordance with law by border inspection authorities\. Entry into China shall be denied by border inspection authorities in accordance with law for foreign nationals who travel for purposes that do not meet the visa waiver requirements or who are not allowed to enter China in accordance with laws and regulations\. (It is recommended to take documents such as invitation letters, air tickets and reservations of accommodation as a proof corresponding to the purposes of entry into China\. Visa waiver does not apply to those who come to China for work, study, news coverage or purposes alike\.)$/ },
  RP: { pagina: 'reglas', inicio: /ordinary passport valid for at least/i, texto: /^A: (For foreign nationals, an ordinary passport valid for at least the duration of intended stay in China is needed\.) Holders of travel documents or temporary or emergency documents other than ordinary passports are not allowed to enter into China without a visa\.$/ },
  RD: { pagina: 'reglas', inicio: /^A: The duration of stay/i, texto: /^A: (The duration of stay without a visa is calculated from the next day of entry and lasts for (\d{1,3}) calendar days\.)$/ },
  RX: { pagina: 'reglas', inicio: /^A: Foreign nationals planning to stay/i, texto: /^A: (Foreign nationals planning to stay in China for over (\d{1,3}) days shall apply for visas corresponding to their purposes of stay in advance at Chinese embassies or consulates\.) If they have to stay longer than \d{1,3} days for appropriate and sufficient reasons after entering China without a visa, they shall apply for stay permits to the exit and entry administrations of public security authorities of China\.$/ },
  RE: { pagina: 'reglas', inicio: /without a visa multiple times/i, texto: /^A: (Foreign nationals eligible for the visa waiver can enter China without a visa multiple times\.) Currently, there is no restriction on the number of entries or total days of stay, but those who enjoy visa-free travel to China shall not engage in activities inconsistent with their purpose of entry\.$/ }
});
// Contenido de cada página: apertura del contenedor y las únicas imágenes o marcos admitidos adentro.
const CONTENIDO = Object.freeze({
  embajada: { apertura: /<div\b[^>]*\bid="News_Body_Txt_A"[^>]*>/gi, medios: [] },
  prorroga: { apertura: /<div class="zoom">/gi, medios: [] },
  reglas: { apertura: /<div class="zoom">/gi, medios: ['../../../n147418/n147463/c243408/part/243553.jpg'] }
});
const CONOCIDOS = Object.fromEntries(Object.entries(require('./textos-conocidos/china-exencion-visa.json').huellas).map(([p, l]) => [p, new Set(l)]));
const huella = t => createHash('sha256').update(t).digest('hex').slice(0, 16);
const VARIABLE = /^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?$/;

const ambiguo = (motivo, ev = []) => ({ estado: 'ambiguo', valor: null, evidencia: ev.slice(0, 5).map(recortar), motivo });
// Todo lo visible de la página, no solo el contenido: un aviso en la cabecera también cuenta.
const visible = html => String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|title)\b[\s\S]*?<\/\1\s*>/gi, ' ');
const segmentos = html => segmentosTexto(visible(html)).map(t => t.normalize('NFC'));
const fecha = (dia, mes, anio) => (mes < 0 ? null : `${anio}-${String(mes + 1).padStart(2, '0')}-${dia.padStart(2, '0')}`);
// Países de una lista; null si algún elemento no es solo un nombre (una aclaración o una excepción no se interpreta).
const paises = lista => { const l = lista.split(/[,，]| y | and /).map(p => p.trim()).filter(Boolean); return l.every(p => /^\p{L}+(?: \p{L}+){0,3}$/u.test(p)) ? l : null; };
const alrededor = t => { const i = t.indexOf('Uruguay'); return `…${t.slice(Math.max(0, i - 40), i + 40)}…`; };

// { visa, pasaporte } o un único ambiguo que vale para los dos.
function extraerCampos(s) {
  const m = {}, seg = {}, anclados = { embajada: new Set(), prorroga: new Set(), reglas: new Set() };
  for (const p of PAGINAS) {
    const v = visible(s[p]), aperturas = [...v.matchAll(CONTENIDO[p].apertura)];
    const interior = aperturas.length === 1 ? interiorDiv(v, aperturas[0].index) : null;
    if (interior === null) return ambiguo(`sin_evidencia: no se puede delimitar el contenido de la página ${p}`);
    const medios = [...interior.matchAll(/<(?:img|iframe|video|object|embed)\b[^>]*>/gi)].map(x => x[0].match(/\bsrc="([^"]*)"/i)?.[1] ?? '');
    if (medios.join('\n') !== CONTENIDO[p].medios.join('\n')) return ambiguo(`condicionada: la página ${p} tiene otras imágenes; no se interpretan`, medios);
    const dentro = new Set(segmentosTexto(interior).map(t => t.normalize('NFC')));
    seg[p] = segmentos(s[p]);
    for (const [k, a] of Object.entries(ANCLAS).filter(([, x]) => x.pagina === p)) {
      const indices = seg[p].flatMap((t, i) => (a.inicio.test(t) ? [i] : []));
      if (indices.length !== 1) return ambiguo(`sin_evidencia: el texto ${k} aparece ${indices.length} veces en ${p}`, indices.map(i => seg[p][i]));
      const t = seg[p][indices[0]];
      m[k] = t.match(a.texto);
      if (!m[k] || !dentro.has(t)) return ambiguo(`no_reconocido: el texto ${k} no tiene la redacción o el lugar admitidos`, [t]);
      anclados[p].add(indices[0]);
    }
  }
  for (const [k, p] of [['EL', 'embajada'], ['PL', 'prorroga'], ['RL', 'reglas']]) {
    const lista = paises(m[k][1]);
    if (lista === null) return ambiguo(`no_reconocido: la lista de países de ${p} tiene algo más que nombres`, [m[k][0].slice(-200)]);
    if (lista.filter(x => x === 'Uruguay').length !== 1) return ambiguo(`exclusion: Uruguay no figura en la lista de países de ${p}`, [m[k][0].slice(-200)]);
  }
  const nuevos = PAGINAS.flatMap(p => seg[p].filter((t, i) => !anclados[p].has(i) && !VARIABLE.test(t) && !CONOCIDOS[p].has(huella(t))));
  if (nuevos.length) return ambiguo(`condicionada: hay textos nuevos o cambiados (${nuevos.length}); no se interpretan`, [m.EC[1], ...nuevos]);

  const hasta = fecha(m.EV[2], MESES_ES.indexOf(m.EV[3]), m.EV[4]), hastaNia = fecha(m.PV[3], MESES_EN.indexOf(m.PV[2]), m.PV[4]);
  if (hasta === null || hasta !== hastaNia) return ambiguo('contradiccion: la embajada y Migraciones dan otro vencimiento', [m.EV[1], m.PV[1]]);
  const dias = Number(m.EC[2]);
  if ([m.PC[2], m.RL[2], m.RD[2], m.RX[2]].some(n => Number(n) !== dias)) return ambiguo('contradiccion: la cantidad de días no coincide entre las páginas', [m.EC[1], m.PC[1], m.RD[1], m.RX[1]]);
  if (s.dia_pekin > hasta) return ambiguo(`exclusion: la exención venció el ${hasta} y las páginas no muestran una prórroga`, [m.EV[1], m.PV[1]]);
  return { visa: { estado: 'ok', valor: { requerida: 'no', dias, exencion_hasta: hasta },
    evidencia: [m.EV[1], m.EC[1], alrededor(m.EL[0]), m.EP[0], m.PV[1], m.PC[1], m.RD[1], m.RE[1], m.RM[1]].map(recortar) },
  pasaporte: { estado: 'ok', valor: { meses_min: NUMEROS.indexOf(m.EP[1]) }, evidencia: [m.EP[0], m.RP[1]].map(recortar) } };
}

// Pura. `sobre` = JSON { embajada, prorroga, reglas, dia_pekin } que arma leerPagina.
function extraer(sobre, fuente = {}) {
  let s;
  try { s = JSON.parse(sobre); } catch { s = null; }
  const r = s === null || typeof s !== 'object' || PAGINAS.some(p => typeof s[p] !== 'string') || !/^\d{4}-\d{2}-\d{2}$/.test(s.dia_pekin ?? '')
    ? ambiguo('no_reconocido: lectura sin las tres páginas o sin fecha') : extraerCampos(s);
  const campos = r.visa ? r : { visa: r, pasaporte: r };
  return { estado: campos.visa.estado, fuente: { ...fuente, contenido_sha256: createHash('sha256').update(String(sobre)).digest('hex') }, campos };
}

const claves = (o, l) => o !== null && typeof o === 'object' && Object.keys(o).sort().join(',') === [...l].sort().join(',');
const FIJOS = Object.freeze({ conteo: 'desde_el_dia_siguiente_al_ingreso', reingresos: 'permitidos', motivos_cubiertos: 'negocios,turismo,visitas,intercambios,transito', motivos_excluidos: 'trabajo,estudio,prensa',
  pasaporte_nacionalidad_indicada: 'uruguaya', pasaporte_validez_segun_migraciones: 'duracion_de_la_estadia' });
const fechaValida = f => typeof f === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) && new Date(f).toISOString().slice(0, 10) === f;

// Pura. Acepta los valores extraídos ({ visa, pasaporte }) o hechos ya normalizados.
function normalizarHechos(l) {
  const no = campo => ({ ok: false, campo }), guardados = l?.esquema === ESQUEMA_HECHOS;
  const v = l?.visa ?? (guardados ? { requerida: l.visa_requerida, dias: l.estadia_dias_max, exencion_hasta: l.exencion_hasta } : null);
  const meses = l?.pasaporte?.meses_min ?? (guardados ? l.pasaporte_meses_min_segun_embajada : null);
  if (v === null || typeof v !== 'object' || v.requerida !== 'no' || !Number.isInteger(v.dias) || v.dias < 1 || v.dias > 180 || !fechaValida(v.exencion_hasta)) return no('visa');
  if (!Number.isInteger(meses) || meses < 1 || meses > 12) return no('pasaporte');
  if (guardados && (Object.keys(FIJOS).some(k => l[k] !== FIJOS[k]) || !claves(l.contexto, Object.keys(CONTEXTO)) || Object.keys(CONTEXTO).some(k => l.contexto[k] !== CONTEXTO[k]))) return no('visa');
  return { ok: true, hechos: { esquema: ESQUEMA_HECHOS, contexto: { ...CONTEXTO }, visa_requerida: 'no', estadia_dias_max: v.dias, exencion_hasta: v.exencion_hasta, pasaporte_meses_min_segun_embajada: meses, ...FIJOS } };
}

// Día calendario en Pekín (UTC+8, sin horario de verano).
const diaPekin = iso => new Date(Date.parse(iso) + 8 * 3600e3).toISOString().slice(0, 10);

// Tres consultas en orden fijo. Si alguna falla, la fuente no está disponible.
async function leerPagina({ fetch, ahora, timeoutMs } = {}) {
  const op = { hosts: HOSTS, agente: AGENTE, fetch, ahora, ...(timeoutMs === undefined ? {} : { timeoutMs }) };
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
  return { tipo: 'respuesta', html: JSON.stringify({ ...cuerpos, dia_pekin: diaPekin(diagnostico.consultado_en) }), recibida_en: ultima.recibida_en, diagnostico };
}

module.exports = { URL_PAGINA, URLS, PAGINAS, HOSTS, FUENTE_NOMBRE, ESQUEMA_HECHOS, CAMPOS, CONTEXTO, ANCLAS, VARIABLE, huella, segmentos, diaPekin, extraer, normalizarHechos, leerPagina };
