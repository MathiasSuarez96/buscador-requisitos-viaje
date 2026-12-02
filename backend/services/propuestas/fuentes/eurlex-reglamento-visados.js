/**
 * Fuente de solo lectura: Reglamento (UE) 2018/1806 (lista de terceros países cuyos nacionales están
 * sometidos a la obligación de visado y lista de los exentos), texto CONSOLIDADO VIGENTE en español,
 * en EUR-Lex (eur-lex.europa.eu, Oficina de Publicaciones de la UE). Respalda la VISA de estancia corta
 * para nacionales de Uruguay en los Estados miembros que aplican el reglamento.
 *
 * Contexto: NACIONALIDAD uruguaya. No dice documento, motivo ni actividad: no se publica nada de eso.
 *
 * Una lectura hace DOS consultas:
 *  1. la ficha del acto (CELEX 32018R1806), que indica la versión consolidada vigente: tiene que haber
 *     EXACTAMENTE una marca `currentConsLeg` con la fecha DD/MM/AAAA, y esa fecha tiene que ser la más
 *     reciente de todas las versiones consolidadas listadas (CELEX 02018R1806-AAAAMMDD);
 *  2. el texto HTML de esa versión, que tiene que identificarse como «02018R1806 — ES — DD.MM.AAAA».
 * Si la versión vigente no se puede determinar, la lectura es ambigua (no se adivina otra). Una respuesta
 * 200 sin el identificador del acto (p. ej. una página de desafío) es fuente no disponible.
 *
 * Qué sostiene el dato (revisión del 01/12/2026: la entrada de Uruguay y el título del anexo NO alcanzan):
 *  - NORMA OPERATIVA, anclada: artículo 4, apartado 1 («… estarán exentos … para estancias no superiores
 *    a N días por período de P días.»). La duración sale de ahí y se coteja con el título del Anexo II
 *    («… INFERIORES A N DÍAS POR PERÍODO DE P DÍAS»): si no coinciden, duraciones contradictorias → ambiguo.
 *  - artículo 6, apartado 3, anclado: cada Estado puede exceptuar de la exención a quien ejerza una
 *    actividad remunerada (lo dice la descripción).
 *  - la ÚNICA mención de Uruguay en TODO el documento: un párrafo exactamente «Uruguay» en «1. ESTADOS»
 *    del Anexo II (con nota, en otro anexo o sección, repetida o ausente → ambiguo).
 *  - CONDICIONES GENERALES, lista cerrada: todo el resto del texto de la parte dispositiva, del Anexo II y
 *    de las notas al pie que ambas citan tiene que ser idéntico al revisado
 *    (textos-conocidos/eurlex-reglamento-2018-1806.json, huellas de la versión 30.12.2025). Un texto
 *    nuevo, cambiado o suprimido —aunque no nombre a Uruguay, p. ej. «la exención solo se aplica a
 *    pasaportes biométricos»— deja la lectura ambigua. No se interpreta ni se usan listas de palabras.
 *    Costo aceptado: un cambio en la entrada de OTRO país también va a revisión humana; quien revisa
 *    actualiza las huellas en un commit propio, después de leer el cambio.
 *  Fuera de la lista cerrada (no sostienen el dato de Uruguay): Anexo I (países con visado; Uruguay
 *  ahí ya cambia el recuento de menciones), Anexos III y IV (tablas de derogación y correspondencia).
 * Límite conocido: EUR-Lex consolida con demora. Un acto que modifique el reglamento y aún no esté
 * consolidado no se ve; la versión consolidada usada queda en la evidencia.
 *
 * Reutilización: Decisión 2011/833/UE (reutilización de documentos de la Comisión, citando la fuente).
 * Igual se publica redacción propia, se enlaza la ficha y se guardan fragmentos breves.
 *
 * - leerPagina(): dos consultas GET (lectura-http-oficial.js), host eur-lex.europa.eu.
 * - extraer(sobre): pura. Campo 'visa' ({ requerida: 'no', estancia_dias, periodo_dias, excepcion_remunerada }).
 * - normalizarHechos(valores): pura. 'eurlex-reglamento-2018-1806-hechos-v2'.
 * - huellasConocidas(html): pura; solo para regenerar la lista cerrada tras una revisión humana.
 */
const { createHash } = require('node:crypto');
const { leerPaginaOficial, recortar, texto, segmentosTexto } = require('./lectura-http-oficial');

