// Lote visa Schengen (EUR-Lex, Reglamento (UE) 2018/1806) para la `visa` de AT, HR, FI, FR y PT:
//  1. Extracción determinista: fixtures reales y mutaciones (Uruguay con nota, en otro anexo o sección,
//     repetido, ausente; título del anexo cambiado; otra versión; versión vigente indeterminada).
//  2. Adaptador: hechos con dos consultas, caídas y redirección sin lanzar; compatibilidad disjunta.
//  3. Perfiles: procedencia (descripción + fuente, obligatorio sigue "no"), sin cambio sin renovar la
//     fecha, campos sin respaldo, estado no confirmado, lectura ambigua o caída.
//  4. Autorizaciones: solo eurlex-reglamento-visados-uy@1 habilita el lote; las 11 vigentes no.
//  5. Mongo efímero + GET /api/destinos: informe sin escrituras → aplicación en 5 destinos → API;
//     repetición sin escrituras; caída/ambigua sin publicar; reintento tras caída en la revalidación;
//     segunda lectura distinta; regresión de perfiles existentes.
// Nada toca Atlas ni la red (preload solo-loopback). exitCode = 1 hasta la última aserción.
const assert = require('node:assert/strict');
if (!globalThis.__SOLO_LOOPBACK__) throw new Error('Se requiere preload-solo-loopback');
process.exitCode = 1;
const path = require('node:path');
const crypto = require('node:crypto');
const { readFileSync } = require('node:fs');
const mongoose = require('../config/mongoose');
const { ObjectId } = require('mongodb');
const F = require('../services/propuestas/fuentes/eurlex-reglamento-visados');
const FE = require('../services/propuestas/fuentes/comision-europea-etias');
const FI = require('../services/propuestas/fuentes/embajada-italia-montevideo-visas');
const { URL_FICHA } = require('../services/propuestas/fuentes/migracion-colombia-checkmig');
const ad = require('../services/propuestas/adaptadores/v2/eurlex-reglamento-visados');
const adE = require('../services/propuestas/adaptadores/v2/comision-europea-etias');
const { ADAPTADORES_V2, elegirAdaptadorV2 } = require('../services/propuestas/adaptadores/v2');
const ciclo = require('../services/propuestas/ciclo/ciclo-revalidacion-v2');
const S = require('../services/propuestas/ciclo/perfiles-visa-schengen-eurlex');
const PI = require('../services/propuestas/ciclo/perfiles-procedencia-gb-it');
const { PERFILES, clavePolitica } = require('../services/propuestas/ciclo/perfiles');
const R = require('../services/propuestas/ciclo/config-ciclo-real');
const V2 = require('../services/propuestas/aplicar-propuesta-v2');
const { INDICES_DECISION, INDICES_APLICACION } = require('../services/propuestas/indices-propuestas');
const { fechaMontevideo } = require('../services/propuestas/plan-aplicacion-requisito-v2');
const CLI = require('./ciclo-checkmig-v2');

const fx = (...p) => readFileSync(path.join(__dirname, 'fixtures', ...p), 'utf8').replace(/\r\n/g, '\n');
const FICHA = fx('eurlex-reglamento-visados', 'extracto-ficha-2026-12-01.html');
const TX = fx('eurlex-reglamento-visados', 'texto-consolidado-20251230.html');
const PUB = JSON.parse(fx('eurlex-reglamento-visados', 'registro-publicado-visa-2026-12-01.json'));
const ET = fx('comision-europea-etias', 'extracto-etias-2026-11-24.html');
const IT = fx('embajada-italia-montevideo', 'extracto-visas-2026-11-23.html');
const PUB_IT = JSON.parse(fx('embajada-italia-montevideo', 'registro-publicado-it-2026-11-23.json'));
const FICHA_CO = fx('checkmig', 'valida.html');
const okHtml = h => () => new Response(h, { status: 200, headers: { 'content-type': 'text/html; charset=UTF-8' } });
const caida = () => new Response('x', { status: 503, headers: { 'content-type': 'text/html' } });
const T0 = new Date('2026-12-01T12:00:00.000Z');
const URL_TX = 'https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:02018R1806-20251230';
const sobre = (html, version = '20251230', enlace = URL_TX) => JSON.stringify({ version, enlace, html });
const reqPub = iso => PUB.requisitos.find(x => x.destino.codigo_iso === iso);
// Una lectura = ficha + texto. `respuestas` es una lista de [url esperada, respuesta].
const lectura = (ficha = FICHA, texto = TX) => [[F.URL_PAGINA, typeof ficha === 'function' ? ficha : okHtml(ficha)], [URL_TX, typeof texto === 'function' ? texto : okHtml(texto)]];
const cola = respuestas => { const c = [...respuestas]; const f = async u => { const r = c.shift(); if (!r) throw new Error(`consulta no esperada a ${u}`); assert.equal(u, r[0], 'consulta en el orden esperado'); return r[1](); }; f.pendientes = () => c.length; return f; };
const leer = (respuestas, a = ad) => a.leer({ fetch: cola(respuestas), ahora: () => T0 });

