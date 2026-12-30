// CN visa (Embajada de China en Uruguay y Migraciones de China → requisito publicado con vencimiento 31/12/2026):
//  1. Extracción con las tres páginas reales y mutaciones; vencimiento en hora de Pekín.
//  2. Adaptador: hechos, caída en cada página, redirección, compatibilidad y hechos manipulados.
//  3. Perfiles de visa y pasaporte: registro publicado real → prórroga y 6 meses atribuidos a la embajada; sin cambio sin
//     renovar la fecha; los demás requisitos de CN no entran.
//  4. Una política por requisito.  5. Mongo efímero + GET /api/destinos: los dos requisitos quedan coherentes.
// Nada toca Atlas ni la red (preload solo-loopback). exitCode = 1 hasta la última aserción.
const assert = require('node:assert/strict');
if (!globalThis.__SOLO_LOOPBACK__) throw new Error('Se requiere preload-solo-loopback');
process.exitCode = 1;
const path = require('node:path');
const crypto = require('node:crypto');
const { readFileSync } = require('node:fs');
const mongoose = require('../config/mongoose');
const { ObjectId } = require('mongodb');
const F = require('../services/propuestas/fuentes/china-exencion-visa');
const ad = require('../services/propuestas/adaptadores/v2/china-exencion-visa');
const { elegirAdaptadorV2 } = require('../services/propuestas/adaptadores/v2');
const ciclo = require('../services/propuestas/ciclo/ciclo-revalidacion-v2');
const { cnVisa, cnPasaporte, descripcionCnVisa, descripcionCnPasaporte } = require('../services/propuestas/ciclo/perfiles-china');
const { PERFILES, clavePolitica } = require('../services/propuestas/ciclo/perfiles');
const R = require('../services/propuestas/ciclo/config-ciclo-real');
const V2 = require('../services/propuestas/aplicar-propuesta-v2');
const { INDICES_DECISION, INDICES_APLICACION } = require('../services/propuestas/indices-propuestas');
const { fechaMontevideo } = require('../services/propuestas/plan-aplicacion-requisito-v2');
const CLI = require('./ciclo-checkmig-v2');