const URL_PAGINA = 'https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32018R1806';
const HOST_OFICIAL = 'eur-lex.europa.eu';
const URL_CONSOLIDADO = /^https:\/\/eur-lex\.europa\.eu\/legal-content\/ES\/TXT\/HTML\/\?uri=CELEX:02018R1806-(\d{8})$/;
const urlConsolidado = v => `https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:02018R1806-${v}`;
const FUENTE_NOMBRE = 'EUR-Lex: Reglamento (UE) 2018/1806 (versión consolidada)';
const AGENTE = 'buscador-requisitos-viaje/adaptador-eurlex-reglamento-visados';
const ESQUEMA_HECHOS = 'eurlex-reglamento-2018-1806-hechos-v2';
const CAMPOS = Object.freeze(['visa']);
const CONTEXTO = Object.freeze({ nacionalidad: 'UY' });

const TITULO_ACTO = 'REGLAMENTO (UE) 2018/1806 DEL PARLAMENTO EUROPEO Y DEL CONSEJO';
const ART4_1 = /^Los nacionales de los terceros países enumerados en la lista del anexo II estarán exentos de la obligación prevista en el artículo 3, apartado 1, para estancias no superiores a (\d{1,3}) días por período de (\d{1,3}) días\.$/;
const ART6_3 = 'Los Estados miembros podrán establecer excepciones a la exención de visado establecida en el artículo 4 para las personas que ejerzan una actividad remunerada durante su estancia.';
// Textos revisados a mano (versión consolidada 30.12.2025) que no se validan con redacción anclada.
const CONOCIDOS = require('./textos-conocidos/eurlex-reglamento-2018-1806.json');
const TITULO_ANEXO_II = /^LISTA DE TERCEROS PAÍSES CUYOS NACIONALES ESTÁN EXENTOS DE LA OBLIGACIÓN DE VISADO PARA CRUZAR LAS FRONTERAS EXTERIORES DE LOS ESTADOS MIEMBROS PARA ESTANCIAS INFERIORES A (\d{1,3}) DÍAS POR PERÍODO DE (\d{1,3}) DÍAS$/;

const ambiguo = (motivo, ev = []) => ({ estado: 'ambiguo', valor: null, evidencia: ev.map(recortar), motivo });
const aaaammdd = ddmmaaaa => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ddmmaaaa); return m ? `${m[3]}${m[2]}${m[1]}` : null; };

// Pura. Versión consolidada vigente según la ficha del acto.
function versionVigente(html) {
  const marcas = [...String(html).matchAll(/<span\b[^>]*\bid="currentConsLeg"[^>]*>([^<]*)<\/span>/g)].map(m => m[1].trim());
  if (marcas.length !== 1) return { enlace: null, motivo: `hay ${marcas.length} marcas de versión vigente (se esperaba una)` };
  const vigente = aaaammdd(marcas[0]);
  if (vigente === null) return { enlace: null, motivo: 'la marca de versión vigente no es una fecha DD/MM/AAAA' };
  const listadas = [...new Set([...String(html).matchAll(/data-celex="02018R1806-(\d{8})"/g)].map(m => m[1]))].sort();
  if (!listadas.includes(vigente)) return { enlace: null, motivo: 'la versión vigente no está entre las versiones consolidadas listadas' };
  if (listadas[listadas.length - 1] !== vigente) return { enlace: null, motivo: 'hay una versión consolidada listada más reciente que la marcada como vigente' };
  return { version: vigente, enlace: urlConsolidado(vigente) };
}

// Párrafos <p class="…">…</p> del texto consolidado, en orden, con su texto plano.
const parrafos = html => [...String(html).matchAll(/<p\b[^>]*\bclass="([^"]*)"[^>]*>([\s\S]*?)<\/p>/g)].map(m => ({ clase: m[1].trim(), texto: texto(m[2]).normalize('NFC') }));
const segs = marcado => segmentosTexto(marcado).map(t => t.normalize('NFC'));
const huella = t => createHash('sha256').update(t).digest('hex').slice(0, 16);
// Posición de la única aparición de `re` (con /g); -1 si no hay exactamente una.
const unica = (html, re) => { const ms = [...html.matchAll(re)]; return ms.length === 1 ? ms[0].index : -1; };
const RE = Object.freeze({
  art1: /<div\b[^>]*\bclass="eli-subdivision"[^>]*\bid="art_1"/g,
  art4: /<div\b[^>]*\bclass="eli-subdivision"[^>]*\bid="art_4"/g,
  art5: /<div\b[^>]*\bclass="eli-subdivision"[^>]*\bid="art_5"/g,
  anexoI: /<p\b[^>]*\bclass="title-annex-1"[^>]*>\s*ANEXO\s+I\s*<\/p>/g,
  anexoII: /<p\b[^>]*\bclass="title-annex-1"[^>]*>\s*ANEXO\s+II\s*<\/p>/g,
  anexoIII: /<p\b[^>]*\bclass="title-annex-1"[^>]*>\s*ANEXO\s+III\s*<\/p>/g
});