const URUGUAY = '<p class="norm">Uruguay</p>';
// El texto real separa con espacios duros (U+00A0): las mutaciones usan esos mismos bytes.
const NB = ' ';
const ANEXO_II = TX.match(/<p class="title-annex-1"[^>]*>ANEXO\s+II<\/p>/)[0];
const SECCION_2 = TX.match(/<p class="title-gr-seq-level-2"[^>]*>2\.\s+<span class="boldface">REGIONES ADMINISTRATIVAS[^<]*<\/span>\s*<\/p>/)[0];
const D90 = `INFERIORES A 90${NB}DÍAS`, D180 = `POR PERÍODO DE 180${NB}DÍAS`;
const trasAnexoII = (t, de, a) => { const i = t.indexOf(ANEXO_II); return t.slice(0, i) + t.slice(i).replace(de, a); };
const sinUruguay = TX.replace(URUGUAY, '');
// Busca un texto del documento admitiendo cualquier espacio (el original usa espacios duros).
const conEspacios = t => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
const HASH_HECHOS = 'c98096ab529566758d0ca4f3fab232965b0eee3d04dc49b4213ce24815d91f6e'; // fixtures y lectura real del 01/12/2026
// Norma operativa (artículo 4, apartado 1) tal como la lee el extractor, y el texto con otra duración.
const A41 = 'Los nacionales de los terceros países enumerados en la lista del anexo II estarán exentos de la obligación prevista en el artículo 3, apartado 1, para estancias no superiores a 90 días por período de 180 días.';
const conArt4 = dias => { const t = TX.replace(/(no superiores a\s)90(\sdías)/, `$1${dias}$2`); assert.notEqual(t, TX); return t; };
const ART5 = TX.match(/<div class="eli-subdivision" id="art_5">/)[0];
// Cambia la primera nota al pie que cita el Anexo II.
const conNotaAnexo = cambiar => {
  const i = TX.indexOf(ANEXO_II), id = TX.slice(i).match(/href="#(E\d{4})"/)[1];
  const nota = [...TX.matchAll(/<p class="footnote">[\s\S]*?<\/p>/g)].map(m => m[0]).find(n => n.includes(`id="${id}"`));
  return TX.replace(nota, cambiar(nota));
};

