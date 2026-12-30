/**
 * Fuente de solo lectura: visa y pasaporte para turismo en Vietnam. Dos páginas oficiales:
 *   turismo      Autoridad Nacional de Turismo de Vietnam, «Vietnam Visa Requirements»: exenciones por país, isla de
 *                Phu Quoc, e-Visa (vigencia, entradas, aranceles, demora, puntos de ingreso) y pasaporte.
 *   inmigracion  Departamento de Inmigración, portada de la e-Visa: vigencia máxima, quién puede pedirla, pago y portal.
 *
 * - Necesidad de visa: Uruguay NO tiene que figurar en ninguna lista de países exentos, y la e-Visa tiene que seguir
 *   abierta a todas las nacionalidades. Si aparece Uruguay en cualquier parte de la página → ambiguo.
 * - Las dos páginas tienen que dar la misma vigencia máxima y el mismo portal.
 * - Pasaporte: la página da los meses en tres lugares; tienen que coincidir.
 * - Puntos de ingreso: el total publicado tiene que ser la suma de aeropuertos, pasos terrestres y puertos.
 *
 * Cuentan solo los textos anclados completos, una vez cada uno. CADA otro texto visible tiene que ser uno de los
 * conocidos al 30/12/2026 (textos-conocidos/vietnam-evisa.json) y el contenido no puede tener otra imagen o marco.
 * Texto nuevo o cambiado → ambiguo.
 *
 * - leerPagina(): dos GET.  - extraer(sobre): pura. Campos 'visa' y 'pasaporte'.
 * - normalizarHechos(valores): pura. 'vietnam-evisa-hechos-v1'.
 */
const { createHash } = require('node:crypto');
const { leerPaginaOficial, recortar, segmentosTexto, interiorDiv } = require('./lectura-http-oficial');