// Pura. Las partes que sostienen el dato, segmentadas: la parte dispositiva (artículos), el artículo 4,
// el Anexo II y las notas al pie que la parte dispositiva y el Anexo II citan. null si no se pueden
// delimitar sin dudas (marcas repetidas, ausentes o fuera de orden, nota citada que no está).
function partes(html) {
  const h = String(html);
  const pos = Object.fromEntries(Object.entries(RE).map(([k, re]) => [k, unica(h, re)]));
  const orden = ['art1', 'art4', 'art5', 'anexoI', 'anexoII', 'anexoIII'];
  if (orden.some(k => pos[k] === -1) || orden.some((k, i) => i > 0 && pos[orden[i - 1]] >= pos[k])) return null;
  const dispositiva = h.slice(pos.art1, pos.anexoI), anexo = h.slice(pos.anexoII, pos.anexoIII);
  const ids = [...new Set([...`${dispositiva}${anexo}`.matchAll(/href="#(E\d{4})"/g)].map(m => m[1]))].sort();
  const notasHtml = [...h.matchAll(/<p\b[^>]*\bclass="footnote"[^>]*>[\s\S]*?<\/p>/g)].map(m => m[0]);
  const notas = [];
  for (const id of ids) {
    const n = notasHtml.filter(x => x.includes(`id="${id}"`));
    if (n.length !== 1) return null;
    notas.push(texto(n[0]).normalize('NFC'));
  }
  return { dispositiva: segs(dispositiva), art4: segs(h.slice(pos.art4, pos.art5)), anexo: segs(anexo), notas };
}

// Pura. Huellas (multiconjunto ordenado) de todo lo que NO se valida con una redacción anclada.
// Genera textos-conocidos/eurlex-reglamento-2018-1806.json SOLO después de revisar a mano una versión
// consolidada nueva (nunca para «hacer pasar» una lectura ambigua sin leerla).
function huellasNoValidadas(p) {
  const sin = (lista, ...fuera) => { const r = [...lista]; for (const f of fuera) { const i = r.indexOf(f); if (i !== -1) r.splice(i, 1); } return r; };
  return {
    dispositiva: sin(p.dispositiva, p.dispositiva.find(t => ART4_1.test(t))).map(huella).sort(),
    anexo_ii: sin(p.anexo, p.anexo.find(t => TITULO_ANEXO_II.test(t)), 'Uruguay').map(huella).sort(),
    notas: p.notas.map(huella).sort()
  };
}
const huellasConocidas = html => { const p = partes(html); return p === null ? null : huellasNoValidadas(p); };

// Diferencia de multiconjuntos: textos nuevos o cambiados, y textos conocidos que faltan.
function diferencias(actuales, conocidas) {
  const resto = [...conocidas];
  let nuevas = 0;
  for (const h of actuales) { const i = resto.indexOf(h); if (i === -1) nuevas++; else resto.splice(i, 1); }
  return { nuevas, faltan: resto.length };
}

