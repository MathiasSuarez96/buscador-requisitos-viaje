/**
 * Fuente de solo lectura: visa y pasaporte para turismo en Camboya. Tres páginas oficiales y una imagen:
 *   general     Embajada de Camboya en Bangkok, «Apply for Visa»: formas de obtener la visa, puntos de ingreso de cada una,
 *               cruces con Tailandia y pasaporte.
 *   turismo     La misma embajada, «Tourist Visa (Type T)»: vigencia, entradas, estadía y prórroga; y arancel y demora
 *               del trámite PRESENCIAL en esa embajada. No valen para el portal en línea, la visa al llegar ni otras embajadas.
 *   exenciones  Embajada de Camboya en Londres: lista de países exentos de la Cancillería, al 28/02/2025.
 *
 * El portal de la e-Visa (control «no soy un robot») y mfaic.gov.kh (rechaza lectores automáticos) no se leen.
 *
 * - Necesidad de visa: la lista de exenciones es una IMAGEN. Se leyó a mano el 30/12/2026: Uruguay está exento solo con
 *   pasaporte diplomático u oficial. En cada lectura se descarga y se compara el SHA-256 de sus bytes con el de la imagen
 *   revisada (scripts/fixtures/camboya-visa/). Otros bytes, otra URL, descarga fallida o imagen ausente → ambiguo.
 * - Si una página nombra a Uruguay en el texto → ambiguo: puede haber una regla propia.
 * - Estadía, prórroga, demora y meses de pasaporte aparecen más de una vez; tienen que coincidir.
 *
 * Cuentan solo los textos anclados completos, una vez cada uno. Dentro del contenido, todos los textos tienen que ser
 * los conocidos al 30/12/2026 y estar EN EL MISMO ORDEN (textos-conocidos/camboya-visa.json). Así cada punto de ingreso
 * cuenta solo dentro de su sección: uno nuevo, quitado, repetido o movido a otra sección → ambiguo. Fuera del contenido (menús, pie) solo se controla que no haya textos nuevos,
 * salvo la frase propia de WordPress.com, que cambia entre lecturas.
 *
 * - leerPagina(): tres GET y la imagen.  - extraer(sobre): pura. Campos 'visa' y 'pasaporte'.
 * - normalizarHechos(valores): pura. 'camboya-visa-hechos-v1'.
 */
const { createHash } = require('node:crypto');
const { leerPaginaOficial, recortar, segmentosTexto, interiorDiv } = require('./lectura-http-oficial');

const HOSTS = Object.freeze(['cambodiaembassyinthailand.wordpress.com', 'www.cambodiaembassyuk.org']);
const URL_PAGINA = 'https://cambodiaembassyinthailand.wordpress.com/consular-services/visa/';
const URLS = Object.freeze({ general: URL_PAGINA, turismo: `${URL_PAGINA}t/`, exenciones: 'https://www.cambodiaembassyuk.org/visa-exemption/' });
const PAGINAS = Object.freeze(Object.keys(URLS));
const FUENTE_NOMBRE = 'Embajadas de Camboya en Bangkok y en Londres';
const AGENTE = 'buscador-requisitos-viaje/adaptador-camboya-visa';
const ESQUEMA_HECHOS = 'camboya-visa-hechos-v1';
const CAMPOS = Object.freeze(['visa', 'pasaporte']);
const CONTEXTO = Object.freeze({ nacionalidad: 'UY', documento: 'pasaporte ordinario', motivo: 'turismo' });
const PORTAL = 'https://www.evisa.gov.kh';
const PASAPORTE = /^⚠️ Important Requirement: Across all three application channels, your passport must be valid for at least (\d{1,2}) months beyond your intended date of entry into Cambodia\.$/u;

