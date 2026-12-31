// Camboya: visa y pasaporte (embajadas de Camboya en Bangkok y en Londres).
//  1. Extracción con las tres páginas y la imagen reales y mutaciones (contradicción, contenido nuevo, quitado o movido de
//     sección, otra imagen).
//  2. Adaptador: hechos, caída en cada página, bytes de la imagen, compatibilidad y hechos manipulados.
//  3. Textos exactos del alta; los perfiles de mantenimiento usan las mismas descripciones.
//  4. Entrada publicada con KH y políticas: 18 vigentes + 3 de Camboya = 21, el máximo del cargador.
//  5. Mongo efímero + GET /api/destinos: informe, caída, ambigua e inestable sin escribir; alta con la entrada publicada,
//     repetición sin duplicar; mantenimiento después.
// Nada toca Atlas ni la red (preload solo-loopback). exitCode = 1 hasta la última aserción.
const assert = require('node:assert/strict');
if (!globalThis.__SOLO_LOOPBACK__) throw new Error('Se requiere preload-solo-loopback');
process.exitCode = 1;
const path = require('node:path');
const crypto = require('node:crypto');
const { readFileSync } = require('node:fs');
const mongoose = require('../config/mongoose');
const { ObjectId } = require('mongodb');
const F = require('../services/propuestas/fuentes/camboya-visa');
const ad = require('../services/propuestas/adaptadores/v2/camboya-visa');
const { elegirAdaptadorV2 } = require('../services/propuestas/adaptadores/v2');
const ciclo = require('../services/propuestas/ciclo/ciclo-revalidacion-v2');
const { khVisa, khPasaporte, descripcionKhVisa, descripcionKhPasaporte } = require('../services/propuestas/ciclo/perfiles-camboya');
const { PERFILES, clavePolitica } = require('../services/propuestas/ciclo/perfiles');
const A = require('../services/propuestas/altas/alta-destino-v1');
const { POLITICAS_ALTA } = require('../services/propuestas/altas/perfiles-alta');
const KH = require('../services/propuestas/altas/perfil-alta-camboya');
const R = require('../services/propuestas/ciclo/config-ciclo-real');
const V2 = require('../services/propuestas/aplicar-propuesta-v2');
const { INDICES_DECISION, INDICES_APLICACION } = require('../services/propuestas/indices-propuestas');
const { fechaMontevideo } = require('../services/propuestas/plan-aplicacion-requisito-v2');
const CLI = require('./ciclo-checkmig-v2');
const ALTA = require('./alta-destinos-v1');
const PREPARAR = require('./preparar-autorizaciones-ciclo');

const fx = (...p) => readFileSync(path.join(__dirname, 'fixtures', ...p), 'utf8').replace(/\r\n/g, '\n');
// La imagen revisada, byte a byte. En lectura(), `png` es la respuesta de su descarga.
const PNG = readFileSync(path.join(__dirname, 'fixtures', 'camboya-visa', 'exenciones-lista-2025-02-28.png'));
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
const okPng = (b, tipo = 'image/png') => () => new Response(b, { status: 200, headers: { 'content-type': tipo } });
const REAL = { ...Object.fromEntries(F.PAGINAS.map(p => [p, fx('camboya-visa', `${p}-2026-12-30.html`)])), imagen: { sha256: sha256(PNG) } };
const POLITICA_ALTA = 'alta-camboya@1', POLITICA = 'camboya-visa-uy@1', POLITICA_PAS = 'camboya-pasaporte-uy@1';
// Las 18 políticas cargadas al 30/12/2026.
const VIGENTES = ['checkmig-colombia-obligatoriedad@1', 'govuk-reino-unido-turismo-uy@1', 'alta-auswaertiges-amt-alemania@1', 'auswaertiges-amt-alemania-visa@1', 'govuk-gb-pasaporte-uy@1',
  'embajada-italia-it-visa-uy@1', 'embajada-italia-it-pasaporte-uy@1', 'comision-europea-etias-uy@1', 'argentina-gob-ar-visa-uy@1', 'migraciones-ar-documento-uy@1', 'consulado-chile-cl-visa-uy@1',
  'itamaraty-br-visa-uy@1', 'embajada-tailandia-th-visa-uy@1', 'embajada-china-cn-visa-uy@1', 'embajada-china-cn-pasaporte-uy@1', 'alta-vietnam@1', 'vietnam-evisa-visa-uy@1', 'vietnam-evisa-pasaporte-uy@1'];