function extraerDelTexto(html, version) {
  const ps = parrafos(html);
  const fecha = `${version.slice(6, 8)}.${version.slice(4, 6)}.${version.slice(0, 4)}`;
  const refs = ps.filter(p => p.clase === 'reference');
  if (refs.length !== 1 || !new RegExp(`^02018R1806 — ES — ${fecha.replace(/\./g, '\\.')} — \\d{3}\\.\\d{3}$`).test(refs[0].texto)) {
    return ambiguo(`no_reconocido: el texto no se identifica como la versión consolidada ${fecha} en español`, refs.slice(0, 1).map(p => p.texto));
  }
  // El título se repite (portada del texto consolidado y del acto base): el primero tiene que ser este.
  if (ps.find(p => p.clase === 'title-doc-first')?.texto !== TITULO_ACTO) return ambiguo('no_reconocido: el texto no empieza con el título del Reglamento (UE) 2018/1806');
  const anexos = ps.map((p, i) => ({ ...p, i })).filter(p => p.clase === 'title-annex-1');
  const a2 = anexos.filter(p => p.texto === 'ANEXO II');
  if (a2.length !== 1) return ambiguo(`no_reconocido: hay ${a2.length} títulos «ANEXO II» (se esperaba uno)`);
  const inicio = a2[0].i;
  const titulo = ps[inicio + 1], seccion = ps[inicio + 2];
  const m = titulo && titulo.clase === 'title-gr-seq-level-1' ? titulo.texto.match(TITULO_ANEXO_II) : null;
  if (!m) return ambiguo('no_reconocido: el Anexo II no lleva el título de la lista de exentos con la redacción admitida', titulo ? [titulo.texto] : []);
  if (!seccion || seccion.clase !== 'title-gr-seq-level-2' || seccion.texto !== '1. ESTADOS') return ambiguo('no_reconocido: el Anexo II no empieza por la sección «1. ESTADOS»');
  const finIdx = ps.findIndex((p, i) => i > inicio + 2 && (p.clase === 'title-gr-seq-level-2' || p.clase === 'title-annex-1'));
  const fin = finIdx === -1 ? ps.length : finIdx;
  // Uruguay en TODO el documento (también fuera de párrafos: notas, tablas, títulos).
  const menciones = (texto(html).match(/urugu/gi) ?? []).length;
  const urug = ps.map((p, i) => ({ ...p, i })).filter(p => /urugu/i.test(p.texto));
  if (menciones !== 1 || urug.length !== 1) return ambiguo(`sin_evidencia: Uruguay aparece ${menciones} veces en el texto (se esperaba una)`, urug.slice(0, 3).map(p => p.texto));
  const [u] = urug;
  if (u.i <= inicio + 2 || u.i >= fin) return ambiguo('no_reconocido: Uruguay no está en la sección «1. ESTADOS» del Anexo II (lista de exentos)', [u.texto]);
  if (u.clase !== 'norm' || u.texto !== 'Uruguay') return ambiguo(`condicionada: la entrada de Uruguay dice «${u.texto.slice(0, 40)}»; solo se admite «Uruguay» sin notas`, [u.texto]);

  // Norma operativa: artículo 4, apartado 1 (exención y duración), con redacción anclada, cotejada con
  // el título del Anexo II.
  const p = partes(html);
  if (p === null) return ambiguo('no_reconocido: no se pueden delimitar los artículos, los anexos o sus notas');
  const a4 = p.art4.filter(t => /^Los nacionales de los terceros países enumerados en la lista del anexo II\b/.test(t));
  if (a4.length !== 1 || p.dispositiva.filter(t => t === a4[0]).length !== 1) return ambiguo(`sin_evidencia: el artículo 4, apartado 1, aparece ${a4.length} veces (se esperaba una)`);
  const n = a4[0].match(ART4_1);
  if (!n) return ambiguo('no_reconocido: el artículo 4, apartado 1, no tiene la redacción admitida', [a4[0]]);
  if (n[1] !== m[1] || n[2] !== m[2]) {
    return ambiguo(`condicionada: duraciones contradictorias: el artículo 4 dice ${n[1]} días por período de ${n[2]} y el título del Anexo II ${m[1]} por período de ${m[2]}`, [a4[0], titulo.texto]);
  }
  if (p.anexo.filter(t => TITULO_ANEXO_II.test(t)).length !== 1 || p.anexo.filter(t => t === 'Uruguay').length !== 1) return ambiguo('no_reconocido: el título o la entrada de Uruguay no aparecen una sola vez en el Anexo II');
  if (p.dispositiva.filter(t => t === ART6_3).length !== 1) return ambiguo('no_reconocido: el artículo 6, apartado 3 (excepción por actividad remunerada), no aparece con la redacción admitida');
  // Condiciones generales: todo el resto de la parte dispositiva, del Anexo II y de las notas que citan
  // tiene que ser texto conocido (revisado). Un texto nuevo, cambiado o suprimido puede condicionar la
  // exención aunque no nombre a Uruguay: no se interpreta, queda ambiguo.
  const h = huellasNoValidadas(p);
  const cambios = ['dispositiva', 'anexo_ii', 'notas'].map(k => [k, diferencias(h[k], CONOCIDOS[k])]).filter(([, x]) => x.nuevas || x.faltan);
  if (cambios.length) {
    return ambiguo(`condicionada: texto normativo nuevo, cambiado o suprimido respecto del revisado (${cambios.map(([k, x]) => `${k}: ${x.nuevas} nuevos, ${x.faltan} faltan`).join('; ')}); no se interpreta`, [a4[0]]);
  }
  const ev = [`Anexo II · 1. ESTADOS · ${u.texto}`, a4[0], ART6_3, refs[0].texto];
  return { estado: 'ok', valor: { requerida: 'no', estancia_dias: Number(n[1]), periodo_dias: Number(n[2]), excepcion_remunerada: 'art_6_3' }, evidencia: ev.map(recortar) };
}