// Cada ancla: página, comienzo que la identifica (también si cambió el resto) y redacción completa admitida.
const ANCLAS = Object.freeze({
  GE: { pagina: 'general', inicio: /^ℹ️ Effective /u, texto: /^ℹ️ Effective October 3, 2026, the Embassy has amended the visa issuance from physical sticker visa to digital electronic visa \(eVisa\)$/u },
  GC: { pagina: 'general', inicio: /^Applicant can obtain/i, texto: /^Applicant can obtain a Cambodian visa through any of the following three channels:$/ },
  GT: { pagina: 'general', inicio: /^Available for visa/i, texto: /^Available for visa T \(Tourist\) and E \(Ordinary\) only$/ },
  GP: { pagina: 'general', inicio: /^Portal:/i, texto: /^Portal: Apply directly online at (www\.[a-z0-9.-]+[a-z])$/ },
  GN: { pagina: 'general', inicio: /^ℹ️ Note:/u, texto: /^ℹ️ Note: All other checkpoints are available for In-Person Application \(apply at the Embassy\) only\.$/u },
  GO: { pagina: 'general', inicio: /^Location: Available upon arrival/i, texto: /^Location: Available upon arrival at designated international airports and major border checkpoints across Cambodia\.$/ },
  GM: { pagina: 'general', inicio: /^⚠️ Important Requirement:/u, texto: PASAPORTE },
  GA: { pagina: 'general', inicio: /^Important Note for Air Travelers/i, texto: /^Important Note for Air Travelers : Please check with your airline before departure to confirm if they permit boarding without a pre-approved visa\.$/ },
  GK: { pagina: 'general', inicio: /^\*During the recent/i, texto: /^\*During the recent Cambodia–Thailand conflict, Cambodia officially announced the closure of all border crossings with Thailand in mid-December 2025 \.$/ },
  GV: { pagina: 'general', inicio: /^\(through \d+ international border checkpoints\):/i, texto: /^\(through (\d{1,2}) international border checkpoints\):$/ },
  GW: { pagina: 'general', inicio: /^Cambodia can be reached by boat/i, texto: /^Cambodia can be reached by boat\/ship from neighboring countries and the world\. The Sihanouk International Seaport and the Phnom Penh International Port are two main gateways to Cambodia\. (Visas upon arrival are available only at the Phnom Penh International Port, but they are not available at the Sihanouk International Seaport\.)$/ },
  GX: { pagina: 'general', inicio: /^The Tourist \(T\) visa can request/i, texto: /^The Tourist \(T\) visa can request to be extended for one month only at the Immigration Department in front of the Phnom Penh Airport\.$/ },
  TV: { pagina: 'turismo', inicio: /^🎟️ Electronic visa/u, texto: /^🎟️ Electronic visa \(eVisa\) is valid for (\d{1,2}) months with single entry$/u },
  TS: { pagina: 'turismo', inicio: /^📅 \d+ months? stay/u, texto: /^📅 (\d{1,2}) month stay permit in Cambodia upon arrival$/u },
  TB: { pagina: 'turismo', inicio: /^\(Must enter Cambodia/i, texto: /^\(Must enter Cambodia before the visa expiry date\)$/ },
  TF: { pagina: 'turismo', inicio: /^💲 Visa Fee/u, texto: /^💲 Visa Fee: USD \$(\d{1,4}) \(Non-refundable\)$/u },
  TM: { pagina: 'turismo', inicio: /^⚠️ Important Requirement:/u, texto: PASAPORTE },
  TP: { pagina: 'turismo', inicio: /^The original passport must be presented/i, texto: /^The original passport must be presented at the Royal Embassy of Cambodia in Bangkok on the date of submission for verification and will be returned the same day\.$/ },
  TD: { pagina: 'turismo', inicio: /^📝 Standard Processing Time/u, texto: /^📝 Standard Processing Time: At least (\d{1,2}) working days to issue the eVisa certificate$/u },
  TI: { pagina: 'turismo', inicio: /^ℹ️ Important: The/u, texto: /^ℹ️ Important: The (\d{1,2})-day processing time starts after the Embassy finishes reviewing and submitting your application into the eVisa system and you will receive the system notification email from eVisa system\.$/u },
  TE: { pagina: 'turismo', inicio: /^📅 Extension Eligibility/u, texto: /^📅 Extension Eligibility: A Tourist Visa is single entry only and allows a stay of up to (\d{1,3}) days from the date of entry into Cambodia\.$/u },
  TX: { pagina: 'turismo', inicio: /^🔄 How to Extend/u, texto: /^🔄 How to Extend: You may request a one-time extension for an additional (\d{1,3}) days directly at the General Department of Immigration in Cambodia before your current permit expires\.$/u },
  XL: { pagina: 'exenciones', inicio: /^List of Visa Exemption/i, texto: /^List of Visa Exemption between Cambodia and other Countries$/ }
});
const WP = 'https://cambodiaembassyinthailand.wordpress.com/wp-content/uploads/';
// Lista de exenciones revisada a mano: «As of 28 Feb 2025», fila 42, Uruguay: Diplomatic 30 days, Official 30 days, Normal «-».
const IMAGEN = Object.freeze({ url: 'https://www.cambodiaembassyuk.org/wp-content/uploads/2025/05/Visa-Exemption-Between-Cambodia-and-Other-Countries-scaled-e1746215386936.png',
  sha256: '9f46e19810ec09ceb8ce1b55f6c2b091dd50a54bdd6f257e94b19dcca9d70d62', bytes_maximos: 1024 * 1024 });
// Contenido de cada página: apertura del contenedor y los medios admitidos. La imagen de exenciones exige su URL exacta.
const CONTENIDO = Object.freeze({
  general: { apertura: /<div class="entry-content">/gi, medios: ['https://lh3.googleusercontent.com/MsdUxAVCnkMsovjhzjZC8IX_6f5AbgAz_Me6vrMUWVBO2TQh2BHCWd-KV4wHhqH0=w0',
    'https://lh3.googleusercontent.com/9x9i2JmVKE7zFQlmYUFXUF2zgNcLvpkMkgGA7kPmI4BBnvv8aJ4IhQLpZACWbUk=w0', 'https://www.canva.com/design/DAFF6OQOuxw/view',
    `${WP}2024/08/e-arrival-brochure-english_inside.jpg`, `${WP}2026/04/679696765_1382336157255048_3333839024571293501_n.jpg`,
    `${WP}2026/04/679852387_1382336087255055_6659603883325569400_n.jpg`, `${WP}2026/11/img_7719.jpg`, `${WP}2023/06/img_0624.jpg`,
    `${WP}2025/03/cambodian-immigration-hotline-system.jpg`, `${WP}2026/11/img_7720.jpg`] },
  turismo: { apertura: /<div class="entry-content">/gi, medios: ['https://drive.google.com/file/d/1FUb9kdpe3NUc-aR0pDY8OBp3m1fWWx_0/preview'] },
  exenciones: { apertura: /<div data-elementor-type="wp-page" [^>]*>/gi, medios: [IMAGEN.url] }
});
const CONOCIDOS = Object.fromEntries(Object.entries(require('./textos-conocidos/camboya-visa.json').huellas)
  .map(([p, h]) => [p, { contenido: h.contenido, marco: new Set(h.marco) }]));
const huella = t => createHash('sha256').update(t).digest('hex').slice(0, 16);
// Frase propia de WordPress.com en el pie: cambia sola entre lecturas. Se admite únicamente fuera del contenido.
const PIE_WORDPRESS = /^(?:(?:Blog|Start a blog|Create a (?:free )?website(?: or blog)?) at|Website Powered by) WordPress\.com\.$/;
// Paso fronterizo con Vietnam numerado en la lista de visa al llegar.
const PASO_VIETNAM = /^\d{1,2}-.+ international border checkpoint \(Cambodian side\) and .+ \(Vietnamese side\)/;

const ambiguo = (motivo, ev = []) => ({ estado: 'ambiguo', valor: null, evidencia: ev.slice(0, 5).map(recortar), motivo });
const visible = html => String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|title)\b[\s\S]*?<\/\1\s*>/gi, ' ');
const segmentos = marcado => segmentosTexto(marcado).map(t => t.normalize('NFC'));

