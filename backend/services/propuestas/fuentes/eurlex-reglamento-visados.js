/**
 * Fuente de solo lectura: Reglamento (UE) 2018/1806 (lista de terceros países cuyos nacionales están
 * sometidos a la obligación de visado y lista de los exentos), texto CONSOLIDADO VIGENTE en español,
 * en EUR-Lex (eur-lex.europa.eu, Oficina de Publicaciones de la UE). Respalda la VISA de estancia corta
 * para nacionales de Uruguay en los Estados miembros que aplican el reglamento.
 *
 * Contexto: NACIONALIDAD uruguaya. El Anexo II es la «LISTA DE TERCEROS PAÍSES CUYOS NACIONALES ESTÁN
 * EXENTOS DE LA OBLIGACIÓN DE VISADO PARA CRUZAR LAS FRONTERAS EXTERIORES DE LOS ESTADOS MIEMBROS PARA
 * ESTANCIAS INFERIORES A N DÍAS POR PERÍODO DE P DÍAS». No dice documento, motivo ni actividad: no se
 * publica nada de eso (el artículo 6 permite a cada Estado excepciones, p. ej. para actividades
 * remuneradas; la descripción remite a la fuente para trabajar o para estancias más largas).
 *
 * Una lectura hace DOS consultas:
 *  1. la ficha del acto (CELEX 32018R1806), que indica la versión consolidada vigente: tiene que haber
 *     EXACTAMENTE una marca `currentConsLeg` con la fecha DD/MM/AAAA, y esa fecha tiene que ser la más
 *     reciente de todas las versiones consolidadas listadas (CELEX 02018R1806-AAAAMMDD);
 *  2. el texto HTML de esa versión, que tiene que identificarse como «02018R1806 — ES — DD.MM.AAAA».
 * Si la versión vigente no se puede determinar, la lectura es ambigua (no se adivina otra).
 *
 * Del texto solo cuentan, completos (anclados):
 *  - que el primer título sea el del Reglamento (UE) 2018/1806;
 *  - un único «ANEXO II» seguido del título de la lista de exentos (de ahí N y P) y de «1. ESTADOS»;
 *  - la ÚNICA mención de Uruguay en TODO el documento: un párrafo exactamente «Uruguay» dentro de la
 *    sección «1. ESTADOS» del Anexo II. Con una llamada a nota («Uruguay (n)»), en otro anexo o
 *    sección, repetida o ausente → ambiguo. Nunca se deduce nada de la ausencia de un dato.
 * Límite conocido: EUR-Lex consolida con demora. Un acto que modifique el reglamento y aún no esté
 * consolidado no se ve; la versión consolidada usada queda en la evidencia.
 *
 * Reutilización: Decisión 2011/833/UE (reutilización de documentos de la Comisión, citando la fuente).
 * Igual se publica redacción propia, se enlaza la ficha y se guardan fragmentos breves.
 *
 * - leerPagina(): dos consultas GET (lectura-http-oficial.js), host eur-lex.europa.eu.
 * - extraer(sobre): pura. Campo 'visa' ({ requerida: 'no', estancia_dias, periodo_dias }).
 * - normalizarHechos(valores): pura. 'eurlex-reglamento-2018-1806-hechos-v1'.
 */
const { createHash } = require('node:crypto');
const { leerPaginaOficial, recortar, texto } = require('./lectura-http-oficial');

const URL_PAGINA = 'https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32018R1806';
const HOST_OFICIAL = 'eur-lex.europa.eu';
const URL_CONSOLIDADO = /^https:\/\/eur-lex\.europa\.eu\/legal-content\/ES\/TXT\/HTML\/\?uri=CELEX:02018R1806-(\d{8})$/;
const urlConsolidado = v => `https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:02018R1806-${v}`;
const FUENTE_NOMBRE = 'EUR-Lex: Reglamento (UE) 2018/1806 (versión consolidada)';
const AGENTE = 'buscador-requisitos-viaje/adaptador-eurlex-reglamento-visados';
const ESQUEMA_HECHOS = 'eurlex-reglamento-2018-1806-hechos-v1';
const CAMPOS = Object.freeze(['visa']);
const CONTEXTO = Object.freeze({ nacionalidad: 'UY' });

const TITULO_ACTO = 'REGLAMENTO (UE) 2018/1806 DEL PARLAMENTO EUROPEO Y DEL CONSEJO';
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
  const ev = [`Anexo II · 1. ESTADOS · ${u.texto}`, titulo.texto, refs[0].texto];
  return { estado: 'ok', valor: { requerida: 'no', estancia_dias: Number(m[1]), periodo_dias: Number(m[2]) }, evidencia: ev.map(recortar) };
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
  const v = l?.visa ?? (l?.esquema === ESQUEMA_HECHOS ? { requerida: l.visado_requerido, estancia_dias: l.estancia_corta?.dias, periodo_dias: l.estancia_corta?.periodo_dias } : null);
  if (v === null || typeof v !== 'object' || v.requerida !== 'no' || !entero(v.estancia_dias, 1, 365) || !entero(v.periodo_dias, 1, 730)) return { ok: false, campo: 'visa' };
  const c = l.contexto;
  if (Object.hasOwn(l, 'contexto') && (c === null || typeof c !== 'object' || Object.keys(c).length !== 1 || c.nacionalidad !== CONTEXTO.nacionalidad)) return { ok: false, campo: 'visa' };
  if (l?.esquema === ESQUEMA_HECHOS && l.lista !== 'anexo_ii_exentos') return { ok: false, campo: 'visa' };
  return { ok: true, hechos: { esquema: ESQUEMA_HECHOS, contexto: { ...CONTEXTO }, lista: 'anexo_ii_exentos', visado_requerido: 'no',
    estancia_corta: { dias: v.estancia_dias, periodo_dias: v.periodo_dias } } };
}

async function leerPagina({ fetch, ahora, timeoutMs } = {}) {
  const op = { hosts: [HOST_OFICIAL], agente: AGENTE, fetch, ahora, ...(timeoutMs === undefined ? {} : { timeoutMs }) };
  const ficha = await leerPaginaOficial({ ...op, url: URL_PAGINA });
  if (ficha.tipo === 'fallo') return ficha;
  const v = versionVigente(ficha.html);
  if (v.enlace === null) return { ...ficha, html: JSON.stringify(v) };
  const txt = await leerPaginaOficial({ ...op, url: v.enlace });
  const diagnostico = { ...txt.diagnostico, consultado_en: ficha.diagnostico.consultado_en, ficha: { url_final: ficha.diagnostico.url_final, http_status: ficha.diagnostico.http_status } };
  if (txt.tipo === 'fallo') return { ...txt, diagnostico };
  return { tipo: 'respuesta', html: JSON.stringify({ version: v.version, enlace: v.enlace, html: txt.html }), recibida_en: txt.recibida_en, diagnostico };
}

module.exports = { URL_PAGINA, HOST_OFICIAL, FUENTE_NOMBRE, ESQUEMA_HECHOS, CAMPOS, CONTEXTO, versionVigente, extraer, normalizarHechos, leerPagina };