const HOSTS = Object.freeze(['vietnam.travel', 'evisa.immigration.gov.vn']);
const URL_PAGINA = 'https://vietnam.travel/plan-your-trip/visa-requirements/';
const URLS = Object.freeze({ turismo: URL_PAGINA, inmigracion: 'https://evisa.immigration.gov.vn/en_US/trang-chu-ttdt' });
const PAGINAS = Object.freeze(Object.keys(URLS));
const FUENTE_NOMBRE = 'Autoridad Nacional de Turismo y Departamento de Inmigración de Vietnam';
const AGENTE = 'buscador-requisitos-viaje/adaptador-vietnam-evisa';
const ESQUEMA_HECHOS = 'vietnam-evisa-hechos-v1';
const CAMPOS = Object.freeze(['visa', 'pasaporte']);
const CONTEXTO = Object.freeze({ nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo' });
const PORTAL = 'https://evisa.gov.vn';

// Cada ancla: página, comienzo que la identifica (también si cambió el resto) y redacción completa admitida.
const ANCLAS = Object.freeze({
  TP: { pagina: 'turismo', inicio: /^All foreign travelers/i, texto: /^All foreign travelers entering Vietnam must hold a passport valid for at least [a-z]+ \((\d{1,2})\) months beyond their date of entry, with at least [a-z]+ \((\d{1,2})\) blank pages remaining for entry and exit stamps\.$/ },
  TC: { pagina: 'turismo', inicio: /^Valid passport for/i, texto: /^Valid passport for at least (\d{1,2}) months upon entry\.$/ },
  TR: { pagina: 'turismo', inicio: /^Passport Validity:/i, texto: /^Passport Validity: Re-check that your passport is valid for at least (\d{1,2}) months from the date of arrival to prevent boarding denial\.$/ },
  L1: { pagina: 'turismo', inicio: /^Germany, /i, texto: /^(Germany, .+)\.$/ },
  L2: { pagina: 'turismo', inicio: /^Belgium, /i, texto: /^(Belgium, .+)\.$/ },
  L3: { pagina: 'turismo', inicio: /^90 Days:/i, texto: /^90 Days: (.+)$/ },
  L4: { pagina: 'turismo', inicio: /^30 Days:/i, texto: /^30 Days: (.+)$/ },
  L5: { pagina: 'turismo', inicio: /^21 Days:/i, texto: /^21 Days: (.+)$/ },
  L6: { pagina: 'turismo', inicio: /^14 Days:/i, texto: /^14 Days: (.+)$/ },
  PQ: { pagina: 'turismo', inicio: /^Foreigners flying directly into Phu Quoc/i, texto: /^Foreigners flying directly into Phu Quoc International Airport from an international origin \(or transiting through an international transit lounge at a Vietnamese international airport to reach Phu Quoc\) are exempt from visa requirements for stays up to (\d{1,3}) days on Phu Quoc Island\.$/ },
  PN: { pagina: 'turismo', inicio: /leave Phu Quoc/i, texto: /^Note: If travelers leave Phu Quoc to visit other parts of Vietnam, they must hold a valid Visa or E-Visa\.$/ },
  ET: { pagina: 'turismo', inicio: /^Vietnam issues E-Visas/i, texto: /^Vietnam issues E-Visas to citizens of ALL countries and territories worldwide \.$/ },
  E1: { pagina: 'turismo', inicio: /^Single Entry/i, texto: /^Single Entry \(Valid for up to (\d{1,3}) days\) – USD \$(\d{1,4})$/ },
  EM: { pagina: 'turismo', inicio: /^Multiple Entry/i, texto: /^Multiple Entry \(Valid for up to (\d{1,3}) days\) – USD \$(\d{1,4})$/ },
  ED: { pagina: 'turismo', inicio: /^Processing Time/i, texto: /^Processing Time: (\d{1,2}) – (\d{1,2}) working days\.$/ },
  EO: { pagina: 'turismo', inicio: /^👉/u, texto: /^👉 (https:\/\/[a-z0-9.-]+) \(or official Ministry of Public Security portal\) \.$/u },
  EP: { pagina: 'turismo', inicio: /^Under Government Resolution/i, texto: /^Under Government Resolution 127\/NQ-CP and subsequent expansions \(Resolution 389\/NQ-CP\), holders of a Vietnam E-Visa may enter and exit through (\d{1,3}) official international border checkpoints across the country\.$/ },
  EA: { pagina: 'turismo', inicio: /^A\. \d+ International Airports/i, texto: /^A\. (\d{1,3}) International Airports$/ },
  EL: { pagina: 'turismo', inicio: /^B\. \d+ Land/i, texto: /^B\. (\d{1,3}) Land Border Gates$/ },
  EM2: { pagina: 'turismo', inicio: /^C\. \d+ International Seaports/i, texto: /^C\. (\d{1,3}) International Seaports$/ },
  EG: { pagina: 'turismo', inicio: /^Verify Your Entry Gate/i, texto: /^Verify Your Entry Gate: (Your E-Visa approval letter specifies the approved port of entry\. Ensure your flight or land transit route matches the exact border checkpoint listed on your E-Visa document\.)$/ },
  IP: { pagina: 'inmigracion', inicio: /^From 08:00 on/i, texto: /^From 08:00 on 11\/11\/2024 \(GMT\+7\) , the Vietnam Electronic Visa Portal will operate on two new domains: https:\/\/thithucdientu\.gov\.vn and (https:\/\/[a-z0-9.-]+[a-z])\. Please visit these new addresses to submit your application and check the results\.$/ },
  IV: { pagina: 'inmigracion', inicio: /^An electronic visa/i, texto: /^An electronic visa \(E-visa\) is one of visa types issued to foreigners by Vietnamese Immigration Department via electronic system\. (Vietnam E-visa is valid for maximum of (\d{1,3}) days, single or multiple entry\.)$/ },
  IF: { pagina: 'inmigracion', inicio: /^Outside Vietnam foreigners who/i, texto: /^Outside Vietnam foreigners who want to enter Vietnam can personally apply for E-visa or through the requesting agencies and organizations\.$/ },
  IR: { pagina: 'inmigracion', inicio: /^E-visa fee/i, texto: /^E-visa fee is paid via electronic payment gateway as prescribed by the Immigration Department\. The fee will not be refunded if the application is refused\.$/ }
});
// Contenido de cada página: apertura del contenedor y las únicas imágenes o marcos admitidos adentro (ruta sin parámetros).
const CONTENIDO = Object.freeze({
  turismo: { apertura: /<div class="vnat-art-body article-body">/gi, medios: ['https://images.vietnam.travel/inline-images/1345.jpg'] },
  inmigracion: { apertura: /<div id="main-content"[^>]*>/gi, medios: ['/documents/20181/163332/For+Foreigners.png/1085271e-3deb-48c5-b722-6544c00b4382',
    '/documents/20181/163332/FOR+VIETNAMESE+REQUESTING+ORGANISATIONS.png/88e674e3-6c9a-4270-b2f0-3188ea0a3fa0',
    '/documents/20181/163332/FOR+INTERNATIONAL+AIRLINES1+.png/bbe2ea83-9d29-4cd9-a42c-f85e9e93f93f',
    '/documents/20181/114669/Line.png/df1fb517-deb5-46fd-974e-f7224c891e70',
    '/documents/20181/114669/Line.png/df1fb517-deb5-46fd-974e-f7224c891e70'] }
});
const CONOCIDOS = Object.fromEntries(Object.entries(require('./textos-conocidos/vietnam-evisa.json').huellas).map(([p, l]) => [p, new Set(l)]));
const huella = t => createHash('sha256').update(t).digest('hex').slice(0, 16);
// Lo que cambia sin cambiar las reglas: ubicación supuesta del visitante y año de la página y del pie.
const VARIABLE = /^(?:Your location \p{L}[\p{L}' -]{0,60}|Last Updated: \d{4}|(?:&copy;|©) \d{4} Viet Nam National Authority of Tourism\.)$/u;

const ambiguo = (motivo, ev = []) => ({ estado: 'ambiguo', valor: null, evidencia: ev.slice(0, 5).map(recortar), motivo });
// Todo lo visible de la página, no solo el contenido: un aviso en la cabecera también cuenta.
const visible = html => String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|title)\b[\s\S]*?<\/\1\s*>/gi, ' ');
const segmentos = html => segmentosTexto(visible(html)).map(t => t.normalize('NFC'));
// Una lista de países exentos solo puede tener nombres: una aclaración o una excepción no se interpreta.
const soloPaises = lista => lista.split(/,| and /).map(p => p.trim()).filter(Boolean).every(p => /^\p{L}+(?: \p{L}+){0,3}$/u.test(p));

// { visa, pasaporte } o un único ambiguo que vale para los dos.
function extraerCampos(s) {
  const m = {}, seg = {}, anclados = { turismo: new Set(), inmigracion: new Set() };
  for (const p of PAGINAS) {
    const v = visible(s[p]), aperturas = [...v.matchAll(CONTENIDO[p].apertura)];
    const interior = aperturas.length === 1 ? interiorDiv(v, aperturas[0].index) : null;
    if (interior === null) return ambiguo(`sin_evidencia: no se puede delimitar el contenido de la página ${p}`);
    const medios = [...interior.matchAll(/<(?:img|iframe|video|object|embed)\b[^>]*>/gi)].map(x => (x[0].match(/\bsrc="([^"]*)"/i)?.[1] ?? '').split('?')[0]);
    if (medios.join('\n') !== CONTENIDO[p].medios.join('\n')) return ambiguo(`condicionada: la página ${p} tiene otras imágenes; no se interpretan`, medios);
    const dentro = new Set(segmentosTexto(interior).map(t => t.normalize('NFC')));
    seg[p] = segmentos(s[p]);
    const uy = seg[p].filter(t => /urugua/i.test(t));
    if (uy.length) return ambiguo(`exclusion: la página ${p} ahora nombra a Uruguay; puede haber una regla propia`, uy);
    for (const [k, a] of Object.entries(ANCLAS).filter(([, x]) => x.pagina === p)) {
      const indices = seg[p].flatMap((t, i) => (a.inicio.test(t) ? [i] : []));
      if (indices.length !== 1) return ambiguo(`sin_evidencia: el texto ${k} aparece ${indices.length} veces en ${p}`, indices.map(i => seg[p][i]));
      const t = seg[p][indices[0]];
      m[k] = t.match(a.texto);
      if (!m[k] || !dentro.has(t)) return ambiguo(`no_reconocido: el texto ${k} no tiene la redacción o el lugar admitidos`, [t]);
      anclados[p].add(indices[0]);
    }
  }
  for (const k of ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']) if (!soloPaises(m[k][1])) return ambiguo(`no_reconocido: la lista de países exentos ${k} tiene algo más que nombres`, [m[k][0]]);
  const nuevos = PAGINAS.flatMap(p => seg[p].filter((t, i) => !anclados[p].has(i) && !VARIABLE.test(t) && !CONOCIDOS[p].has(huella(t))));
  if (nuevos.length) return ambiguo(`condicionada: hay textos nuevos o cambiados (${nuevos.length}); no se interpretan`, nuevos);

  const n = (k, i = 1) => Number(m[k][i]);
  if (n('E1') !== n('EM') || n('E1') !== n('IV', 2)) return ambiguo('contradiccion: Turismo e Inmigración dan otra vigencia de la e-Visa', [m.E1[0], m.EM[0], m.IV[1]]);
  if (m.EO[1] !== PORTAL || m.IP[1] !== PORTAL) return ambiguo('contradiccion: el portal oficial no es el mismo en las dos páginas', [m.EO[0], m.IP[0]]);
  if (n('TP') !== n('TC') || n('TP') !== n('TR')) return ambiguo('contradiccion: los meses de validez del pasaporte no coinciden', [m.TP[0], m.TC[0], m.TR[0]]);
  if (n('EP') !== n('EA') + n('EL') + n('EM2')) return ambiguo('contradiccion: el total de puntos de ingreso no es la suma de los tipos', [m.EP[0], m.EA[0], m.EL[0], m.EM2[0]]);
  if (n('ED') > n('ED', 2)) return ambiguo('contradiccion: la demora mínima supera a la máxima', [m.ED[0]]);
  return {
    visa: { estado: 'ok', valor: { requerida: 'si', dias: n('E1'), usd_una_entrada: n('E1', 2), usd_multiple: n('EM', 2), demora_min: n('ED'), demora_max: n('ED', 2), puntos_ingreso: n('EP'), phu_quoc_dias: n('PQ') },
      evidencia: [m.ET[0], m.E1[0], m.EM[0], m.ED[0], m.IV[1], m.IR[0], m.EP[0], m.EG[1], m.PQ[0], m.PN[0]].map(recortar) },
    pasaporte: { estado: 'ok', valor: { meses_min: n('TP'), paginas_min: n('TP', 2) }, evidencia: [m.TP[0], m.TR[0]].map(recortar) }
  };
}

// Pura. `sobre` = JSON { turismo, inmigracion } que arma leerPagina.
function extraer(sobre, fuente = {}) {
  let s;
  try { s = JSON.parse(sobre); } catch { s = null; }
  const r = s === null || typeof s !== 'object' || PAGINAS.some(p => typeof s[p] !== 'string') ? ambiguo('no_reconocido: lectura sin las dos páginas') : extraerCampos(s);
  const campos = r.visa ? r : { visa: r, pasaporte: r };
  return { estado: campos.visa.estado, fuente: { ...fuente, contenido_sha256: createHash('sha256').update(String(sobre)).digest('hex') }, campos };
}

const claves = (o, l) => o !== null && typeof o === 'object' && Object.keys(o).sort().join(',') === [...l].sort().join(',');
const FIJOS = Object.freeze({ uruguay_en_listas_de_exencion: 'no', evisa_nacionalidades: 'todas', evisa_se_pide: 'fuera_de_vietnam', evisa_portal: PORTAL, evisa_pago: 'electronico_sin_devolucion_si_se_rechaza',
  phu_quoc_ingreso: 'vuelo_internacional_directo_o_transito_internacional', phu_quoc_alcance: 'solo_la_isla', pasaporte_validez_desde: 'fecha_de_ingreso' });
// Nombre del hecho → [campo, valor extraído, mínimo, máximo].
const NUMEROS = Object.freeze({ evisa_vigencia_dias_max: ['visa', 'dias', 1, 365], evisa_una_entrada_usd: ['visa', 'usd_una_entrada', 1, 999], evisa_multiple_usd: ['visa', 'usd_multiple', 1, 999],
  evisa_demora_dias_habiles_min: ['visa', 'demora_min', 1, 60], evisa_demora_dias_habiles_max: ['visa', 'demora_max', 1, 60], evisa_puntos_ingreso: ['visa', 'puntos_ingreso', 1, 500],
  phu_quoc_dias_max: ['visa', 'phu_quoc_dias', 1, 180], pasaporte_meses_min: ['pasaporte', 'meses_min', 1, 12], pasaporte_paginas_min: ['pasaporte', 'paginas_min', 1, 10] });

// Pura. Acepta los valores extraídos ({ visa, pasaporte }) o hechos ya normalizados.
function normalizarHechos(l) {
  const no = campo => ({ ok: false, campo }), guardados = l?.esquema === ESQUEMA_HECHOS;
  if ((guardados ? l.visa_requerida : l?.visa?.requerida) !== 'si') return no('visa');
  const hechos = { esquema: ESQUEMA_HECHOS, contexto: { ...CONTEXTO }, visa_requerida: 'si', ...FIJOS };
  for (const [k, [campo, origen, min, max]] of Object.entries(NUMEROS)) {
    const v = guardados ? l[k] : l[campo]?.[origen];
    if (!Number.isInteger(v) || v < min || v > max) return no(campo);
    hechos[k] = v;
  }
  if (hechos.evisa_demora_dias_habiles_min > hechos.evisa_demora_dias_habiles_max) return no('visa');
  if (guardados && (Object.keys(FIJOS).some(k => l[k] !== FIJOS[k]) || !claves(l.contexto, Object.keys(CONTEXTO)) || Object.keys(CONTEXTO).some(k => l.contexto[k] !== CONTEXTO[k]))) return no('visa');
  return { ok: true, hechos };
}

// Dos consultas en orden fijo. Si alguna falla, la fuente no está disponible.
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
  return { tipo: 'respuesta', html: JSON.stringify(cuerpos), recibida_en: ultima.recibida_en, diagnostico };
}

module.exports = { URL_PAGINA, URLS, PAGINAS, HOSTS, PORTAL, FUENTE_NOMBRE, ESQUEMA_HECHOS, CAMPOS, CONTEXTO, ANCLAS, VARIABLE, huella, segmentos, extraer, normalizarHechos, leerPagina };