// Pura. { contenido, marco, medios } de una página, o null si el contenido no se puede delimitar.
function partes(p, html) {
  const v = visible(html), aperturas = [...v.matchAll(CONTENIDO[p].apertura)];
  const interior = aperturas.length === 1 ? interiorDiv(v, aperturas[0].index) : null;
  if (interior === null) return null;
  const desde = aperturas[0].index + aperturas[0][0].length;
  return { contenido: segmentos(interior), marco: [...segmentos(v.slice(0, aperturas[0].index)), ...segmentos(v.slice(desde + interior.length))],
    medios: [...interior.matchAll(/<(?:img|iframe|video|object|embed)\b[^>]*>/gi)]
      .map(x => x[0].match(/\ssrc="([^"]*)"/i)?.[1] ?? '')
      .map(url => p === 'exenciones' ? url : url.split('?')[0]) };
}

// { visa, pasaporte } o un único ambiguo que vale para los dos.
function extraerCampos(s) {
  const m = {}, nuevos = [], movidos = [];
  let pasosVietnam = 0;
  for (const p of PAGINAS) {
    const x = partes(p, s[p]);
    if (x === null) return ambiguo(`sin_evidencia: no se puede delimitar el contenido de la página ${p}`);
    if (x.medios.join('\n') !== CONTENIDO[p].medios.join('\n')) return ambiguo(`condicionada: la página ${p} tiene otras imágenes; no se interpretan`, x.medios.filter(u => !CONTENIDO[p].medios.includes(u)));
    const uy = [...x.contenido, ...x.marco].filter(t => /urugua/i.test(t));
    if (uy.length) return ambiguo(`exclusion: la página ${p} ahora nombra a Uruguay; puede haber una regla propia`, uy);
    const anclados = new Map();
    for (const [k, a] of Object.entries(ANCLAS).filter(([, y]) => y.pagina === p)) {
      const indices = x.contenido.flatMap((t, i) => (a.inicio.test(t) ? [i] : []));
      if (indices.length !== 1) return ambiguo(`sin_evidencia: el texto ${k} aparece ${indices.length} veces en ${p}`, indices.map(i => x.contenido[i]));
      m[k] = x.contenido[indices[0]].match(a.texto);
      if (!m[k]) return ambiguo(`no_reconocido: el texto ${k} no tiene la redacción admitida`, [x.contenido[indices[0]]]);
      anclados.set(indices[0], k);
    }
    // Cada texto por su huella y cada ancla por su nombre, en el orden de la página.
    const orden = x.contenido.map((t, i) => anclados.get(i) ?? huella(t)), esperado = CONOCIDOS[p].contenido;
    nuevos.push(...x.contenido.filter((t, i) => !esperado.includes(orden[i])), ...x.marco.filter(t => !PIE_WORDPRESS.test(t) && !CONOCIDOS[p].marco.has(huella(t))));
    const distinto = Array.from({ length: Math.max(orden.length, esperado.length) }, (_, i) => i).find(i => orden[i] !== esperado[i]);
    if (distinto !== undefined) movidos.push(`${p}: ${x.contenido[distinto] ?? '(fin del contenido)'}`);
    if (p === 'general') pasosVietnam = x.contenido.filter(t => PASO_VIETNAM.test(t)).length;
  }
  if (nuevos.length) return ambiguo(`condicionada: hay textos nuevos o cambiados (${nuevos.length}); no se interpretan`, nuevos);
  if (movidos.length) return ambiguo('condicionada: falta un texto conocido, está repetido o cambió de lugar o de sección; no se interpreta', movidos);
  if (s.imagen.sha256 !== IMAGEN.sha256) return ambiguo(s.imagen.sha256 ? 'condicionada: la imagen con la lista de exentos tiene otro contenido; tiene que leerla una persona' : `sin_evidencia: no se pudo descargar la imagen con la lista de exentos (${s.imagen.fallo})`, [IMAGEN.url]);

  const n = k => Number(m[k][1]);
  if (`https://${m.GP[1]}` !== PORTAL) return ambiguo('contradiccion: el portal de la e-Visa no es el oficial conocido', [m.GP[0]]);
  if (n('GM') !== n('TM')) return ambiguo('contradiccion: los meses de validez del pasaporte no coinciden', [m.GM[0], m.TM[0]]);
  if (n('TS') !== 1 || n('TE') !== 30) return ambiguo('contradiccion: la estadía no es de un mes y 30 días a la vez', [m.TS[0], m.TE[0]]);
  if (n('TX') !== 30) return ambiguo('contradiccion: la prórroga no es de un mes y 30 días a la vez', [m.GX[0], m.TX[0]]);
  if (n('TD') !== n('TI')) return ambiguo('contradiccion: la demora no coincide', [m.TD[0], m.TI[0]]);
  if (n('GV') !== pasosVietnam) return ambiguo('contradiccion: la cantidad de pasos con Vietnam no es la de la lista', [m.GV[0]]);
  return {
    visa: { estado: 'ok', valor: { requerida: 'si', vigencia_meses: n('TV'), estadia_dias: n('TE'), prorroga_dias: n('TX'), bangkok_usd: n('TF'), bangkok_demora_min: n('TD'), pasos_vietnam: n('GV') },
      evidencia: [m.GC[0], m.GP[0], m.TV[0], m.TE[0], m.TX[0], m.TF[0], m.TP[0], m.TD[0], m.TI[0], m.GN[0], m.GO[0], m.GK[0], m.GW[1], m.XL[0], `Imagen de la lista de exentos: SHA-256 ${IMAGEN.sha256}`].map(recortar) },
    pasaporte: { estado: 'ok', valor: { meses_min: n('GM') }, evidencia: [recortar(m.GM[0])] }
  };
}