// Pura. `sobre` es el JSON que arma leerPagina: { version, enlace, html } o { enlace: null, motivo }.
function extraer(sobre, fuente = {}) {
  const huella = createHash('sha256').update(String(sobre)).digest('hex');
  let s;
  try { s = JSON.parse(sobre); } catch { s = null; }
  const ok = s !== null && typeof s === 'object';
  const m = ok && typeof s.enlace === 'string' ? URL_CONSOLIDADO.exec(s.enlace) : null;
  const visa = !ok ? ambiguo('no_reconocido: lectura sin la forma esperada')
    : s.enlace === null ? ambiguo(`sin_evidencia: ${String(s.motivo).slice(0, 120)}`)
      : !m || m[1] !== s.version || typeof s.html !== 'string' ? ambiguo('no_reconocido: el texto leído no es la versión consolidada indicada en EUR-Lex')
        : extraerDelTexto(s.html, s.version);
  return { estado: visa.estado, fuente: { ...fuente, contenido_sha256: huella }, campos: { visa } };
}

const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

// Pura. Acepta los valores extraídos ({ visa }) o hechos ya normalizados.
function normalizarHechos(l) {
  const v = l?.visa ?? (l?.esquema === ESQUEMA_HECHOS ? { requerida: l.visado_requerido, estancia_dias: l.estancia_corta?.dias, periodo_dias: l.estancia_corta?.periodo_dias,
    excepcion_remunerada: l.excepcion_actividad_remunerada === 'cada_estado_puede_exigir_visado' ? 'art_6_3' : null } : null);
  if (v === null || typeof v !== 'object' || v.requerida !== 'no' || !entero(v.estancia_dias, 1, 365) || !entero(v.periodo_dias, 1, 730) || v.excepcion_remunerada !== 'art_6_3') return { ok: false, campo: 'visa' };
  const c = l.contexto;
  if (Object.hasOwn(l, 'contexto') && (c === null || typeof c !== 'object' || Object.keys(c).length !== 1 || c.nacionalidad !== CONTEXTO.nacionalidad)) return { ok: false, campo: 'visa' };
  if (l?.esquema === ESQUEMA_HECHOS && (l.lista !== 'anexo_ii_exentos' || l.norma !== 'articulo_4_1')) return { ok: false, campo: 'visa' };
  return { ok: true, hechos: { esquema: ESQUEMA_HECHOS, contexto: { ...CONTEXTO }, lista: 'anexo_ii_exentos', norma: 'articulo_4_1', visado_requerido: 'no',
    estancia_corta: { dias: v.estancia_dias, periodo_dias: v.periodo_dias }, excepcion_actividad_remunerada: 'cada_estado_puede_exigir_visado' } };
}

// Una respuesta 200 que no es el documento (por ejemplo, una página de desafío de JavaScript) no se
// confunde con un documento cambiado: es «no es el contenido esperado» → fuente no disponible (exit 4),
// sin publicar. No se intenta resolver ni eludir el desafío.
const noEsElDocumento = (r, marca) => ({ tipo: 'fallo', motivo: 'no_html', diagnostico: { ...r.diagnostico, documento: `sin la marca ${marca}` } });

async function leerPagina({ fetch, ahora, timeoutMs } = {}) {
  const op = { hosts: [HOST_OFICIAL], agente: AGENTE, fetch, ahora, ...(timeoutMs === undefined ? {} : { timeoutMs }) };
  const ficha = await leerPaginaOficial({ ...op, url: URL_PAGINA });
  if (ficha.tipo === 'fallo') return ficha;
  if (!ficha.html.includes('32018R1806')) return noEsElDocumento(ficha, '32018R1806');
  const v = versionVigente(ficha.html);
  if (v.enlace === null) return { ...ficha, html: JSON.stringify(v) };
  const txt = await leerPaginaOficial({ ...op, url: v.enlace });
  const diagnostico = { ...txt.diagnostico, consultado_en: ficha.diagnostico.consultado_en, ficha: { url_final: ficha.diagnostico.url_final, http_status: ficha.diagnostico.http_status } };
  if (txt.tipo === 'fallo') return { ...txt, diagnostico };
  if (!txt.html.includes('02018R1806')) return noEsElDocumento({ diagnostico }, '02018R1806');
  return { tipo: 'respuesta', html: JSON.stringify({ version: v.version, enlace: v.enlace, html: txt.html }), recibida_en: txt.recibida_en, diagnostico };
}

module.exports = { URL_PAGINA, HOST_OFICIAL, FUENTE_NOMBRE, ESQUEMA_HECHOS, CAMPOS, CONTEXTO, ART6_3, versionVigente, huellasConocidas, extraer, normalizarHechos, leerPagina };