(async () => {
  let rs, servidor;
  try {
    // ---- 1. Extracción ----
    assert.equal(TX.split(URUGUAY).length, 2, 'fixture: una sola entrada de Uruguay');
    assert.deepEqual(F.versionVigente(FICHA), { version: '20251230', enlace: URL_TX });
    const e0 = F.extraer(sobre(TX));
    assert.deepEqual([e0.estado, e0.campos.visa.valor], ['ok', { requerida: 'no', estancia_dias: 90, periodo_dias: 180, excepcion_remunerada: 'art_6_3' }]);
    assert.deepEqual(e0.campos.visa.evidencia, ['Anexo II · 1. ESTADOS · Uruguay', A41, F.ART6_3, '02018R1806 — ES — 30.12.2025 — 009.001']);
    assert.ok(e0.campos.visa.evidencia.every(e => e.length <= 240), 'evidencia dentro del límite de auditoría');
    // La lista cerrada corresponde exactamente al documento revisado (no se regenera sola).
    const { version: _v, revisado: _r, nota: _n, ...conocidas } = require('../services/propuestas/fuentes/textos-conocidos/eurlex-reglamento-2018-1806.json');
    assert.deepEqual(F.huellasConocidas(TX), conocidas, 'huellas = texto consolidado 30.12.2025 revisado');
    assert.deepEqual(Object.values(conocidas).map(l => l.length), [295, 81, 20]);
    // La duración sale de la norma operativa (artículo 4.1), cotejada con el título del anexo.
    const x60 = F.extraer(sobre(conArt4(60).replace(D90, D90.replace('90', '60')))).campos.visa;
    assert.deepEqual([x60.estado, x60.valor?.estancia_dias], ['ok', 60], 'artículo 4 y anexo a 60: se captura, no se supone');
    // Controles positivos con el documento vigente: partes que no sostienen el dato de Uruguay.
    for (const [nombre, h] of [
      ['otro país agregado al Anexo I', TX.replace(ANEXO_II, `<p class="norm">Narnia</p>${ANEXO_II}`)],
      ['Anexo IV (tabla de correspondencias) cambiado', TX.replace(/TABLA DE CORRESPONDENCIAS/, 'TABLA DE CORRESPONDENCIAS ACTUALIZADA')],
      ['aviso de documentación de EUR-Lex cambiado', TX.replace(conEspacios('Este texto es exclusivamente un instrumento de documentación'), 'Este texto es solamente un instrumento de documentación')]
    ]) {
      assert.notEqual(h, TX, `${nombre}: la mutación se aplicó`);
      assert.deepEqual(F.extraer(sobre(h)).campos.visa.valor, e0.campos.visa.valor, nombre);
    }
    const MUT = [
      // Revisión Codex 01/12: los dos falsos confirmados (con el extractor de 24c89b0 daban ok/90).
      ['Codex A: artículo 4 a 30 días, anexo a 90', conArt4(30), 'condicionada'],
      ['Codex B: condición general nueva junto a Uruguay', TX.replace(URUGUAY, `${URUGUAY}<p class="norm">La exención de este anexo solo se aplica a titulares de pasaportes biométricos.</p>`), 'condicionada'],
      ['condición general sin punto ni mención del anexo', TX.replace(URUGUAY, `${URUGUAY}<p class="norm">Solo titulares de pasaportes biométricos</p>`), 'condicionada'],
      ['título del anexo a 60, artículo 4 a 90', TX.replace(D90, D90.replace('90', '60')), 'condicionada'],
      ['artículo 4 con otro período', TX.replace(/(no superiores a\s90\sdías por período de\s)180/, '$1365'), 'condicionada'],
      ['artículo 4 con otra redacción', TX.replace(conEspacios('estarán exentos de la obligación prevista en el artículo 3, apartado 1, para estancias'), 'podrán quedar exentos de la obligación prevista en el artículo 3, apartado 1, para estancias'), 'no_reconocido'],
      ['condición nueva en la parte dispositiva', TX.replace(ART5, `${ART5}<p class="norm">Los nacionales de los terceros países del anexo II deberán presentar un billete de vuelta.</p>`), 'condicionada'],
      ['excepción conocida suprimida (artículo 6.1.a)', TX.replace(conEspacios('los titulares de pasaportes diplomáticos, pasaportes de servicio u oficiales, o pasaportes especiales;'), ''), 'condicionada'],
      ['artículo 6.3 con otra redacción', TX.replace(conEspacios('ejerzan una actividad remunerada durante su estancia'), 'ejerzan cualquier actividad durante su estancia'), 'no_reconocido'],
      ['nota citada por el Anexo II cambiada', conNotaAnexo(t => t.replace(/<\/p>$/, ' Se aplica también a todos los países del anexo.</p>')), 'condicionada'],
      ['nota citada por el Anexo II ausente', conNotaAnexo(() => ''), 'no_reconocido'],
      ['nota en la entrada de otro país (va a revisión: costo aceptado)', TX.replace('<p class="norm">Venezuela</p>', '<p class="norm">Venezuela <a href="#E0001">(20)</a></p>'), 'condicionada'],
      ['artículo 4.1 repetido con otra duración', TX.replace(ART5, `<div class="norm"><div class="norm inline-element">${A41.replace('90 días', '30 días')}</div></div>${ART5}`), 'sin_evidencia'],
      ['artículo 4 repetido',TX.replace(ART5, `${ART5.replace('art_5', 'art_4')}`), 'no_reconocido'],
      ['Uruguay con llamada a nota', TX.replace(URUGUAY, '<p class="norm">Uruguay <a href="#E0099">(20)</a></p>'), 'condicionada'],
      ['Uruguay con marca de modificación en la misma línea', TX.replace(URUGUAY, '<p class="norm">Uruguay ◄</p>'), 'condicionada'],
      ['Uruguay en otra clase de párrafo', TX.replace(URUGUAY, '<p class="footnote">Uruguay</p>'), 'condicionada'],
      ['Uruguay pasa al Anexo I', sinUruguay.replace(ANEXO_II, `${URUGUAY}${ANEXO_II}`), 'no_reconocido'],
      ['Uruguay en la sección 2 del Anexo II', sinUruguay.replace(SECCION_2, `${SECCION_2}${URUGUAY}`), 'no_reconocido'],
      ['Uruguay después del Anexo II', sinUruguay.replace('</body>', `${URUGUAY}</body>`), 'no_reconocido'],
      ['Uruguay repetido', TX.replace(URUGUAY, `${URUGUAY}${URUGUAY}`), 'sin_evidencia'],
      ['Uruguay en una nota al pie', TX.replace('</body>', '<p class="footnote">(99) Uruguay: suspensión temporal de la exención.</p></body>'), 'sin_evidencia'],
      ['Uruguay mencionado fuera de párrafos', TX.replace('</body>', '<div>Uruguay</div></body>'), 'sin_evidencia'],
      ['sin Uruguay', sinUruguay, 'sin_evidencia'],
      ['título del anexo con condición', TX.replace(D180, `${D180}, SALVO EXCEPCIONES`), 'no_reconocido'],
      ['título del anexo de otra lista', TX.replace('ESTÁN EXENTOS DE LA OBLIGACIÓN DE VISADO PARA CRUZAR', 'ESTÁN SOMETIDOS A LA OBLIGACIÓN DE VISADO PARA CRUZAR'), 'no_reconocido'],
      ['sin ANEXO II', TX.replace(ANEXO_II, ''), 'no_reconocido'],
      ['dos ANEXO II', TX.replace(ANEXO_II, `${ANEXO_II}${ANEXO_II}`), 'no_reconocido'],
      ['sección 1 renombrada', trasAnexoII(TX, '<span class="boldface">ESTADOS</span>', '<span class="boldface">ESTADOS Y TERRITORIOS</span>'), 'no_reconocido'],
      ['texto de otra versión', TX.replace('02018R1806 — ES — 30.12.2025', '02018R1806 — ES — 03.02.2025'), 'no_reconocido'],
      ['texto en otro idioma', TX.replace('02018R1806 — ES — 30.12.2025', '02018R1806 — EN — 30.12.2025'), 'no_reconocido'],
      ['otro acto', TX.replace(/REGLAMENTO \(UE\) 2018\/1806 DEL PARLAMENTO EUROPEO Y DEL CONSEJO/, 'REGLAMENTO (UE) 2026/0001 DEL PARLAMENTO EUROPEO Y DEL CONSEJO'), 'no_reconocido']
    ];
    for (const [nombre, h, motivo] of MUT) {
      assert.notEqual(h, TX, `${nombre}: la mutación se aplicó`);
      const x = F.extraer(sobre(h)).campos.visa;
      assert.deepEqual([x.estado, String(x.motivo).split(':')[0]], ['ambiguo', motivo], `${nombre}: ${x.motivo}`);
    }
    // Versión vigente: indeterminada → la lectura queda ambigua (no se adivina otra).
    const nueva = '<a data-celex="02018R1806-20260301">01/03/2026</a>';
    const MUT_FICHA = [
      ['versión listada más reciente que la vigente', FICHA.replace('</body>', `${nueva}</body>`)],
      ['dos marcas de versión vigente', FICHA.replace('</body>', '<span id="currentConsLeg">30/12/2025</span></body>')],
      ['sin marca de versión vigente', FICHA.replace(/<span[^>]*id="currentConsLeg"[^>]*>[^<]*<\/span>/, '')],
      ['marca que no es fecha', FICHA.replace('id="currentConsLeg">30/12/2025', 'id="currentConsLeg">30-12-2025')],
      ['vigente fuera de la lista', FICHA.replace('id="currentConsLeg">30/12/2025', 'id="currentConsLeg">01/01/2026')]
    ];
    for (const [nombre, h] of MUT_FICHA) {
      assert.notEqual(h, FICHA, `${nombre}: la mutación se aplicó`);
      assert.equal(F.versionVigente(h).enlace, null, nombre);
      const l = await leer([[F.URL_PAGINA, okHtml(h)]]);
      assert.deepEqual([l.tipo, l.campos.visa.motivo.split(':')[0]], ['ambiguo', 'sin_evidencia'], `${nombre}: una sola consulta, ambigua`);
    }
    // La ficha anuncia una versión nueva y el servidor entrega el texto anterior: ambiguo.
    const ficha2026 = FICHA.replace('</body>', `${nueva}</body>`).replace('id="currentConsLeg">30/12/2025', 'id="currentConsLeg">01/03/2026');
    const url2026 = URL_TX.replace('20251230', '20260301');
    const l2026 = await leer([[F.URL_PAGINA, okHtml(ficha2026)], [url2026, okHtml(TX)]]);
    assert.deepEqual([l2026.tipo, l2026.campos.visa.motivo], ['ambiguo', 'no_reconocido: el texto no se identifica como la versión consolidada 01.03.2026 en español']);
    for (const s of [sobre(TX, '20251230', url2026), sobre(TX, '20260301'), sobre(TX, '20251230', 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02018R1806-20251230'), JSON.stringify({ version: '20251230', enlace: URL_TX }), 'x']) {
      assert.equal(String(F.extraer(s).campos.visa.motivo).split(':')[0], 'no_reconocido', `sobre inconsistente: ${s.slice(0, 60)}`);
    }

    // ---- 2. Adaptador ----
    const lr = await leer(lectura());
    assert.deepEqual([lr.tipo, lr.url, lr.fuente_nombre, lr.hechos], ['hechos', F.URL_PAGINA, F.FUENTE_NOMBRE,
      { esquema: 'eurlex-reglamento-2018-1806-hechos-v2', contexto: { nacionalidad: 'UY' }, lista: 'anexo_ii_exentos', norma: 'articulo_4_1', visado_requerido: 'no',
        estancia_corta: { dias: 90, periodo_dias: 180 }, excepcion_actividad_remunerada: 'cada_estado_puede_exigir_visado' }]);
    assert.equal(lr.hechos_hash, HASH_HECHOS, 'mismo hash que la lectura real');
    // HTTP 200 que no es el documento (p. ej. un desafío de JavaScript): fuente no disponible, no ambigua,
    // y nada se publica. No se intenta resolver el desafío.
    const DESAFIO = '<!DOCTYPE html><html><head><script src="/challenge.js"></script></head><body><noscript>Please enable JavaScript to continue.</noscript></body></html>';
    for (const [nombre, r] of [['ficha', [[F.URL_PAGINA, okHtml(DESAFIO)]]], ['texto', lectura(FICHA, DESAFIO)]]) {
      const l = await leer(r);
      assert.deepEqual([l.tipo, l.motivo], ['no_disponible', 'no_html'], `desafío en la ${nombre}`);
    }
    // Respuesta real observada el 02/12/2026 02:02Z desde Uruguay: 202 + x-amzn-waf-action: challenge.
    const waf = () => new Response(DESAFIO, { status: 202, headers: { 'content-type': 'text/html; charset=UTF-8', 'x-amzn-waf-action': 'challenge' } });
    for (const r of [[[F.URL_PAGINA, waf]], lectura(FICHA, waf)]) {
      const l = await leer(r);
      assert.deepEqual([l.tipo, l.motivo], ['no_disponible', 'http_202'], 'desafío WAF (202): fuente no disponible');
    }
    assert.deepEqual([lr.diagnostico.url_final, lr.diagnostico.ficha.http_status], [URL_TX, 200]);
    const fichaCaida = await leer([[F.URL_PAGINA, caida]]), textoCaido = await leer(lectura(FICHA, caida));
    assert.deepEqual([fichaCaida.tipo, fichaCaida.motivo, textoCaido.tipo, textoCaido.motivo], ['no_disponible', 'http_503', 'no_disponible', 'http_503']);
    assert.equal((await leer([[F.URL_PAGINA, () => new Response(null, { status: 302, headers: { location: 'https://ejemplo.invalid/' } })]])).motivo, 'redireccion_fuera_del_sitio');
    assert.equal((await leer(lectura(FICHA, () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })))).motivo, 'no_html');
    assert.equal((await leer(lectura(FICHA, MUT[0][1]))).tipo, 'ambiguo');
    // Sin conexión nueva: EUR-Lex respondió reutilizando la conexión desde el runner (diagnóstico 01/12).
    const vistas = [];
    await ad.leer({ fetch: async (u, o) => { vistas.push(o.headers.connection); return (u === F.URL_PAGINA ? okHtml(FICHA) : okHtml(TX))(); }, ahora: () => T0 });
    assert.deepEqual(vistas, [undefined, undefined]);
    assert.ok(ADAPTADORES_V2.includes(ad));
    const prop = l => ({ payload: { version_contrato: '2.0', campo: 'requisito', fuentes: [{ nombre: l.fuente_nombre, url: l.url, algoritmo_hechos_hash: l.algoritmo_hechos_hash, hechos: l.hechos, hechos_hash: l.hechos_hash }] } });
    assert.equal(elegirAdaptadorV2(prop(lr)), ad, 'compatibilidad única');
    const le = await adE.leer({ fetch: async () => okHtml(ET)(), ahora: () => T0 });
    assert.deepEqual([ad.compatibilidad(prop(le)).codigo, adE.compatibilidad(prop(lr)).codigo], ['fuente_no_soportada', 'fuente_no_soportada'], 'compatibilidad disjunta con ETIAS');
    const { hashHechos } = require('../services/propuestas/payload-requisito-v2');
    const otros = h => ({ ...prop(lr), payload: { ...prop(lr).payload, fuentes: [{ ...prop(lr).payload.fuentes[0], hechos: h, hechos_hash: hashHechos(h) }] } });
    assert.equal(ad.compatibilidad(otros({ ...lr.hechos, lista: 'anexo_i_sometidos' })).codigo, 'hechos_guardados_no_canonicos');
    assert.equal(ad.compatibilidad(otros({ ...lr.hechos, visado_requerido: 'si' })).codigo, 'hechos_guardados_no_canonicos');
    assert.equal(ad.compatibilidad(otros({ ...lr.hechos, contexto: { nacionalidad: 'AR' } })).codigo, 'hechos_guardados_no_canonicos');
    assert.equal(ad.compatibilidad(otros({ ...lr.hechos, norma: 'titulo_anexo_ii' })).codigo, 'hechos_guardados_no_canonicos');
    const { excepcion_actividad_remunerada: _x, ...sinExcepcion } = lr.hechos;
    assert.equal(ad.compatibilidad(otros(sinExcepcion)).codigo, 'hechos_guardados_no_canonicos', 'sin el artículo 6.3 no se respalda la descripción');
    const v1 = { esquema: 'eurlex-reglamento-2018-1806-hechos-v1', contexto: { nacionalidad: 'UY' }, lista: 'anexo_ii_exentos', visado_requerido: 'no', estancia_corta: { dias: 90, periodo_dias: 180 } };
    assert.equal(ad.compatibilidad(otros(v1)).codigo, 'esquema_hechos_no_soportado', 'los hechos de 24c89b0 (solo anexo) ya no se aceptan');

    // ---- 3. Perfiles ----
    const HOY = fechaMontevideo(T0);
    assert.deepEqual(S.PERFILES_VISA_SCHENGEN.map(p => p.destino.codigo_iso), ['AT', 'HR', 'FI', 'FR', 'PT']);
    assert.ok(S.PERFILES_VISA_SCHENGEN.every(p => PERFILES.includes(p) && clavePolitica(p) === 'eurlex-reglamento-visados-uy@1' && p.requisito.tipo === 'visa'));
    assert.deepEqual(S.PERFILES_VISA_SCHENGEN[0].campos_autorizados, ['obligatorio', 'descripcion', 'fuente'], 'no toca el estado');
    const desc = S.descripcionVisaSchengen(lr.hechos);
    assert.equal(desc, 'Según el Reglamento (UE) 2018/1806 (artículo 4, apartado 1, y anexo II), los nacionales de Uruguay están exentos de la obligación de visado para cruzar las fronteras exteriores de los Estados miembros en estancias no superiores a 90 días por período de 180 días. El mismo reglamento permite a cada Estado miembro exceptuar de esa exención a quienes ejerzan una actividad remunerada durante su estancia. Para trabajar, estudiar, residir o permanecer más tiempo, consultar las normas aplicables del país de destino.', 'descripción canónica exacta');
    assert.ok(!/pasaje|regreso|continuación|pasaporte|autoriza|permite (trabajar|estudiar|residir)/i.test(desc), 'sin lo que la fuente no dice ni autorización para trabajar, estudiar o residir');
    for (const p of S.PERFILES_VISA_SCHENGEN) {
      const pub = reqPub(p.destino.codigo_iso).requisito;
      assert.equal(pub.fuente, 'https://www.iatatravelcentre.com/', `${p.nombre}: hoy cita IATA`);
      const r = ciclo.clasificar({ ...pub, fecha_verificacion: pub.fecha_verificacion.slice(0, 10) }, lr, p, { hoy: HOY });
      assert.deepEqual([r.accion, r.tipo_cambio, r.cambios.map(c => [c.campo, c.propuesto.valor]), r.observaciones.map(o => o.codigo), r.fecha_verificacion.efecto],
        ['cambio_aplicable', 'procedencia', [['descripcion', desc], ['fuente', F.URL_PAGINA]], ['cambio_de_procedencia', 'descripcion_reemplazada'], 'se_fija_al_aplicar'], p.nombre);
    }
    const [pAT] = S.PERFILES_VISA_SCHENGEN, rAT = { ...reqPub('AT').requisito, fecha_verificacion: '2026-08-20' };
    const cl = (req, l = lr) => ciclo.clasificar(req, l, pAT, { hoy: HOY });
    const canon = { ...rAT, descripcion: desc, fuente: F.URL_PAGINA };
    assert.deepEqual([cl(canon).accion, cl(canon).fecha_verificacion.efecto], ['sin_cambio', 'no_se_renueva']);
    assert.equal(cl({ ...rAT, link: 'https://eur-lex.europa.eu/' }).motivo, 'campos_sin_respaldo');
    assert.equal(cl({ ...rAT, plazo_antes_del_vuelo: '72 horas' }).motivo, 'campos_sin_respaldo');
    assert.equal(cl({ ...rAT, estado: 'verificar' }).motivo, 'estado_no_confirmado');
    assert.deepEqual([cl({ ...canon, obligatorio: 'si' }).accion, cl({ ...canon, obligatorio: 'si' }).tipo_cambio], ['cambio_aplicable', 'valor']);
    assert.equal(cl({ ...rAT, nombre: 'Visa Schengen' }).motivo, 'requisito_fuera_de_perfil');
    assert.equal(cl(rAT, await leer(lectura(FICHA, MUT[0][1]))).motivo, 'lectura_ambigua');
    assert.equal(cl(rAT, fichaCaida).accion, 'fuente_no_disponible');
    assert.equal(cl(rAT, le).motivo, 'sin_evidencia_confirmada', 'otra fuente no respalda la visa');

    // ---- 4. Autorizaciones ----
    const OPS = JSON.stringify([{ usuario_atlas: 'ciclo-proceso', db: 'admin', identificador: 'proceso.ciclo' }]);
    const env = lista => ({ MONGODB_URI_CICLO: 'mongodb+srv://ciclo:SECRETO@ejemplo.invalid/x', OPERADORES_AUTORIZADOS_JSON: OPS, ...(lista ? { CICLO_V2_AUTORIZACION_JSON: JSON.stringify(lista) } : {}) });
    const aut = politica => ({ politica, autorizada_por: 'persona.autorizante', autorizada_en: new Date(Date.now() - 60_000).toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString() });
    // Las 11 políticas cargadas el 01/12/2026 (backups/activacion-ar-cl-20261201/autorizaciones.json, solo nombres).
    const VIGENTES = ['checkmig-colombia-obligatoriedad@1', 'govuk-reino-unido-turismo-uy@1', 'alta-auswaertiges-amt-alemania@1', 'auswaertiges-amt-alemania-visa@1',
      'govuk-gb-pasaporte-uy@1', 'embajada-italia-it-visa-uy@1', 'embajada-italia-it-pasaporte-uy@1', 'comision-europea-etias-uy@1',
      'argentina-gob-ar-visa-uy@1', 'migraciones-ar-documento-uy@1', 'consulado-chile-cl-visa-uy@1'].map(aut);
    const conVigentes = env(VIGENTES), conLote = env([...VIGENTES, aut('eurlex-reglamento-visados-uy@1')]);
    for (const p of S.PERFILES_VISA_SCHENGEN) {
      assert.deepEqual([R.cargarConfigCicloReal(conVigentes, new Date(), { perfil: p.nombre }).politica_habilitada, R.cargarConfigCicloReal(conLote, new Date(), { perfil: p.nombre }).politica_habilitada], [false, true], p.nombre);
    }
    for (const otro of ['embajada-it-visa', 'auswaertiges-amt-de-visa', 'comision-etias-at']) {
      assert.equal(R.cargarConfigCicloReal(env([aut('eurlex-reglamento-visados-uy@1')]), new Date(), { perfil: otro }).politica_habilitada, false, `la política EUR-Lex no habilita ${otro}`);
    }

    // ---- 5. Mongo efímero ----
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    const { crearApp } = require('../app');
    rs = await MongoMemoryReplSet.create({ binary: { version: '8.0.32' }, replSet: { count: 1 } });
    await mongoose.connect(rs.getUri('buscador_lote_visa_schengen'), { autoIndex: false, autoCreate: false, monitorCommands: true });
    const conexion = mongoose.connection, col = n => conexion.db.collection(n);
    servidor = await new Promise((ok, mal) => { const s = crearApp({ panel: { registrar: () => {} } }).listen(0, '127.0.0.1', () => ok(s)); s.on('error', mal); });
    const api = async () => { const r = await globalThis.fetch(`http://127.0.0.1:${servidor.address().port}/api/destinos`); assert.equal(r.status, 200); return r.json(); };
    const reqApi = async (iso, tipo) => (await api()).find(d => d.codigo_iso === iso).requisitos.find(r => r.tipo === tipo);
    const visaApi = iso => reqApi(iso, 'visa');
    const conId = r => ({ ...r, _id: new ObjectId(r._id), ...(typeof r.fecha_verificacion === 'string' ? { fecha_verificacion: r.fecha_verificacion.slice(0, 10) } : {}) });
    const CO = { _id: new ObjectId(), tipo: 'formulario_digital', nombre: 'Check-Mig', obligatorio: 'no', descripcion: 'Prerregistro migratorio en línea para el ingreso y la salida de Colombia.',
      fuente: URL_FICHA, link: 'https://apps.migracioncolombia.gov.co/pre-registro/', fecha_verificacion: '2026-11-17', estado: 'confirmado' };
    const pasaporteAT = { _id: new ObjectId(), tipo: 'validez_pasaporte', obligatorio: 'si', descripcion: 'El pasaporte debe tener una validez mínima de 3 meses.', fuente: 'https://www.iatatravelcentre.com/', fecha_verificacion: new Date('2026-08-20T00:00:00Z'), estado: 'confirmado' };
    const li = await require('../services/propuestas/adaptadores/v2/embajada-italia-montevideo').leer({ fetch: async () => okHtml(IT)(), ahora: () => T0 });
    const itCanon = { ...conId(PUB_IT.visa), descripcion: PI.descripcionItVisa(li.hechos), fuente: FI.URL_PAGINA };
    const sembrar = async () => {
      await conexion.db.dropDatabase();
      await col('destinos').createIndex({ codigo_iso: 1 }, { unique: true }); await col('destinos').createIndex({ pais: 1 }, { unique: true });
      for (const s of new Map([...INDICES_DECISION, ...INDICES_APLICACION, V2.INDICE_TRANSVERSAL].map(x => [`${x.coleccion}/${x.nombre}`, x])).values()) {
        await col(s.coleccion).createIndex(s.clave, { name: s.nombre, unique: true, ...(s.partialFilterExpression ? { partialFilterExpression: s.partialFilterExpression } : {}) });
      }
      await col('destinos').insertMany([
        ...PUB.requisitos.map(x => ({ _id: new ObjectId(x.destino._id), pais: x.destino.pais, codigo_iso: x.destino.codigo_iso,
          requisitos: [conId(x.requisito), ...(x.destino.codigo_iso === 'AT' ? [pasaporteAT] : [])] })),
        { _id: new ObjectId(), pais: 'Italia', codigo_iso: 'IT', requisitos: [itCanon] },
        { _id: new ObjectId(), pais: 'Colombia', codigo_iso: 'CO', requisitos: [CO] }
      ]);
    };
    const correr = async (perfil, e, respuestas) => {
      const f = cola(respuestas);
      const lineas = [], resumen = [];
      const codigo = await CLI.ejecutarReal(e, l => lineas.push(l), { conexion, usuariosAutenticados: async () => [{ user: 'ciclo-proceso', db: 'admin' }],
        fetch: f, uuid: () => crypto.randomUUID(), resumen: l => resumen.push(l) }, { perfil });
      const reg = lineas.filter(l => l.startsWith('REGISTRO_EJECUCION '));
      assert.equal(reg.length, 1);
      assert.equal(f.pendientes(), 0, `${perfil}: quedaron respuestas sin consumir\n${lineas.join('\n')}`);
      assert.ok(!/SECRETO|mongodb\+srv/.test(lineas.join('\n')), 'sin credenciales en la salida');
      return { codigo, registro: JSON.parse(reg[0].slice('REGISTRO_EJECUCION '.length)), lineas, resumen };
    };
    const huella = async () => JSON.stringify(await Promise.all(['destinos', 'propuestas_cambio', 'eventos_propuesta', 'intentos_aplicacion', 'inicios_intento_aplicacion', 'historial_cambios']
      .map(n => col(n).find({}).sort({ _id: 1 }).toArray())));

    await sembrar();
    let h = await huella();
    // Modo informe: las 11 políticas vigentes no habilitan el lote (exit 2, cero escrituras).
    for (const p of S.PERFILES_VISA_SCHENGEN) {
      const r = await correr(p.nombre, conVigentes, lectura());
      assert.deepEqual([r.codigo, r.registro.modo, r.registro.resultado, r.registro.motivo, r.registro.tipo_cambio, r.registro.campos_propuestos],
        [2, 'informe', 'cambio_aplicable', 'politica_no_habilitada', 'procedencia', ['descripcion', 'fuente']], p.nombre);
    }
    assert.equal(await huella(), h, 'sin su política, el lote no escribe');
    // Con la política: caídas y lecturas ambiguas no publican nada.
    assert.equal((await correr('eurlex-visa-fr', conLote, [[F.URL_PAGINA, caida]])).codigo, 4);
    assert.equal((await correr('eurlex-visa-fr', conLote, lectura(FICHA, caida))).codigo, 4);
    for (const [nombre, tx] of MUT) {
      const r = await correr('eurlex-visa-pt', conLote, lectura(FICHA, tx));
      assert.deepEqual([r.codigo, r.registro.resultado, r.registro.motivo], [3, 'revision_humana', 'lectura_ambigua'], nombre);
    }
    for (const [nombre, fi] of MUT_FICHA) {
      const r = await correr('eurlex-visa-pt', conLote, [[F.URL_PAGINA, okHtml(fi)]]);
      assert.deepEqual([r.codigo, r.registro.motivo], [3, 'lectura_ambigua'], nombre);
    }
    assert.equal(await huella(), h, 'caída o ambigua: cero escrituras');

    // Fuente → clasificación → aplicación (detección + revalidación H3.3) → GET /api/destinos.
    const hoy = fechaMontevideo(new Date());
    const otrosAntes = JSON.stringify([await reqApi('AT', 'validez_pasaporte'), await visaApi('IT'), await reqApi('CO', 'formulario_digital')]);
    for (const p of S.PERFILES_VISA_SCHENGEN) {
      const r = await correr(p.nombre, conLote, [...lectura(), ...lectura()]);
      assert.deepEqual([r.codigo, r.registro.modo, r.registro.resultado, r.registro.estado_propuesta, r.registro.politica.nombre, r.registro.objetivo.codigo_iso],
        [0, 'politica_automatica', 'exito', 'aplicada', 'eurlex-reglamento-visados-uy@1', p.destino.codigo_iso], r.lineas.join('\n'));
      assert.match(r.resumen[0], /APLICADO: cambio de procedencia \(descripcion, fuente; obligatorio sigue "no"\)/);
      const a = await visaApi(p.destino.codigo_iso);
      assert.deepEqual([a.obligatorio, a.estado, a.fuente, a.descripcion, String(a.fecha_verificacion).slice(0, 10), a._id], ['no', 'confirmado', F.URL_PAGINA, desc, hoy, reqPub(p.destino.codigo_iso).requisito._id], p.nombre);
      const intento = await col('intentos_aplicacion').findOne({ intento_id: r.registro.intento_id });
      assert.deepEqual([intento.adaptador.nombre, intento.revalidaciones[0].url], ['eurlex-reglamento-visados', F.URL_PAGINA]);
    }
    assert.equal(JSON.stringify([await reqApi('AT', 'validez_pasaporte'), await visaApi('IT'), await reqApi('CO', 'formulario_digital')]), otrosAntes, 'los demás requisitos no se tocan');
    const propuestas = await col('propuestas_cambio').find({}).toArray();
    assert.equal(propuestas.length, 5);
    assert.ok(propuestas.every(p => p.payload.instantanea_anterior.fuente.valor === 'https://www.iatatravelcentre.com/' && /pasaje de regreso/.test(p.payload.instantanea_anterior.descripcion.valor)), 'la auditoría conserva lo anterior');
    assert.deepEqual(propuestas.map(p => p.payload.advertencias), Array(5).fill([]));
    assert.equal(await col('historial_cambios').countDocuments(), 5);

    // Repetición (idempotencia): sin propuestas, eventos ni escrituras nuevas; regresión de perfiles existentes.
    h = await huella();
    for (const p of S.PERFILES_VISA_SCHENGEN) {
      const r = await correr(p.nombre, conLote, lectura());
      assert.deepEqual([r.codigo, r.registro.resultado, r.registro.fecha_verificacion.efecto], [0, 'sin_cambio', 'no_se_renueva'], p.nombre);
    }
    for (const [perfil, pag] of [['checkmig-colombia', FICHA_CO], ['embajada-it-visa', IT]]) {
      const f = cola([[perfil === 'checkmig-colombia' ? URL_FICHA : FI.URL_PAGINA, okHtml(pag)]]);
      const lineas = [];
      const codigo = await CLI.ejecutarReal(conLote, l => lineas.push(l), { conexion, usuariosAutenticados: async () => [{ user: 'ciclo-proceso', db: 'admin' }], fetch: f, uuid: () => crypto.randomUUID() }, { perfil });
      const reg = JSON.parse(lineas.find(l => l.startsWith('REGISTRO_EJECUCION ')).slice('REGISTRO_EJECUCION '.length));
      assert.deepEqual([codigo, reg.resultado], [0, 'sin_cambio'], `${perfil}: ${lineas.join('\n')}`);
    }
    // Una versión consolidada nueva con el mismo contenido: mismos hechos, sin cambio y sin escrituras.
    const ficha2026Tx = TX.replace('02018R1806 — ES — 30.12.2025', '02018R1806 — ES — 01.03.2026');
    const rNueva = await correr('eurlex-visa-at', conLote, [[F.URL_PAGINA, okHtml(ficha2026)], [url2026, okHtml(ficha2026Tx)]]);
    assert.deepEqual([rNueva.codigo, rNueva.registro.resultado], [0, 'sin_cambio'], 'versión nueva sin cambios en el anexo');
    assert.equal(await huella(), h, 'repetición y regresión sin escrituras');
    // El anexo cambia después de aplicar (Uruguay con nota): revisión humana, nada se publica.
    const cambio = await correr('eurlex-visa-hr', conLote, lectura(FICHA, MUT[0][1]));
    assert.deepEqual([cambio.codigo, cambio.registro.motivo], [3, 'lectura_ambigua']);
    assert.equal(await huella(), h);

    // Caída en la revalidación de H3.3 → la corrida siguiente reintenta la MISMA propuesta y aplica.
    await sembrar();
    const c1 = await correr('eurlex-visa-fi', conLote, [...lectura(), [F.URL_PAGINA, caida]]);
    assert.deepEqual([c1.codigo, c1.registro.estado_propuesta, (await visaApi('FI')).fuente], [4, 'aprobada', 'https://www.iatatravelcentre.com/']);
    const c2 = await correr('eurlex-visa-fi', conLote, lectura());
    assert.deepEqual([c2.codigo, c2.registro.resultado, c2.registro.propuesta_id, c2.registro.reintento.admitido, (await visaApi('FI')).fuente], [0, 'exito', c1.registro.propuesta_id, true, F.URL_PAGINA]);
    assert.equal(await col('propuestas_cambio').countDocuments(), 1);
    // Segunda lectura de H3.3 distinta o ambigua: revisión, sin publicar.
    const frAntes = JSON.stringify(await visaApi('FR'));
    const d1 = await correr('eurlex-visa-fr', conLote, [...lectura(), ...lectura(FICHA, MUT[0][1])]);
    assert.deepEqual([d1.codigo, d1.registro.resultado, d1.registro.estado_propuesta], [3, 'extraccion_ambigua', 'revision_requerida'], d1.lineas.join('\n'));
    // Otra duración coherente (artículo 4 y anexo a 60) en las dos lecturas de H3.3: la propuesta queda obsoleta.
    const TX60 = conArt4(60).replace(D90, D90.replace('90', '60'));
    const d2 = await correr('eurlex-visa-pt', conLote, [...lectura(), ...lectura(FICHA, TX60), ...lectura(FICHA, TX60)]);
    assert.deepEqual([d2.codigo, d2.registro.resultado, d2.registro.estado_propuesta], [3, 'fuente_cambio', 'obsoleta'], `segunda lectura con otra duración\n${d2.lineas.join('\n')}`);
    assert.equal(JSON.stringify(await visaApi('FR')), frAntes, 'segunda lectura ambigua: nada publicado');
    // Los dos casos de Codex aparecidos recién en la revalidación de H3.3: revisión, nada publicado.
    for (const [perfil, iso, mut] of [['eurlex-visa-at', 'AT', MUT[0][1]], ['eurlex-visa-hr', 'HR', MUT[1][1]]]) {
      const antes = JSON.stringify(await visaApi(iso));
      const r = await correr(perfil, conLote, [...lectura(), ...lectura(FICHA, mut)]);
      assert.deepEqual([r.codigo, r.registro.resultado, r.registro.estado_propuesta], [3, 'extraccion_ambigua', 'revision_requerida'], `${perfil}: ${r.lineas.join('\n')}`);
      assert.equal(JSON.stringify(await visaApi(iso)), antes, `${perfil}: condición en la revalidación, nada publicado`);
    }
    // Página de desafío en la revalidación: fuente no disponible, nada publicado (no se usa la lectura anterior).
    await sembrar();
    const rd = await correr('eurlex-visa-fi', conLote, [...lectura(), [F.URL_PAGINA, okHtml('<html><body><script src="/challenge.js"></script></body></html>')]]);
    assert.deepEqual([rd.codigo, rd.registro.estado_propuesta], [4, 'aprobada'], rd.lineas.join('\n'));
    assert.equal((await visaApi('FI')).fuente, 'https://www.iatatravelcentre.com/', 'desafío en la revalidación: nada publicado');
    assert.equal((await visaApi('PT')).fuente, 'https://www.iatatravelcentre.com/', 'segunda lectura distinta: nada publicado');

    assert.equal(globalThis.__SOLO_LOOPBACK__.bloqueados.length, 0, 'ninguna conexión externa');
    process.exitCode = 0;
    console.log('Lote visa Schengen EUR-Lex 2.0: extracción con mutaciones, versión vigente, adaptador disjunto, perfiles de procedencia, política propia, informe sin escrituras, aplicación → API en 5 destinos, repetición, versión nueva sin cambios, ambigua/caída, reintento, segunda lectura y regresión en Mongo efímero: OK');
  } catch (err) {
    process.exitCode = 1;
    console.error(err);
  } finally {
    if (servidor) await new Promise(ok => servidor.close(ok));
    await mongoose.disconnect().catch(() => {});
    if (rs) await rs.stop().catch(() => {});
  }
})();