// Pura. `sobre` = JSON { general, turismo, exenciones, imagen: { sha256 } | { fallo } } que arma leerPagina.
function extraer(sobre, fuente = {}) {
  let s;
  try { s = JSON.parse(sobre); } catch { s = null; }
  const r = s === null || typeof s !== 'object' || PAGINAS.some(p => typeof s[p] !== 'string') || s.imagen === null || typeof s.imagen !== 'object' ? ambiguo('no_reconocido: lectura sin las tres páginas y la imagen') : extraerCampos(s);
  const campos = r.visa ? r : { visa: r, pasaporte: r };
  return { estado: campos.visa.estado, fuente: { ...fuente, contenido_sha256: createHash('sha256').update(String(sobre)).digest('hex') }, campos };
}

const claves = (o, l) => o !== null && typeof o === 'object' && Object.keys(o).sort().join(',') === [...l].sort().join(',');
const FIJOS = Object.freeze({ uruguay_exento_con_pasaporte_ordinario: 'no', lista_de_exenciones_al: '2025-02-28', modalidades: 'evisa_en_linea,al_llegar,embajada', evisa_portal: PORTAL,
  entradas: 'una', prorrogas: 'una', embajada_bangkok_arancel_devolucion: 'no', embajada_bangkok_demora_desde: 'fin_de_revision_y_carga_por_la_embajada',
  arancel_y_demora_en_otras_vias: 'sin_confirmar',
  evisa_puntos_de_ingreso: 'aeropuerto_techo_phnom_penh,aeropuerto_siem_reap_angkor,aeropuerto_sihanoukville,bavet_desde_vietnam,tropaeng_kreal_desde_laos',
  al_llegar_puntos_de_ingreso: 'los_tres_aeropuertos,pasos_desde_vietnam,trapaing_kreal_desde_laos,puerto_de_phnom_penh', al_llegar_sin_servicio: 'puerto_de_sihanoukville',
  cruces_terrestres_con_tailandia: 'cerrados', pasaporte_validez_desde: 'fecha_de_ingreso' });