const extraer = p => F.extraer(JSON.stringify({ ...REAL, ...p }));
// Reemplazo que falla si no encontró el texto: una mutación que no cambia nada no prueba nada.
const cambiar = (h, de, a) => { const i = h.indexOf(de); assert.ok(i >= 0, `fixture sin ${JSON.stringify(de)}`); return h.slice(0, i) + a + h.slice(i + de.length); };
const en = (pagina, ...pares) => ({ [pagina]: pares.reduce((h, [de, a]) => cambiar(h, de, a), REAL[pagina]) });
const okHtml = h => () => new Response(h, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
const caida = () => new Response('x', { status: 503, headers: { 'content-type': 'text/html' } });
const lectura = (p = {}, png = okPng(PNG)) => [...F.PAGINAS.map(k => okHtml({ ...REAL, ...p }[k])), png];
const leer = async respuestas => {
  const cola = [...respuestas], urls = [];
  const r = await ad.leer({ fetch: async u => { urls.push(String(u)); return cola.shift()(); }, ahora: () => new Date('2026-12-30T16:00:00.000Z') });
  return { ...r, urls };
};
const CUERPO = '<div class="entry-content">', LISTA = 'Visa-Exemption-Between-Cambodia-and-Other-Countries-scaled-e1746215386936.png" srcset';

// Mueve un texto (con su salto de línea) de su lugar a justo antes de `destino`.
const mover = (h, texto, destino) => cambiar(cambiar(h, texto, ''), destino, `${texto}${destino}`);

(async () => {
  let rs, servidor;
  try {
    // ---- 1. Extracción ----
    const e0 = extraer({});
    assert.equal(e0.estado, 'ok', e0.campos.visa.motivo);
    assert.deepEqual([e0.campos.visa.valor, e0.campos.pasaporte.valor], [{ requerida: 'si', vigencia_meses: 3, estadia_dias: 30, prorroga_dias: 30, bangkok_usd: 30, bangkok_demora_min: 3, pasos_vietnam: 9 }, { meses_min: 6 }]);
    // WordPress.com alterna la frase de su pie entre lecturas: no es un cambio de reglas. Dentro del contenido sí cuenta.
    const PIE = 'Blog at WordPress.com.', PIE_2 = 'Create a free website or blog at WordPress.com.';
    assert.equal(extraer({ general: REAL.general.replaceAll(PIE, PIE_2), turismo: REAL.turismo.replaceAll(PIE, PIE_2) }).estado, 'ok');
    assert.ok(REAL.general.includes(PIE) && REAL.turismo.includes(PIE));
    assert.equal(extraer(en('general', [CUERPO, `${CUERPO}<p>${PIE_2}</p>`])).estado, 'ambiguo');
    // Un arancel, una demora o una vigencia nuevos se capturan, no se suponen.
    const TASA = en('turismo', ['USD $30', 'USD $36'], ['least 3 working', 'least 5 working'], ['The 3-day', 'The 5-day']);
    assert.deepEqual((v => [v.bangkok_usd, v.bangkok_demora_min, v.vigencia_meses])(extraer(TASA).campos.visa.valor), [36, 5, 3]);

    // Reproducción de la revisión: Bavet sale de la lista de la e-Visa en línea y aparece, igual, en la sección de visa al llegar.
    const BAVET = '3. 🛂 Bavet (Svay Rieng) — Cambodia–Vietnam border (connects to Moc Bai, Vietnam)<br>', KREAL = '4. 🛂 Tropaeng Kreal Border Post (Stung Treng) — Cambodia–Laos border (connects to Nong Nok Khiene, Laos)<br>';
    const AL_LLEGAR = '<strong>Location:</strong> Available upon arrival at';
    const KTI = REAL.general.match(/<p class="wp-block-paragraph">1-<a [^>]*>Techo[^\n]*?<\/p>/)[0];
    const BAVET_MOVIDO = { general: mover(REAL.general, BAVET, AL_LLEGAR) };
    const mismos = (a, b) => assert.deepEqual([...F.partes('general', a.general).contenido].sort(), [...F.partes('general', b).contenido].sort(), 'el caso mueve un texto: no agrega ni quita ninguno');
    mismos(BAVET_MOVIDO, REAL.general);
    const PASO_9 = REAL.general.match(/<p class="wp-block-paragraph">9-Samrong[\s\S]*?<\/p>/)[0], TAILANDIA = REAL.general.match(/<p class="wp-block-paragraph">\(through 6 international[\s\S]*?<\/p>/)[0];
    const PASO_MOVIDO = { general: mover(REAL.general, PASO_9, TAILANDIA) };
    mismos(PASO_MOVIDO, REAL.general);

    const imagenPrincipal = [...REAL.exenciones.matchAll(/<img\b[^>]*>/gi)]
      .map(m => m[0]).find(tag => tag.includes(`src="${F.IMAGEN.url}"`));
    assert.ok(imagenPrincipal, 'la prueba localiza la imagen principal de exenciones');
    const imagenConParametro = en('exenciones', [imagenPrincipal,
      imagenPrincipal.replace(`src="${F.IMAGEN.url}"`, `src="${F.IMAGEN.url}?revision=2"`)]);
    const MUT = [
      ['URL de la imagen con parámetros distintos', imagenConParametro, 'condicionada'],
      ['Bavet pasa de la e-Visa en línea a la visa al llegar', BAVET_MOVIDO, 'condicionada'],
      ['Tropaeng Kreal pasa de la e-Visa en línea a la visa al llegar', { general: mover(REAL.general, KREAL, AL_LLEGAR) }, 'condicionada'],
      ['Bavet repetido en la visa al llegar', en('general', [AL_LLEGAR, `${BAVET}${AL_LLEGAR}`]), 'condicionada'],
      ['un aeropuerto de la visa al llegar pasa a la lista de la e-Visa', { general: mover(REAL.general, KTI, BAVET) }, 'condicionada'],
      ['un paso con Vietnam pasa a la lista de Tailandia', PASO_MOVIDO, 'condicionada'],
      ['imagen con otro contenido', { imagen: { sha256: sha256('otra') } }, 'condicionada'],
      ['imagen que no se pudo descargar', { imagen: { fallo: 'http_404' } }, 'sin_evidencia'],
      ['imagen ausente en la página', { exenciones: REAL.exenciones.replace(/<img[^>]*Visa-Exemption-Between[^>]*>/, '') }, 'condicionada'],
      ['lectura sin comprobar la imagen', { imagen: undefined }, 'no_reconocido'],
      ['el arancel deja de ser del trámite en Bangkok', en('turismo', ['must be presented</strong> at the Royal Embassy of Cambodia in Bangkok', 'must be presented</strong> at any Embassy of Cambodia']), 'no_reconocido'],
      ['la demora se cuenta desde otro momento', en('turismo', ['processing time starts <em>after</em>', 'processing time starts <em>before</em>']), 'no_reconocido'],
      ['otra lista de exentos', en('exenciones', [LISTA, 'Visa-Exemption-2027.png" srcset']), 'condicionada'],
      ['Uruguay nombrado en la página de exenciones', en('exenciones', ['between Cambodia and other Countries</h2>', 'between Cambodia and other Countries</h2><p>Uruguay: 30 days (normal passport)</p>']), 'exclusion'],
      ['regla propia para Uruguay en un aviso', en('general', [CUERPO, `${CUERPO}<p>From January 2027, citizens of Uruguay are exempt.</p>`]), 'exclusion'],
      ['lista de exenciones sin título', { exenciones: REAL.exenciones.replaceAll('List of Visa Exemption between Cambodia and other Countries', 'Archive') }, 'sin_evidencia'],
      ['la visa al llegar se suspende', en('general', ['Available upon arrival at designated international airports and major border checkpoints across Cambodia', 'Suspended until further notice']), 'sin_evidencia'],
      ['solo quedan dos formas de pedirla', en('general', ['following three channels', 'following two channels']), 'no_reconocido'],
      ['la e-Visa deja de ser para turismo', en('general', ['visa T (Tourist) and E', 'visa E']), 'no_reconocido'],
      ['otro portal', { general: REAL.general.replace(/www\.evisa\.gov\.kh/g, 'www.evisa-cambodia.com') }, 'contradiccion'],
      ['aeropuerto quitado de la lista de la e-Visa', { general: REAL.general.replace(/5\. .{0,80}?Sihanoukville International Airport[^<]*/u, '') }, 'condicionada'],
      ['Bavet deja de aceptar la e-Visa', en('general', ['Bavet (Svay Rieng)', 'Bavet (Svay Rieng, temporarily closed)']), 'condicionada'],
      ['paso con Vietnam quitado de la lista', { general: REAL.general.replace(/9-Samrong[\s\S]*?<\/(?:li|p)>/, '</p>') }, 'condicionada'],
      ['cantidad de pasos con Vietnam que no coincide', en('general', ['(through 9', '(through 8']), 'contradiccion'],
      ['reabren los cruces con Tailandia', en('general', ['officially announced the closure of', 'officially announced the reopening of']), 'no_reconocido'],
      ['visa al llegar en el puerto de Sihanoukville', en('general', ['they are not available at the Sihanouk', 'they are available at the Sihanouk']), 'no_reconocido'],
      ['estadía distinta en la misma página', en('turismo', ['up to <strong>30 days', 'up to <strong>14 days']), 'contradiccion'],
      ['estadía de tres meses en un solo lugar', en('turismo', ['<strong>1 month stay', '<strong>3 month stay']), 'contradiccion'],
      ['prórroga distinta', en('turismo', ['additional 30 days', 'additional 60 days']), 'contradiccion'],
      ['demora distinta en la misma página', en('turismo', ['The 3-day', 'The 7-day']), 'contradiccion'],
      ['pasa a entradas múltiples', en('turismo', ['with <strong>single </strong>entry', 'with <strong>multiple </strong>entry']), 'no_reconocido'],
      ['el arancel pasa a ser reembolsable', en('turismo', ['(Non-refundable)', '(Refundable)']), 'no_reconocido'],
      ['pasaporte: 6 meses y 3 meses', en('turismo', ['least 6 months', 'least 3 months']), 'contradiccion'],
      ['pasaporte: sin fecha de referencia', en('general', [' beyond your intended date of entry into Cambodia', ' ']), 'no_reconocido'],
      ['condición nueva en el contenido', en('turismo', [CUERPO, `${CUERPO}<p>Applicants must show proof of insurance.</p>`]), 'condicionada'],
      ['aviso nuevo fuera del contenido', en('general', [CUERPO, `<p>Visa services suspended in January.</p>${CUERPO}`]), 'condicionada'],
      ['aviso como imagen', en('general', [CUERPO, `${CUERPO}<img src="/aviso.jpg">`]), 'condicionada'],
      ['arancel repetido con otro valor', en('turismo', [CUERPO, `${CUERPO}<p>💲 Visa Fee: USD $99 (Non-refundable)</p>`]), 'sin_evidencia'],
      ['contenido sin delimitar', en('turismo', [CUERPO, '<div class="otro">']), 'sin_evidencia']
    ];
    for (const [nombre, p, motivo] of MUT) {
      assert.doesNotThrow(() => extraer(p), nombre);
      const x = extraer(p);
      assert.deepEqual([x.estado, x.campos.visa.valor, x.campos.pasaporte.valor, x.campos.visa.motivo?.split(':')[0]], ['ambiguo', null, null, motivo], `${nombre}: ${x.campos.visa.motivo}`);
    }
    const mut = n => MUT.find(m => m[0] === n)[1];
    // La persona que revisa ve qué texto es nuevo, o cuál cambió de lugar.
    const nuevo = extraer(mut('condición nueva en el contenido')).campos.visa, movido = extraer(BAVET_MOVIDO).campos.visa;
    assert.deepEqual([/textos nuevos o cambiados \(1\)/.test(nuevo.motivo), nuevo.evidencia], [true, ['Applicants must show proof of insurance.']]);
    assert.deepEqual([/cambió de lugar o de sección/.test(movido.motivo), movido.evidencia.length, /^general: 4\. 🛂 Tropaeng Kreal/u.test(movido.evidencia[0])], [true, 1, true]);
    const EXENTO = mut('otra lista de exentos'), CONTRA = mut('pasaporte: 6 meses y 3 meses'), NUEVO = mut('condición nueva en el contenido');

    // ---- 2. Adaptador ----
    const le = await leer(lectura());
    assert.deepEqual([le.tipo, le.url, le.urls, le.hechos?.visa_requerida], ['hechos', F.URL_PAGINA, [...Object.values(F.URLS), F.IMAGEN.url], 'si'], le.motivo);
    for (let i = 0; i < 3; i++) {
      const r = await leer([...lectura().slice(0, i), caida]);
      assert.deepEqual([r.tipo, r.motivo, r.urls.length], ['no_disponible', 'http_503', i + 1], `caída en la página ${i + 1}`);
    }
    // La imagen: se comparan sus bytes en cada lectura. Cualquier problema con ella pide revisión humana.
    assert.deepEqual([PNG.length, sha256(PNG), F.IMAGEN.sha256], [173424, '9f46e19810ec09ceb8ce1b55f6c2b091dd50a54bdd6f257e94b19dcca9d70d62', sha256(PNG)]);
    assert.equal(le.diagnostico.paginas.imagen.sha256, F.IMAGEN.sha256);
    const UN_BYTE = Buffer.from(PNG); UN_BYTE[UN_BYTE.length - 20] ^= 1;
    const IMAGENES = [['misma URL, un byte distinto', okPng(UN_BYTE), 'condicionada'], ['imagen cortada', okPng(PNG.subarray(0, 1000)), 'condicionada'], ['imagen vacía', okPng(Buffer.alloc(0)), 'condicionada'],
      ['http 404', () => new Response('x', { status: 404 }), 'sin_evidencia'], ['http 503', caida, 'sin_evidencia'], ['una página en lugar de la imagen', okHtml('<p>x</p>'), 'sin_evidencia'],
      ['otro formato', okPng(PNG, 'image/webp'), 'sin_evidencia'], ['más grande que el máximo', okPng(Buffer.alloc(F.IMAGEN.bytes_maximos + 1)), 'sin_evidencia'],
      ['redirección a otro sitio', () => new Response(null, { status: 302, headers: { location: 'https://example.com/a.png' } }), 'sin_evidencia'],
      ['corte de red', () => { throw Object.assign(new Error('x'), { code: 'ECONNRESET' }); }, 'sin_evidencia']];
    for (const [nombre, png, motivo] of IMAGENES) {
      const r = await leer(lectura({}, png));
      assert.deepEqual([r.tipo, r.motivo, r.hechos, r.urls.length], ['ambiguo', `visa:${motivo},pasaporte:${motivo}`, undefined, 4], `imagen: ${nombre}`);
      assert.ok(r.revalidada_en instanceof Date, nombre);
    }
    const mov = await leer(lectura(BAVET_MOVIDO));
    assert.deepEqual([mov.tipo, mov.hechos], ['ambiguo', undefined], 'Bavet en otra sección: revisión humana');
    assert.match(mov.campos.visa.motivo, /cambió de lugar o de sección/);
    const prop = l => ({ payload: { version_contrato: '2.0', campo: 'requisito', fuentes: [{ nombre: l.fuente_nombre, url: l.url, algoritmo_hechos_hash: l.algoritmo_hechos_hash, hechos: l.hechos, hechos_hash: l.hechos_hash }] } });
    assert.equal(elegirAdaptadorV2(prop(le)), ad, 'exactamente un adaptador compatible');
    for (const c of [{ visa_requerida: 'no' }, { embajada_bangkok_arancel_usd: '30' }, { embajada_bangkok_demora_desde: 'presentacion' }, { arancel_y_demora_en_otras_vias: 'iguales' }, { evisa_arancel_usd: 30 }, { estadia_dias_max: 90 }, { evisa_portal: 'https://evisa-cambodia.com' }, { modalidades: 'evisa_en_linea' }, { cruces_terrestres_con_tailandia: 'abiertos' }, { uruguay_exento_con_pasaporte_ordinario: 'si' }, { pasaporte_meses_min: 0 }, { extra: 1 }, { contexto: { ...le.hechos.contexto, nacionalidad: 'CL' } }]) {
      assert.equal(ad.compatibilidad(prop({ ...le, hechos: { ...le.hechos, ...c } })).codigo, 'hechos_guardados_no_canonicos', JSON.stringify(c));
    }
    assert.deepEqual([F.normalizarHechos(le.hechos).ok, F.normalizarHechos({ ...le.hechos, evisa_portal: 'https://evisa-cambodia.com' }).ok], [true, false], 'otro portal no es un hecho válido');

    // El arancel y la demora son del trámite en Bangkok: ningún hecho los atribuye a la e-Visa en general ni al portal.
    assert.deepEqual(Object.entries(le.hechos).filter(([k]) => /arancel|demora/.test(k)).sort(), [['arancel_y_demora_en_otras_vias', 'sin_confirmar'], ['embajada_bangkok_arancel_devolucion', 'no'], ['embajada_bangkok_arancel_usd', 30],
      ['embajada_bangkok_demora_desde', 'fin_de_revision_y_carga_por_la_embajada'], ['embajada_bangkok_demora_dias_habiles_min', 3]]);

    // ---- 3. Textos ----
    const HOY = '2026-12-30';
    const req = KH.construirRequisitos(le.hechos, { hoy: HOY });
    const DV = 'Necesita visa para viajar por turismo a Camboya con pasaporte común uruguayo. Hay tres formas de obtenerla: visa electrónica (e-Visa) en línea, en el portal oficial https://www.evisa.gov.kh; visa al llegar; o en una embajada de Camboya, que también la emite en formato electrónico. Vigencia de la e-Visa de turismo: 3 meses, y hay que ingresar antes de que venza. Estadía: hasta 30 días desde el ingreso. Es de una sola entrada: si sale de Camboya y quiere volver, necesita otra visa. Se puede prorrogar una sola vez, por 30 días, en Migraciones de Camboya y antes de que venza la estadía. Trámite presencial en la embajada en Bangkok: arancel de USD 30, sin devolución, y al menos 3 días hábiles, que empiezan a contar cuando la embajada termina de revisar la solicitud y de cargarla en el sistema. Para el portal en línea, la visa al llegar y otras embajadas, el arancel y la demora no están confirmados: consultarlos antes de hacer el trámite. La e-Visa en línea sirve para ingresar solo por los aeropuertos de Phnom Penh (Techo), Siem Reap (Angkor) y Sihanoukville, y por tierra en Bavet (desde Vietnam) y Tropaeng Kreal (desde Laos); para otros puntos hay que tramitarla en una embajada. La visa al llegar se tramita en esos tres aeropuertos, en 9 pasos desde Vietnam, en Tropaeng Kreal y en el puerto de Phnom Penh, pero no en el puerto de Sihanoukville. Si va a volar sin visa aprobada, confirmar antes con la aerolínea que le permita embarcar. Los cruces terrestres entre Tailandia y Camboya están cerrados.';
    const DP = 'El pasaporte debe tener al menos 6 meses de validez desde la fecha prevista de ingreso a Camboya, tanto con e-Visa como con visa al llegar o de una embajada.';
    assert.deepEqual(req.slice(0, 2), [{ tipo: 'visa', obligatorio: 'si', descripcion: DV, fuente: F.URL_PAGINA, fecha_verificacion: HOY, estado: 'confirmado' },
      { tipo: 'validez_pasaporte', obligatorio: 'si', descripcion: DP, fuente: F.URL_PAGINA, fecha_verificacion: HOY, estado: 'confirmado' }]);
    // Lo que esta lectura no respalda queda aparte: sin confirmar, sin fuente y sin fecha de verificación.
    assert.deepEqual(req.slice(2).map(r => [r.tipo, Object.keys(r).join(','), r.obligatorio, r.estado]), ['formulario_digital', 'vacuna', 'tasa_aeropuerto', 'documentacion_menor'].map(t => [t, 'tipo,obligatorio,descripcion,estado', 'verificar', 'verificar']));
    assert.ok(req.slice(2).every(r => /^Pendiente de verificar/.test(r.descripcion)));
    assert.match(req[2].descripcion, /^Pendiente de verificar para ingresos por tierra o por agua\. Si llega en avión es obligatoria: .*dentro de los 7 días previos a la llegada\. Es gratis\. .*https:\/\/arrival\.gov\.kh .*No es una visa/);
    assert.ok(!/\b(?:168|72|horas)\b/.test(req[2].descripcion), 'el plazo sigue en días, como en la fuente');
    assert.match(req[3].descripcion, /desde 1 año de edad .*más de 12 horas en tránsito .*Uruguay no figura.*Brasil/);
    assert.throws(() => KH.construirRequisitos({ ...le.hechos, visa_requerida: 'no' }, { hoy: HOY }), /no confirman/);
    const ht = (await leer(lectura(TASA))).hechos;
    assert.match(descripcionKhVisa(ht), /Trámite presencial en la embajada en Bangkok: arancel de USD 36, sin devolución, y al menos 5 días hábiles, que empiezan a contar cuando la embajada termina de revisar/);
    assert.match(descripcionKhPasaporte({ ...ht, pasaporte_meses_min: 7 }), /al menos 7 meses/);
    // Las tres formas de obtenerla, cada una con sus puntos, y los plazos separados.
    for (const x of [/tres formas de obtenerla: .*en línea.*visa al llegar; o en una embajada/, /Vigencia de la e-Visa de turismo: 3 meses/, /Para el portal en línea, la visa al llegar y otras embajadas, el arancel y la demora no están confirmados/, /Estadía: hasta 30 días/, /una sola entrada/, /prorrogar una sola vez, por 30 días/, /no en el puerto de Sihanoukville/, /Tailandia y Camboya están cerrados/]) assert.match(DV, x);

    // Mantenimiento: lo que publica el alta es exactamente el canónico de los perfiles.
    const cl = (r, l, perfil) => ciclo.clasificar(r, l, perfil, { hoy: HOY });
    assert.deepEqual([cl(req[0], le, khVisa).accion, cl(req[1], le, khPasaporte).accion], ['sin_cambio', 'sin_cambio']);
    const c1 = cl(req[0], await leer(lectura(TASA)), khVisa);
    assert.deepEqual([c1.accion, c1.cambios.map(c => c.campo)], ['cambio_aplicable', ['descripcion']]);
    assert.equal(cl(req[0], await leer(lectura(EXENTO)), khVisa).motivo, 'lectura_ambigua', 'una lista de exentos nueva la decide una persona');
    for (const r of req.filter(x => x.tipo !== 'visa')) assert.equal(cl(r, le, khVisa).motivo, 'requisito_fuera_de_perfil', r.tipo);
    for (const r of req.filter(x => x.tipo !== 'validez_pasaporte')) assert.equal(cl(r, le, khPasaporte).motivo, 'requisito_fuera_de_perfil', r.tipo);

    // ---- 4. Entrada y políticas ----
    assert.ok(PERFILES.includes(khVisa) && PERFILES.includes(khPasaporte), 'los dos perfiles están registrados');
    const real = JSON.parse(readFileSync(path.join(__dirname, '..', 'config', 'altas-destinos.json'), 'utf8'));
    assert.doesNotThrow(() => A.validarEntrada(real), 'la configuración publicada debe coincidir con los perfiles de alta');
    assert.deepEqual(real.destinos.map(d => d.codigo_iso), ['DE', 'VN', 'KH'], 'la entrada publicada suma Camboya sin sacar las anteriores');
    const ENTRADA = { version: 'altas-destinos-v1', destinos: real.destinos.filter(d => d.codigo_iso === 'KH') };
    const [objetivo] = A.validarEntrada(ENTRADA);
    assert.throws(() => A.validarEntrada({ ...ENTRADA, destinos: [{ ...ENTRADA.destinos[0], pais: 'Cambodia' }] }), A.ErrorEntradaAltas);
    assert.ok(POLITICAS_ALTA.includes(POLITICA_ALTA));
    assert.deepEqual([khVisa, khPasaporte].map(clavePolitica), [POLITICA, POLITICA_PAS]);
    const OPS = JSON.stringify([{ usuario_atlas: 'ciclo-proceso', db: 'admin', identificador: 'proceso.ciclo' }]);
    const env = politicas => ({ MONGODB_URI_CICLO: 'mongodb+srv://ciclo:SECRETO@ejemplo.invalid/x', OPERADORES_AUTORIZADOS_JSON: OPS,
      CICLO_V2_AUTORIZACION_JSON: JSON.stringify(politicas.map(politica => ({ politica, autorizada_por: 'persona.autorizante', autorizada_en: new Date(Date.now() - 60_000).toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString() }))) });
    const CON_CAMBOYA = [...VIGENTES, POLITICA_ALTA, POLITICA, POLITICA_PAS];
    const TODAS = [...new Set([...PERFILES.map(clavePolitica), ...POLITICAS_ALTA])];
    const autAlta = e => R.leerAutorizacion(e, new Date(), POLITICA_ALTA).autorizacion !== null;
    assert.deepEqual([autAlta(env(CON_CAMBOYA.filter(p => p !== POLITICA_ALTA))), autAlta(env([POLITICA_ALTA]))], [false, true], 'ninguna otra política habilita el alta');
    const habilitados = p => PERFILES.filter(x => R.cargarConfigCicloReal(env([p]), new Date(), { perfil: x.nombre }).politica_habilitada);
    assert.deepEqual([POLITICA, POLITICA_PAS, POLITICA_ALTA].map(habilitados), [[khVisa], [khPasaporte], []], 'cada política habilita solo su requisito');
    // Límite del cargador: las 18 vigentes y las 3 de Camboya entran justo; una más, no. Ninguna vigente se pierde.
    const vigente = (e, p) => R.leerAutorizacion(e, new Date(), p).autorizacion;
    assert.deepEqual([VIGENTES.length, CON_CAMBOYA.length, R.MAXIMO_AUTORIZACIONES], [18, 21, 21]);
    assert.ok(CON_CAMBOYA.every(p => vigente(env(CON_CAMBOYA), p)?.politica === p), 'las 21 quedan vigentes');
    const otra = TODAS.find(p => !CON_CAMBOYA.includes(p));
    assert.ok(otra, 'hay una política conocida más para probar el límite');
    assert.throws(() => vigente(env([...CON_CAMBOYA, otra]), POLITICA), /entre 1 y 21 entradas/);
    assert.throws(() => vigente(env([]), POLITICA), /entre 1 y 21 entradas/);
    assert.throws(() => vigente(env([...VIGENTES, POLITICA, POLITICA]), POLITICA), /más de una vez/);
    // La herramienta existente suma las tres, de a una, y deja idénticas las anteriores.
    let lista = JSON.parse(env(VIGENTES).CICLO_V2_AUTORIZACION_JSON);
    const originales = JSON.stringify(lista);
    for (const agregar of [POLITICA_ALTA, POLITICA, POLITICA_PAS]) lista = PREPARAR.prepararLista(JSON.stringify(lista), { esperadas: lista.length, dias: 90, autorizadaEn: null, agregar, autorizadaPor: 'persona.autorizante' }, new Date()).lista;
    assert.deepEqual([lista.length, JSON.stringify(lista.slice(0, 18))], [21, originales]);

    // ---- 5. Mongo efímero ----
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    const { crearApp } = require('../app');
    rs = await MongoMemoryReplSet.create({ binary: { version: '8.0.32' }, replSet: { count: 1 } });
    await mongoose.connect(rs.getUri('buscador_camboya'), { autoIndex: false, autoCreate: false, monitorCommands: true });
    const conexion = mongoose.connection, col = n => conexion.db.collection(n);
    servidor = await new Promise((ok, mal) => { const s = crearApp({ panel: { registrar: () => {} } }).listen(0, '127.0.0.1', () => ok(s)); s.on('error', mal); });
    const api = async () => { const r = await globalThis.fetch(`http://127.0.0.1:${servidor.address().port}/api/destinos`); assert.equal(r.status, 200); return r.json(); };
    for (const s of new Map([...INDICES_DECISION, ...INDICES_APLICACION, V2.INDICE_TRANSVERSAL, ...A.INDICES_ALTA].map(x => [`${x.coleccion}/${x.nombre}`, x])).values()) {
      await col(s.coleccion).createIndex(s.clave, { name: s.nombre, unique: true, ...(s.partialFilterExpression ? { partialFilterExpression: s.partialFilterExpression } : {}) });
    }
    // Los destinos ya publicados, para comprobar que el alta no los toca.
    const publicados = JSON.parse(fx('ar-br-cl', 'api-destinos-2026-11-25.json'));
    assert.ok(!publicados.some(d => d.codigo_iso === 'KH'));
    // Alemania y Vietnam ya están dados de alta, como en la API al 30/12/2026.
    for (const [codigo_iso, pais] of [['DE', 'Alemania'], ['VN', 'Vietnam']]) if (!publicados.some(d => d.codigo_iso === codigo_iso)) publicados.push({ _id: new ObjectId().toHexString(), pais, codigo_iso, requisitos: [] });
    await col('destinos').insertMany(publicados.map(d => ({ ...d, _id: new ObjectId(d._id), requisitos: d.requisitos.map(r => ({ ...r, _id: new ObjectId(r._id) })) })));
    const huella = async () => JSON.stringify(await Promise.all(['destinos', 'altas_destino', 'propuestas_cambio', 'eventos_propuesta', 'intentos_aplicacion', 'historial_cambios'].map(n => col(n).find({}).sort({ _id: 1 }).toArray())));
    const IDENT = { politica: POLITICA_ALTA, autorizada_por: 'persona.autorizante', autorizada_en: new Date().toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString(), proceso: 'proceso.ciclo', usuario_atlas: 'ciclo-proceso', db_autenticacion: 'admin' };
    const cola = respuestas => { const c = [...respuestas]; const f = async u => { const r = c.shift(); if (!r) throw new Error(`consulta no esperada a ${u}`); return r(); }; f.pendientes = () => c.length; return f; };
    const alta = async (respuestas, conPolitica) => {
      const f = cola(respuestas);
      const r = await A.ejecutarAlta(objetivo, { conexion, fetch: f, ahora: () => new Date(), uuid: () => crypto.randomUUID(), politicaHabilitada: conPolitica, identidad: conPolitica ? IDENT : null });
      assert.equal(f.pendientes(), 0, `respuestas sin consumir: ${r.resultado}`);
      return r;
    };
    let h = await huella();
    const inf = await alta([...lectura(), ...lectura()], false);
    assert.deepEqual([inf.resultado, inf.motivo, inf.requisitos_confirmados, inf.requisitos_a_verificar.length, inf.visa.descripcion], ['alta_aplicable', 'politica_no_habilitada', ['visa', 'validez_pasaporte'], 4, DV]);
    for (const [nombre, respuestas, resultado, motivo] of [
      ['primera página caída', [caida], 'fuente_no_disponible', 'http_503'],
      ['lista de exenciones caída', [...lectura().slice(0, 2), caida], 'fuente_no_disponible', 'http_503'],
      ['caída en la segunda lectura', [...lectura(), caida], 'fuente_no_disponible', 'http_503'],
      ['otra lista de exentos', lectura(EXENTO), 'revision_humana', 'lectura_ambigua'],
      ['Bavet en otra sección', lectura(BAVET_MOVIDO), 'revision_humana', 'lectura_ambigua'],
      ['imagen con otros bytes en la segunda lectura', [...lectura(), ...lectura({}, okPng(UN_BYTE))], 'revision_humana', 'lectura_ambigua'],
      ['imagen que no se descarga', lectura({}, caida), 'revision_humana', 'lectura_ambigua'],
      ['contradicción', lectura(CONTRA), 'revision_humana', 'lectura_ambigua'],
      ['contenido nuevo en la segunda lectura', [...lectura(), ...lectura(NUEVO)], 'revision_humana', 'lectura_ambigua'],
      ['aranceles distintos entre lecturas', [...lectura(), ...lectura(TASA)], 'revision_humana', 'cambio_no_confirmado']
    ]) {
      const r = await alta(respuestas, true);
      assert.deepEqual([r.resultado, r.motivo], [resultado, motivo], nombre);
    }
    assert.equal(await huella(), h, 'informe, caída, ambigua o inestable: cero escrituras');

    const antes = JSON.stringify(await api());
    // Comando real con la entrada publicada (DE, VN, KH): solo se consulta la fuente del destino que falta.
    const comando = async (politicas, respuestas) => {
      const f = cola(respuestas), lineas = [];
      const codigo = await ALTA.ejecutarReal(env(politicas), l => lineas.push(l), { conexion, usuariosAutenticados: async () => [{ user: 'ciclo-proceso', db: 'admin' }], fetch: f, uuid: () => crypto.randomUUID() });
      assert.equal(f.pendientes(), 0, lineas.join('\n'));
      return [codigo, ...lineas.filter(l => l.startsWith('REGISTRO_ALTA ')).map(l => JSON.parse(l.slice('REGISTRO_ALTA '.length))).map(g => `${g.codigo_iso} ${g.resultado}`)];
    };
    assert.deepEqual(await comando(VIGENTES, [...lectura(), ...lectura()]), [2, 'DE ya_existe', 'VN ya_existe', 'KH alta_aplicable'], 'con las 18 vigentes solo informa');
    assert.equal(await huella(), h, 'el informe no escribe');
    assert.deepEqual(await comando(CON_CAMBOYA, [...lectura(), ...lectura()]), [0, 'DE ya_existe', 'VN ya_existe', 'KH creado']);
    const kh = async () => (await api()).find(d => d.codigo_iso === 'KH');
    const creado = await kh();
    assert.deepEqual([creado.pais, creado.requisitos.map(r => [r.tipo, r.obligatorio, r.estado])], ['Camboya', [['visa', 'si', 'confirmado'], ['validez_pasaporte', 'si', 'confirmado'],
      ...['formulario_digital', 'vacuna', 'tasa_aeropuerto', 'documentacion_menor'].map(t => [t, 'verificar', 'verificar'])]]);
    assert.deepEqual(creado.requisitos.slice(0, 2).map(r => [r.descripcion, r.fuente, String(r.fecha_verificacion).slice(0, 10)]), [DV, DP].map(d => [d, F.URL_PAGINA, fechaMontevideo(new Date())]));
    assert.equal(JSON.stringify((await api()).filter(d => d.codigo_iso !== 'KH')), antes, 'los demás destinos no cambian');
    h = await huella();
    assert.deepEqual([(await alta([], true)).resultado, await huella()], ['ya_existe', h], 'repetición sin lecturas ni escrituras');
    assert.deepEqual([await comando(CON_CAMBOYA, []), await huella()], [[0, 'DE ya_existe', 'VN ya_existe', 'KH ya_existe'], h], 'el comando repetido no duplica ni escribe');
    assert.deepEqual([await col('destinos').countDocuments({ codigo_iso: 'KH' }), await col('altas_destino').countDocuments({ codigo_iso: 'KH' })], [1, 1]);

    // Mantenimiento sobre lo que creó el alta.
    const correr = async (politicas, respuestas, perfil) => {
      const f = cola(respuestas), lineas = [];
      const codigo = await CLI.ejecutarReal(env(politicas), l => lineas.push(l), { conexion, usuariosAutenticados: async () => [{ user: 'ciclo-proceso', db: 'admin' }], fetch: f, uuid: () => crypto.randomUUID(), resumen: () => {} }, { perfil: perfil.nombre });
      assert.equal(f.pendientes(), 0, lineas.join('\n'));
      return { codigo, registro: JSON.parse(lineas.find(l => l.startsWith('REGISTRO_EJECUCION ')).slice('REGISTRO_EJECUCION '.length)), lineas };
    };
    for (const [p, perfil] of [[POLITICA, khVisa], [POLITICA_PAS, khPasaporte]]) assert.equal((await correr([p], lectura(), perfil)).registro.resultado, 'sin_cambio', perfil.nombre);
    for (const l of [lectura(CONTRA), lectura(BAVET_MOVIDO), lectura({}, okPng(UN_BYTE)), lectura({}, caida)]) assert.equal((await correr([POLITICA], l, khVisa)).codigo, 3, 'revisión humana');
    assert.equal((await correr([POLITICA], [caida], khVisa)).codigo, 4);
    assert.equal((await correr([POLITICA_PAS], lectura(TASA), khVisa)).codigo, 2, 'la política del pasaporte no aplica un cambio de visa');
    assert.equal(await huella(), h, 'sin cambio, ambigua, caída o sin política: cero escrituras');
    const otros = JSON.stringify(creado.requisitos.filter(r => r.tipo !== 'visa'));
    const ap = await correr([POLITICA], [...lectura(TASA), ...lectura(TASA)], khVisa);
    assert.deepEqual([ap.codigo, ap.registro.resultado], [0, 'exito'], ap.lineas.join('\n'));
    const despues = await kh();
    assert.match(despues.requisitos.find(r => r.tipo === 'visa').descripcion, /embajada en Bangkok: arancel de USD 36/);
    assert.equal(JSON.stringify(despues.requisitos.filter(r => r.tipo !== 'visa')), otros, 'pasaporte, formulario, vacuna, tasa y menores no cambian');
    assert.equal(JSON.stringify((await api()).filter(d => d.codigo_iso !== 'KH')), antes, 'los demás destinos tampoco');

    assert.equal(globalThis.__SOLO_LOOPBACK__.bloqueados.length, 0, 'ninguna conexión externa');
    process.exitCode = 0;
    console.log(`Camboya 2.0: extracción (${MUT.length} mutaciones), imagen (${IMAGENES.length} casos), adaptador, textos, entrada y políticas, límite de políticas, alta → API sin duplicar y mantenimiento en Mongo efímero: OK`);
  } catch (err) {
    process.exitCode = 1;
    console.error(err);
  } finally {
    if (servidor) await new Promise(ok => servidor.close(ok));
    await mongoose.disconnect().catch(() => {});
    if (rs) await rs.stop().catch(() => {});
  }
})();