const fx = (...p) => readFileSync(path.join(__dirname, 'fixtures', ...p), 'utf8').replace(/\r\n/g, '\n');
const REAL = Object.fromEntries(F.PAGINAS.map(p => [p, fx('china-exencion-visa', `${p}-2026-12-29.html`)]));
const CN = JSON.parse(fx('ar-br-cl', 'api-destinos-2026-11-25.json')).find(d => d.codigo_iso === 'CN');
const PUB = CN.requisitos.find(r => r.tipo === 'visa');
const PUB_PAS = CN.requisitos.find(r => r.tipo === 'validez_pasaporte');
const POLITICA = 'embajada-china-cn-visa-uy@1', POLITICA_PAS = 'embajada-china-cn-pasaporte-uy@1';
const extraer = (p, dia_pekin = '2026-12-29') => F.extraer(JSON.stringify({ ...REAL, dia_pekin, ...p }));
// Reemplazo que falla si no encontró el texto: una mutación que no cambia nada no prueba nada.
const cambiar = (h, de, a) => { const i = h.indexOf(de); assert.ok(i >= 0, `fixture sin ${JSON.stringify(de)}`); return h.slice(0, i) + a + h.slice(i + de.length); };
const en = (pagina, ...pares) => ({ [pagina]: pares.reduce((h, [de, a]) => cambiar(h, de, a), REAL[pagina]) });
const okHtml = h => () => new Response(h, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
const caida = () => new Response('x', { status: 503, headers: { 'content-type': 'text/html' } });
const lectura = (p = {}) => F.PAGINAS.map(k => okHtml({ ...REAL, ...p }[k]));
const T0 = new Date('2026-12-29T12:00:00.000Z');
const leer = async (respuestas, ahora = T0) => {
  const cola = [...respuestas], urls = [];
  const r = await ad.leer({ fetch: async u => { urls.push(String(u)); return cola.shift()(); }, ahora: () => ahora });
  return { ...r, urls };
};
const FIN_E = '</strong></p></div>', FIN_P = 'and the United Kingdom.</p>', FIN_ES = 'hasta las 24:00 del 31 de diciembre de 2028.';

(async () => {
  let rs, servidor;
  try {
    // ---- 1. Extracción ----
    const VALOR = { requerida: 'no', dias: 30, exencion_hasta: '2028-12-31' };
    const e0 = extraer({});
    assert.deepEqual([e0.estado, e0.campos.visa.valor], ['ok', VALOR], e0.campos.visa.motivo);
    assert.ok(e0.campos.visa.evidencia.length <= 10 && e0.campos.visa.evidencia.every(t => t.length <= 240));
    // Pasaporte: las dos reglas, con su propia evidencia; los meses se capturan, no se suponen.
    assert.deepEqual([e0.campos.pasaporte.estado, e0.campos.pasaporte.valor], ['ok', { meses_min: 6 }]);
    assert.match(e0.campos.pasaporte.evidencia.join('\n'), /^En el caso de los titulares de pasaportes uruguayos, .+validez mínima de seis meses\.\nFor foreign nationals, .+at least the duration of intended stay in China is needed\.$/);
    const TRES = en('embajada', ['validez mínima de seis meses', 'validez mínima de tres meses']);
    assert.equal(extraer(TRES).campos.pasaporte.valor?.meses_min, 3);
    // Que se sume otro país, o que cambie la hora de publicación, no afecta a los uruguayos.
    assert.equal(extraer({ ...en('embajada', ['Perú, Uruguay', 'Perú, Ecuador, Uruguay'], ['2026-12-01 15:30', '2027-01-05 09:00']), ...en('reglas', ['of 50', 'of 51']) }).estado, 'ok');
    // Una prórroga nueva publicada en las dos páginas se lee sola; los días se capturan, no se suponen.
    const P2030 = { ...en('embajada', ['diciembre de 2028', 'diciembre de 2030']), ...en('prorroga', ['countries (see the list below) until December 31, 2028', 'countries (see the list below) until December 31, 2030']) };
    assert.equal(extraer(P2030).campos.visa.valor?.exencion_hasta, '2030-12-31');

    const MUT = [
      ['Uruguay sale de la lista de la embajada', en('embajada', ['Perú, Uruguay, ', 'Perú, ']), 'exclusion'],
      ['Uruguay sale de la lista de Migraciones', en('prorroga', ['Peru, Uruguay, ', 'Peru, ']), 'exclusion'],
      ['Uruguay sale de las preguntas', en('reglas', ['Uruguay', 'Paraguay']), 'exclusion'],
      ['aclaración junto a Uruguay', en('embajada', ['Perú, Uruguay, ', 'Perú, Uruguay (hasta 15 días), ']), 'no_reconocido'],
      ['excepción al final de la lista', en('prorroga', [FIN_P, 'and the United Kingdom. This does not apply to Uruguay.</p>']), 'no_reconocido'],
      ['vencimiento distinto entre fuentes', en('embajada', ['diciembre de 2028', 'diciembre de 2027']), 'contradiccion'],
      ['vencimiento sin fecha', en('embajada', [FIN_ES, 'hasta nuevo aviso.']), 'no_reconocido'],
      ['30 días contra 15 en la embajada', en('embajada', ['no superior a 30 días', 'no superior a 15 días']), 'contradiccion'],
      ['conteo con otros días', en('reglas', ['lasts for 30', 'lasts for 15']), 'contradiccion'],
      ['turismo deja de estar cubierto', en('embajada', ['negocios, turismo, visita', 'negocios, visita']), 'no_reconocido'],
      ['turismo pasa a los excluidos', en('reglas', ['work, study,', 'tourism, work, study,']), 'no_reconocido'],
      ['nacionalidad del pasaporte sin aclarar', en('embajada', ['deberá ser uruguaya. ', 'podrá ser cualquiera. ']), 'no_reconocido'],
      ['condición nueva en un párrafo', en('embajada', [FIN_E, '</strong></p><p>Se exige registro previo en línea.</p></div>']), 'condicionada'],
      ['condición nueva como texto suelto', en('reglas', ['<div class="zoom">', '<div class="zoom">Suspended.']), 'condicionada'],
      ['aviso fuera del contenido', en('embajada', ['<div style="clear:both;"></div>', '<div>Exención suspendida.</div>']), 'condicionada'],
      ['aviso como imagen', en('embajada', [FIN_E, '</strong></p><img src="aviso.jpg"></div>']), 'condicionada'],
      ['otra imagen en el lugar del vencimiento', en('reglas', ['part/243553.jpg', 'part/999999.jpg']), 'condicionada'],
      ['párrafo de los uruguayos ausente', { embajada: REAL.embajada.replace(/<strong>En el caso[\s\S]*?<\/strong>/, '') }, 'sin_evidencia'],
      ['párrafo de los uruguayos repetido', en('embajada', [FIN_E, '</strong></p><p>Los pasaportes uruguayos requieren visa.</p></div>']), 'sin_evidencia'],
      ['Migraciones deja de pedir que cubra la estadía', en('reglas', ['at least the duration of intended stay', 'at least six months beyond the intended stay']), 'no_reconocido'],
      ['validez de la embajada sin número', en('embajada', ['validez mínima de seis meses', 'validez suficiente']), 'no_reconocido'],
      ['contenido sin delimitar', en('prorroga', ['<div class="zoom">', '<div class="otro">']), 'sin_evidencia']
    ];
    for (const [nombre, p, motivo] of MUT) {
      const x = extraer(p);
      assert.deepEqual([x.estado, x.campos.visa.valor, x.campos.visa.motivo?.split(':')[0]], ['ambiguo', null, motivo], `${nombre}: ${x.campos.visa.motivo}`);
      assert.deepEqual([x.campos.pasaporte.estado, x.campos.pasaporte.valor], ['ambiguo', null], `${nombre}: el pasaporte tampoco se confirma`);
    }
    // Vencimiento: rige el 31/12/2028 y deja de regir el 1/1/2029, en hora de Pekín, aunque las páginas no cambien.
    assert.equal(extraer({}, '2028-12-31').estado, 'ok');
    assert.match(extraer({}, '2029-01-01').campos.visa.motivo, /^exclusion: la exención venció el 2028-12-31/);
    assert.deepEqual(['2028-12-31T15:59:59Z', '2028-12-31T16:00:00Z'].map(F.diaPekin), ['2028-12-31', '2029-01-01']);
    assert.equal(F.extraer(JSON.stringify(REAL)).estado, 'ambiguo', 'sin fecha de lectura no se confirma la vigencia');
    const mut = n => MUT.find(m => m[0] === n)[1];
    const SIN_UY = mut('Uruguay sale de la lista de la embajada');

    // ---- 2. Adaptador ----
    const le = await leer(lectura());
    assert.deepEqual([le.tipo, le.url, le.urls, le.hechos.visa_requerida, le.hechos.exencion_hasta], ['hechos', F.URL_PAGINA, Object.values(F.URLS), 'no', '2028-12-31']);
    assert.deepEqual([le.hechos.pasaporte_meses_min_segun_embajada, le.hechos.pasaporte_validez_segun_migraciones], [6, 'duracion_de_la_estadia'], 'las dos reglas del pasaporte, por separado');
    assert.equal((await leer(lectura(), new Date('2028-12-31T16:00:00Z'))).tipo, 'ambiguo', 'vencida');
    for (let i = 0; i < 3; i++) {
      const r = await leer([...lectura().slice(0, i), caida]);
      assert.deepEqual([r.tipo, r.motivo, r.urls.length], ['no_disponible', 'http_503', i + 1], `caída en la página ${i + 1}`);
    }
    assert.equal((await leer([() => new Response(null, { status: 302, headers: { location: 'https://ejemplo.invalid/' } })])).motivo, 'redireccion_fuera_del_sitio');
    const prop = l => ({ payload: { version_contrato: '2.0', campo: 'requisito', fuentes: [{ nombre: l.fuente_nombre, url: l.url, algoritmo_hechos_hash: l.algoritmo_hechos_hash, hechos: l.hechos, hechos_hash: l.hechos_hash }] } });
    assert.equal(elegirAdaptadorV2(prop(le)), ad, 'exactamente un adaptador compatible');
    for (const c of [{ visa_requerida: 'si' }, { exencion_hasta: '2028-02-31' }, { exencion_hasta: null }, { pasaporte_meses_min_segun_embajada: 0 }, { pasaporte_meses_min_segun_embajada: '6' }, { pasaporte_validez_segun_migraciones: '6_meses' }, { estadia_dias_max: 0 }, { motivos_excluidos: '' }, { extra: 1 }, { contexto: { ...le.hechos.contexto, nacionalidad: 'PY' } }]) {
      assert.equal(ad.compatibilidad(prop({ ...le, hechos: { ...le.hechos, ...c } })).codigo, 'hechos_guardados_no_canonicos', JSON.stringify(c));
    }

    // ---- 3. Perfil ----
    const desc = descripcionCnVisa(le.hechos);
    assert.equal(desc, 'No necesita visa para viajar por turismo a China continental hasta 30 días con pasaporte común uruguayo. La exención rige hasta las 24:00 del 31/12/2028. Los 30 días se cuentan desde el día siguiente al ingreso y se puede ingresar más de una vez. Condiciones de la Embajada de China en Uruguay: el pasaporte debe indicar nacionalidad uruguaya y tener al menos 6 meses de validez. La misma exención cubre negocios, visitas a familiares o amigos, intercambios y tránsito, con el mismo máximo de días. No sirve para trabajar, estudiar ni hacer prensa. Para esos motivos o para más de 30 días hay que tramitar la visa antes de viajar. Migraciones de China recomienda llevar pasajes, reservas de alojamiento o invitación que respalden el motivo del viaje, y decide el ingreso en la frontera.', 'descripción canónica exacta');
    const HOY = fechaMontevideo(T0);
    const cl = (req, l = le) => ciclo.clasificar(req, l, cnVisa, { hoy: HOY });
    const c0 = cl(PUB);
    assert.match(PUB.descripcion, /^Hasta el 31 de diciembre de 2026/);
    assert.deepEqual([c0.accion, c0.tipo_cambio, c0.cambios.map(c => [c.campo, c.propuesto.valor]), c0.observaciones.map(o => o.codigo)],
      ['cambio_aplicable', 'procedencia', [['descripcion', desc], ['fuente', F.URL_PAGINA]], ['cambio_de_procedencia', 'descripcion_reemplazada']]);
    const canon = { ...PUB, descripcion: desc, fuente: F.URL_PAGINA };
    assert.deepEqual([cl(canon).accion, cl(canon).fecha_verificacion.efecto], ['sin_cambio', 'no_se_renueva']);
    // Ya migrado: otra prórroga propone la fecha nueva; vencida sin prórroga, revisión humana.
    assert.match(cl(canon, await leer(lectura(P2030))).cambios[0].propuesto.valor, /24:00 del 31\/12\/2030/);
    assert.deepEqual([cl(canon, await leer(lectura(), new Date('2029-01-02T00:00:00Z')))].map(x => [x.accion, x.motivo]), [['revision_humana', 'lectura_ambigua']]);
    for (const k of ['link', 'costo', 'plazo_antes_del_vuelo', 'recomendado']) assert.equal(cl({ ...PUB, [k]: 'x' }).motivo, 'campos_sin_respaldo', k);
    for (const r of CN.requisitos.filter(x => x.tipo !== 'visa')) assert.equal(cl(r).motivo, 'requisito_fuera_de_perfil', r.tipo);

    // Pasaporte: la embajada como autora de los 6 meses y Migraciones aparte. La visa dice lo mismo.
    const descPas = descripcionCnPasaporte(le.hechos);
    assert.equal(descPas, 'Para entrar a China continental con la exención de visa, la Embajada de China en Uruguay pide que el pasaporte uruguayo tenga al menos 6 meses de validez. Migraciones de China indica, para todos los extranjeros, que cubra como mínimo toda la estadía.', 'descripción canónica del pasaporte');
    const clp = (req, l = le) => ciclo.clasificar(req, l, cnPasaporte, { hoy: HOY });
    const p0 = clp(PUB_PAS);
    assert.equal(PUB_PAS.descripcion, 'El documento de viaje debe ser válido por la duración total de la estadía.');
    assert.deepEqual([p0.accion, p0.tipo_cambio, p0.cambios.map(c => [c.campo, c.propuesto.valor])], ['cambio_aplicable', 'procedencia', [['descripcion', descPas], ['fuente', F.URL_PAGINA]]]);
    assert.equal(clp({ ...PUB_PAS, descripcion: descPas, fuente: F.URL_PAGINA }).accion, 'sin_cambio');
    assert.equal(clp({ ...PUB_PAS, link: 'x' }).motivo, 'campos_sin_respaldo');
    assert.equal(clp(PUB_PAS, await leer(lectura(), new Date('2029-01-02T00:00:00Z'))).motivo, 'lectura_ambigua', 'la condición vence con la exención');
    for (const r of CN.requisitos.filter(x => x.tipo !== 'validez_pasaporte')) assert.equal(clp(r).motivo, 'requisito_fuera_de_perfil', r.tipo);
    const h3 = (await leer(lectura(TRES))).hechos;
    assert.ok([descripcionCnVisa(h3), descripcionCnPasaporte(h3)].every(d => /al menos 3 meses/.test(d)), 'los meses de las dos descripciones cambian juntos');

    // ---- 4. Política ----
    const OPS = JSON.stringify([{ usuario_atlas: 'ciclo-proceso', db: 'admin', identificador: 'proceso.ciclo' }]);
    const env = politicas => ({ MONGODB_URI_CICLO: 'mongodb+srv://ciclo:SECRETO@ejemplo.invalid/x', OPERADORES_AUTORIZADOS_JSON: OPS,
      CICLO_V2_AUTORIZACION_JSON: JSON.stringify(politicas.map(politica => ({ politica, autorizada_por: 'persona.autorizante', autorizada_en: new Date(Date.now() - 60_000).toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString() }))) });
    const OTRAS = [...new Set(PERFILES.filter(p => ![cnVisa, cnPasaporte].includes(p)).map(clavePolitica))];
    assert.deepEqual([cnVisa, cnPasaporte].map(clavePolitica), [POLITICA, POLITICA_PAS]);
    const sin = env(OTRAS), con = env([POLITICA]), conPas = env([POLITICA_PAS]);
    const habilitada = (e, perfil) => R.cargarConfigCicloReal(e, new Date(), { perfil }).politica_habilitada;
    assert.deepEqual([habilitada(sin, cnVisa.nombre), habilitada(con, cnVisa.nombre), habilitada(sin, cnPasaporte.nombre), habilitada(conPas, cnPasaporte.nombre)], [false, true, false, true]);
    assert.ok(PERFILES.filter(p => p !== cnVisa).every(p => !habilitada(con, p.nombre)), 'la política de la visa no habilita otro requisito');
    assert.ok(PERFILES.filter(p => p !== cnPasaporte).every(p => !habilitada(conPas, p.nombre)), 'la política del pasaporte no habilita otro requisito');

    // ---- 5. Mongo efímero ----
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    const { crearApp } = require('../app');
    rs = await MongoMemoryReplSet.create({ binary: { version: '8.0.32' }, replSet: { count: 1 } });
    await mongoose.connect(rs.getUri('buscador_visa_china'), { autoIndex: false, autoCreate: false, monitorCommands: true });
    const conexion = mongoose.connection, col = n => conexion.db.collection(n);
    servidor = await new Promise((ok, mal) => { const s = crearApp({ panel: { registrar: () => {} } }).listen(0, '127.0.0.1', () => ok(s)); s.on('error', mal); });
    const api = async () => { const r = await globalThis.fetch(`http://127.0.0.1:${servidor.address().port}/api/destinos`); assert.equal(r.status, 200); return (await r.json()).find(d => d.codigo_iso === 'CN').requisitos; };
    const visaApi = async () => (await api()).find(r => r.tipo === 'visa');
    const otrosApi = async () => JSON.stringify((await api()).filter(r => r.tipo !== 'visa'));
    const sembrar = async () => {
      await conexion.db.dropDatabase();
      for (const s of new Map([...INDICES_DECISION, ...INDICES_APLICACION, V2.INDICE_TRANSVERSAL].map(x => [`${x.coleccion}/${x.nombre}`, x])).values()) {
        await col(s.coleccion).createIndex(s.clave, { name: s.nombre, unique: true, ...(s.partialFilterExpression ? { partialFilterExpression: s.partialFilterExpression } : {}) });
      }
      // La API serializa la fecha con hora; Atlas guarda el texto AAAA-MM-DD.
      await col('destinos').insertOne({ _id: new ObjectId(CN._id), pais: CN.pais, codigo_iso: 'CN', requisitos: CN.requisitos.map(r => ({ ...r, _id: new ObjectId(r._id),
        ...(typeof r.fecha_verificacion === 'string' ? { fecha_verificacion: r.fecha_verificacion.slice(0, 10) } : {}) })) });
    };
    const correr = async (e, respuestas, perfil = cnVisa) => {
      const cola = [...respuestas], lineas = [];
      const codigo = await CLI.ejecutarReal(e, l => lineas.push(l), { conexion, usuariosAutenticados: async () => [{ user: 'ciclo-proceso', db: 'admin' }],
        fetch: async u => { const r = cola.shift(); if (!r) throw new Error(`consulta no esperada a ${u}`); return r(); }, uuid: () => crypto.randomUUID(), resumen: () => {} }, { perfil: perfil.nombre });
      assert.equal(cola.length, 0, `quedaron respuestas sin consumir\n${lineas.join('\n')}`);
      const reg = lineas.filter(l => l.startsWith('REGISTRO_EJECUCION '));
      assert.equal(reg.length, 1);
      return { codigo, registro: JSON.parse(reg[0].slice('REGISTRO_EJECUCION '.length)), lineas };
    };
    const huella = async () => JSON.stringify(await Promise.all(['destinos', 'propuestas_cambio', 'eventos_propuesta', 'intentos_aplicacion', 'inicios_intento_aplicacion', 'historial_cambios']
      .map(n => col(n).find({}).sort({ _id: 1 }).toArray())));

    await sembrar();
    let h = await huella();
    const inf = await correr(sin, lectura());
    assert.deepEqual([inf.codigo, inf.registro.modo, inf.registro.motivo], [2, 'informe', 'politica_no_habilitada']);
    assert.equal((await correr(con, [okHtml(REAL.embajada), caida])).codigo, 4);
    const amb = await correr(con, lectura(SIN_UY));
    assert.deepEqual([amb.codigo, amb.registro.motivo], [3, 'lectura_ambigua']);
    assert.equal(await huella(), h, 'sin política, caída o ambigua: cero escrituras');

    const otros = await otrosApi();
    const ap = await correr(con, [...lectura(), ...lectura()]);
    assert.deepEqual([ap.codigo, ap.registro.resultado, ap.registro.estado_propuesta], [0, 'exito', 'aplicada'], ap.lineas.join('\n'));
    const v = await visaApi();
    assert.deepEqual([v.obligatorio, v.estado, v.fuente, v.descripcion, String(v.fecha_verificacion).slice(0, 10)], ['no', 'confirmado', F.URL_PAGINA, desc, fechaMontevideo(new Date())]);
    assert.equal(await otrosApi(), otros, 'tarjeta de llegada, vacuna, pasaporte, tasa y menores no cambian');
    // Pasaporte, en la misma tanda: las dos fichas publicadas dicen lo mismo y citan a la embajada.
    const sinPas = async () => JSON.stringify((await api()).filter(r => r.tipo !== 'validez_pasaporte'));
    h = await huella();
    assert.equal((await correr(con, lectura(), cnPasaporte)).codigo, 2, 'con la política de la visa sola, el pasaporte solo se informa');
    assert.equal(await huella(), h);
    const resto = await sinPas();
    const apPas = await correr(conPas, [...lectura(), ...lectura()], cnPasaporte);
    assert.deepEqual([apPas.codigo, apPas.registro.resultado, apPas.registro.estado_propuesta], [0, 'exito', 'aplicada'], apPas.lineas.join('\n'));
    const pas = (await api()).find(r => r.tipo === 'validez_pasaporte');
    assert.deepEqual([pas.obligatorio, pas.estado, pas.fuente, pas.descripcion], ['si', 'confirmado', F.URL_PAGINA, descPas]);
    assert.equal(await sinPas(), resto, 'visa, tarjeta de llegada, vacuna, tasa y menores no cambian');
    assert.ok([v.descripcion, pas.descripcion].every(d => /Embajada de China en Uruguay/.test(d) && /al menos 6 meses/.test(d)), 'visa y pasaporte coherentes en la API');
    h = await huella();
    assert.deepEqual([(await correr(conPas, lectura(), cnPasaporte)).registro.resultado, await huella()], ['sin_cambio', h]);
    const rep = await correr(con, lectura());
    assert.deepEqual([rep.codigo, rep.registro.resultado], [0, 'sin_cambio']);
    assert.equal(await huella(), h, 'repetición sin escrituras');

    // Entre la detección y la aplicación Uruguay sale de la lista, o cambia el vencimiento: nada se publica.
    for (const [nombre, p, veces, estado] of [['sin Uruguay', SIN_UY, 1, 'revision_requerida'], ['otro vencimiento', P2030, 2, 'obsoleta']]) {
      await sembrar();
      const antes = JSON.stringify(await api());
      const x = await correr(con, [...lectura(), ...Array.from({ length: veces }, () => lectura(p)).flat()]);
      assert.deepEqual([x.codigo, x.registro.estado_propuesta], [3, estado], `${nombre}\n${x.lineas.join('\n')}`);
      assert.equal(JSON.stringify(await api()), antes, `${nombre}: nada publicado`);
    }

    assert.equal(globalThis.__SOLO_LOOPBACK__.bloqueados.length, 0, 'ninguna conexión externa');
    process.exitCode = 0;
    console.log(`Visa y pasaporte de China 2.0: extracción (${MUT.length} mutaciones), vencimiento, adaptador, perfiles, políticas propias, aplicación → API, repetición y segunda lectura: OK`);
  } catch (err) {
    process.exitCode = 1;
    console.error(err);
  } finally {
    if (servidor) await new Promise(ok => servidor.close(ok));
    await mongoose.disconnect().catch(() => {});
    if (rs) await rs.stop().catch(() => {});
  }
})();