// Nombre del hecho → [campo, valor extraído, mínimo, máximo].
const NUMEROS = Object.freeze({ vigencia_meses: ['visa', 'vigencia_meses', 1, 12], estadia_dias_max: ['visa', 'estadia_dias', 30, 30], prorroga_dias: ['visa', 'prorroga_dias', 30, 30],
  embajada_bangkok_arancel_usd: ['visa', 'bangkok_usd', 1, 999], embajada_bangkok_demora_dias_habiles_min: ['visa', 'bangkok_demora_min', 1, 60], al_llegar_pasos_desde_vietnam: ['visa', 'pasos_vietnam', 1, 30],
  pasaporte_meses_min: ['pasaporte', 'meses_min', 1, 12] });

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
  if (guardados && (Object.keys(FIJOS).some(k => l[k] !== FIJOS[k]) || !claves(l.contexto, Object.keys(CONTEXTO)) || Object.keys(CONTEXTO).some(k => l.contexto[k] !== CONTEXTO[k]))) return no('visa');
  return { ok: true, hechos };
}

// Tres páginas en orden fijo y después la imagen. Si falla una página, la fuente no está disponible. Si falla la imagen, la
// lectura sigue sin su SHA-256 y extraer() la manda a revisión humana.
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
  const png = await leerPaginaOficial({ ...op, url: IMAGEN.url, contenido: 'png', bytesMaximos: IMAGEN.bytes_maximos });
  cuerpos.imagen = png.tipo === 'fallo' ? { fallo: png.motivo } : { sha256: createHash('sha256').update(png.html, 'latin1').digest('hex') };
  paginas.imagen = { url_final: png.diagnostico.url_final, http_status: png.diagnostico.http_status ?? null, ...cuerpos.imagen };
  return { tipo: 'respuesta', html: JSON.stringify(cuerpos), recibida_en: png.recibida_en ?? ultima.recibida_en, diagnostico };
}

module.exports = { URL_PAGINA, URLS, PAGINAS, IMAGEN, HOSTS, PORTAL, FUENTE_NOMBRE, ESQUEMA_HECHOS, CAMPOS, CONTEXTO, ANCLAS, huella, partes, extraer, normalizarHechos, leerPagina };
