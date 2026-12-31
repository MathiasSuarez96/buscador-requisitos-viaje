// Vietnam: visa y pasaporte (Autoridad Nacional de Turismo y Departamento de Inmigración), alta PREPARADA y no activada.
//  1. Extracción con las dos páginas reales y mutaciones (contradicción, contenido nuevo, Uruguay exento).
//  2. Adaptador: hechos, caída en cada página, compatibilidad y hechos manipulados.
//  3. Textos exactos del alta; los perfiles de mantenimiento usan las mismas descripciones.
//  4. Entrada y políticas: VN no está activado; una política por requisito, separada de la del alta.
//  5. Mongo efímero + GET /api/destinos: informe, caída, ambigua e inestable sin escribir; alta; mantenimiento después.
// Nada toca Atlas ni la red (preload solo-loopback). exitCode = 1 hasta la última aserción.
const assert = require('node:assert/strict');
if (!globalThis.__SOLO_LOOPBACK__) throw new Error('Se requiere preload-solo-loopback');
process.exitCode = 1;
const path = require('node:path');
const crypto = require('node:crypto');
const { readFileSync } = require('node:fs');
const mongoose = require('../config/mongoose');
const { ObjectId } = require('mongodb');
const F = require('../services/propuestas/fuentes/vietnam-evisa');
const ad = require('../services/propuestas/adaptadores/v2/vietnam-evisa');
const { elegirAdaptadorV2 } = require('../services/propuestas/adaptadores/v2');
const ciclo = require('../services/propuestas/ciclo/ciclo-revalidacion-v2');
const { vnVisa, vnPasaporte, descripcionVnVisa, descripcionVnPasaporte } = require('../services/propuestas/ciclo/perfiles-vietnam');
const { PERFILES, clavePolitica } = require('../services/propuestas/ciclo/perfiles');
const A = require('../services/propuestas/altas/alta-destino-v1');
const { POLITICAS_ALTA } = require('../services/propuestas/altas/perfiles-alta');
const VN = require('../services/propuestas/altas/perfil-alta-vietnam');
const R = require('../services/propuestas/ciclo/config-ciclo-real');
const V2 = require('../services/propuestas/aplicar-propuesta-v2');
const { INDICES_DECISION, INDICES_APLICACION } = require('../services/propuestas/indices-propuestas');
const { fechaMontevideo } = require('../services/propuestas/plan-aplicacion-requisito-v2');
const CLI = require('./ciclo-checkmig-v2');

const fx = (...p) => readFileSync(path.join(__dirname, 'fixtures', ...p), 'utf8').replace(/\r\n/g, '\n');
const REAL = Object.fromEntries(F.PAGINAS.map(p => [p, fx('vietnam-evisa', `${p}-2026-12-30.html`)]));
const POLITICA_ALTA = 'alta-vietnam@1', POLITICA = 'vietnam-evisa-visa-uy@1', POLITICA_PAS = 'vietnam-evisa-pasaporte-uy@1';
const extraer = p => F.extraer(JSON.stringify({ ...REAL, ...p }));
// Reemplazo que falla si no encontró el texto: una mutación que no cambia nada no prueba nada.
const cambiar = (h, de, a) => { const i = h.indexOf(de); assert.ok(i >= 0, `fixture sin ${JSON.stringify(de)}`); return h.slice(0, i) + a + h.slice(i + de.length); };
const en = (pagina, ...pares) => ({ [pagina]: pares.reduce((h, [de, a]) => cambiar(h, de, a), REAL[pagina]) });
const okHtml = h => () => new Response(h, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
const caida = () => new Response('x', { status: 503, headers: { 'content-type': 'text/html' } });
const lectura = (p = {}) => F.PAGINAS.map(k => okHtml({ ...REAL, ...p }[k]));
const leer = async respuestas => {
  const cola = [...respuestas], urls = [];
  const r = await ad.leer({ fetch: async u => { urls.push(String(u)); return cola.shift()(); }, ahora: () => new Date('2026-12-30T16:00:00.000Z') });
  return { ...r, urls };
};
const CUERPO = '<div class="vnat-art-body article-body">';

(async () => {
  let rs, servidor;
  try {
    // ---- 1. Extracción ----
    const e0 = extraer({});
    assert.equal(e0.estado, 'ok', e0.campos.visa.motivo);
    assert.deepEqual([e0.campos.visa.valor, e0.campos.pasaporte.valor], [{ requerida: 'si', dias: 90, usd_una_entrada: 25, usd_multiple: 50, demora_min: 3, demora_max: 5, puntos_ingreso: 83, phu_quoc_dias: 30 }, { meses_min: 6, paginas_min: 2 }]);
    // La ubicación supuesta del visitante y el cambio de año no son cambios de reglas.
    assert.equal(extraer(en('turismo', ['Rach Gia', 'Montevideo'], ['Last Updated: 2026', 'Last Updated: 2027'], ['&copy; 2026', '&copy; 2027'])).estado, 'ok');
    // Que se exima a otro país no afecta a los uruguayos; un arancel o una demora nuevos se capturan, no se suponen.
    assert.equal(extraer(en('turismo', ['Chile, Panama', 'Chile, Panama, Peru'])).estado, 'ok');
    const TASA = en('turismo', ['USD $25', 'USD $30'], ['3 – 5 working days', '4 – 7 working days']);
    assert.deepEqual((v => [v.usd_una_entrada, v.usd_multiple, v.demora_min, v.demora_max])(extraer(TASA).campos.visa.valor), [30, 50, 4, 7]);

    const MUT = [
      ['Uruguay pasa a estar exento', en('turismo', ['Chile, Panama', 'Chile, Panama, Uruguay']), 'exclusion'],
      ['regla propia para Uruguay en un aviso', en('turismo', [CUERPO, `${CUERPO}<p>From January 2027, citizens of Uruguay are exempt.</p>`]), 'exclusion'],
      ['aclaración en una lista de exentos', en('turismo', ['Chile, Panama', 'Chile, Panama (and other Mercosur countries)']), 'no_reconocido'],
      ['la e-Visa deja de ser para todos', en('turismo', ['citizens of ALL countries', 'citizens of 80 countries']), 'no_reconocido'],
      ['vigencia distinta entre las dos páginas', en('inmigracion', ['&nbsp;90 days, single', '&nbsp;30 days, single']), 'contradiccion'],
      ['vigencia distinta según las entradas', en('turismo', ['Single Entry (Valid for up to 90', 'Single Entry (Valid for up to 30']), 'contradiccion'],
      ['la e-Visa múltiple pasa a 30 días', en('turismo', ['Multiple Entry (Valid for up to 90', 'Multiple Entry (Valid for up to 30']), 'contradiccion'],
      ['otro portal en Turismo', { turismo: REAL.turismo.replace(/>(\s*)https:\/\/evisa\.gov\.vn/g, '>$1https://evisa-vietnam.com') }, 'contradiccion'],
      ['otro portal en Inmigración', { inmigracion: REAL.inmigracion.replace(/https:\/\/evisa\.gov\.vn/g, 'https://evisa2.gov.vn') }, 'contradiccion'],
      ['pasaporte: 6 meses y 3 meses', en('turismo', ['at least 6 months</b> from the date of arrival', 'at least 3 months</b> from the date of arrival']), 'contradiccion'],
      ['pasaporte: sin fecha de referencia', en('turismo', ['months</b> beyond their date of entry', 'months</b>']), 'no_reconocido'],
      ['puntos de ingreso que no suman', en('turismo', ['83 official', '90 official']), 'contradiccion'],
      ['Phu Quoc deja de aceptar conexiones', { turismo: REAL.turismo.replace(/ \(or transiting through[^)]*\)/, '') }, 'no_reconocido'],
      ['demora sin plazo', en('turismo', ['3 – 5 working days', 'varies']), 'no_reconocido'],
      ['la tasa pasa a ser reembolsable', en('inmigracion', ['will not be refunded', 'will be refunded']), 'no_reconocido'],
      ['condición nueva en el contenido', en('turismo', [CUERPO, `${CUERPO}<p>Applicants must show proof of insurance.</p>`]), 'condicionada'],
      ['aviso nuevo en la cabecera', en('turismo', ['Latest updates on destinations', 'E-Visa service suspended']), 'condicionada'],
      ['aviso nuevo en Inmigración', en('inmigracion', ['Conditions for being granted e-visa', 'New conditions for being granted e-visa']), 'condicionada'],
      ['aviso como imagen', en('turismo', [CUERPO, `${CUERPO}<img src="/aviso.jpg">`]), 'condicionada'],
      ['punto de ingreso eliminado de la lista', en('turismo', ['Tan Son Nhat International Airport', 'Tan Son Nhat (closed)']), 'condicionada'],
      ['arancel repetido con otro valor', en('turismo', [CUERPO, `${CUERPO}<p>Single Entry (Valid for up to 90 days) – USD $99</p>`]), 'sin_evidencia'],
      ['contenido sin delimitar', en('turismo', [CUERPO, '<div class="otro">']), 'sin_evidencia']
    ];
    for (const [nombre, p, motivo] of MUT) {
      const x = extraer(p);
      assert.deepEqual([x.estado, x.campos.visa.valor, x.campos.pasaporte.valor, x.campos.visa.motivo?.split(':')[0]], ['ambiguo', null, null, motivo], `${nombre}: ${x.campos.visa.motivo}`);
    }
    const mut = n => MUT.find(m => m[0] === n)[1];
    const EXENTO = mut('Uruguay pasa a estar exento'), CONTRA = mut('vigencia distinta entre las dos páginas'), NUEVO = mut('condición nueva en el contenido');

    // ---- 2. Adaptador ----
    const le = await leer(lectura());
    assert.deepEqual([le.tipo, le.url, le.urls, le.hechos.visa_requerida], ['hechos', F.URL_PAGINA, Object.values(F.URLS), 'si']);
    for (let i = 0; i < 2; i++) {
      const r = await leer([...lectura().slice(0, i), caida]);
      assert.deepEqual([r.tipo, r.motivo, r.urls.length], ['no_disponible', 'http_503', i + 1], `caída en la página ${i + 1}`);
    }
    const prop = l => ({ payload: { version_contrato: '2.0', campo: 'requisito', fuentes: [{ nombre: l.fuente_nombre, url: l.url, algoritmo_hechos_hash: l.algoritmo_hechos_hash, hechos: l.hechos, hechos_hash: l.hechos_hash }] } });
    assert.equal(elegirAdaptadorV2(prop(le)), ad, 'exactamente un adaptador compatible');
    for (const c of [{ visa_requerida: 'no' }, { evisa_una_entrada_usd: '25' }, { evisa_demora_dias_habiles_min: 9 }, { evisa_portal: 'https://evisa-vietnam.com' }, { phu_quoc_alcance: 'todo_el_pais' }, { pasaporte_meses_min: 0 }, { extra: 1 }, { contexto: { ...le.hechos.contexto, nacionalidad: 'CL' } }]) {
      assert.equal(ad.compatibilidad(prop({ ...le, hechos: { ...le.hechos, ...c } })).codigo, 'hechos_guardados_no_canonicos', JSON.stringify(c));
    }
    assert.deepEqual([F.normalizarHechos(le.hechos).ok, F.normalizarHechos({ ...le.hechos, evisa_portal: 'https://evisa-vietnam.com' }).ok], [true, false], 'otro portal no es un hecho válido');

    // ---- 3. Textos ----
    const HOY = '2026-12-30';
    const req = VN.construirRequisitos(le.hechos, { hoy: HOY });
    const DV = 'Necesita visa para viajar por turismo a Vietnam con pasaporte común uruguayo. Puede pedir la visa electrónica (e-Visa) antes de viajar, estando fuera de Vietnam, en el portal oficial https://evisa.gov.vn. Vigencia: hasta 90 días. Arancel oficial: USD 25 para una sola entrada o USD 50 para entradas múltiples. Si va a salir de Vietnam y volver a entrar, necesita la de entradas múltiples. El pago es electrónico y no se devuelve si rechazan la solicitud. Demora informada: 3 a 5 días hábiles. La demora del trámite no cuenta como parte de la vigencia: la estadía tiene que quedar dentro de las fechas que figuran en la e-Visa. Se ingresa por el punto que indica la e-Visa, que tiene que coincidir con el viaje; hay 83 puntos habilitados para entrar y salir. Excepción: no necesita visa para estar hasta 30 días solo en la isla de Phu Quoc si llega a su aeropuerto en vuelo directo desde el exterior o con conexión por la zona de tránsito internacional de un aeropuerto vietnamita. Para ir al resto del país necesita visa.';
    const DP = 'El pasaporte debe tener al menos 6 meses de validez desde la fecha de ingreso a Vietnam y 2 páginas en blanco para los sellos.';
    assert.deepEqual(req.slice(0, 2), [{ tipo: 'visa', obligatorio: 'si', descripcion: DV, fuente: F.URL_PAGINA, fecha_verificacion: HOY, estado: 'confirmado' },
      { tipo: 'validez_pasaporte', obligatorio: 'si', descripcion: DP, fuente: F.URL_PAGINA, fecha_verificacion: HOY, estado: 'confirmado' }]);
    // Lo que esta lectura no respalda queda aparte: sin confirmar, sin fuente y sin fecha de verificación.
    assert.deepEqual(req.slice(2).map(r => [r.tipo, Object.keys(r).join(','), r.obligatorio, r.estado]), ['formulario_digital', 'vacuna', 'tasa_aeropuerto', 'documentacion_menor'].map(t => [t, 'tipo,obligatorio,descripcion,estado', 'verificar', 'verificar']));
    assert.ok(req.slice(2).every(r => /^Pendiente de verificar/.test(r.descripcion)));
    assert.match(req[2].descripcion, /https:\/\/prearrival\.immigration\.gov\.vn\. .*30\/09\/2026, es un plan piloto voluntario .*Vietnam Airlines, en cambio, la exige/);
    assert.match(req[3].descripcion, /fiebre amarilla .*falta confirmarlo.*no es una exigencia permanente/);
    assert.throws(() => VN.construirRequisitos({ ...le.hechos, visa_requerida: 'no' }, { hoy: HOY }), /no confirman/);
    const ht = (await leer(lectura(TASA))).hechos;
    assert.match(descripcionVnVisa(ht), /USD 30 para una sola entrada o USD 50 .*4 a 7 días hábiles/);
    assert.match(descripcionVnPasaporte({ ...ht, pasaporte_meses_min: 7, pasaporte_paginas_min: 3 }), /7 meses .* 3 páginas/);

    // Mantenimiento: lo que publica el alta es exactamente el canónico de los perfiles.
    const cl = (r, l, perfil) => ciclo.clasificar(r, l, perfil, { hoy: HOY });
    assert.deepEqual([cl(req[0], le, vnVisa).accion, cl(req[1], le, vnPasaporte).accion], ['sin_cambio', 'sin_cambio']);
    const c1 = cl(req[0], await leer(lectura(TASA)), vnVisa);
    assert.deepEqual([c1.accion, c1.cambios.map(c => c.campo)], ['cambio_aplicable', ['descripcion']]);
    assert.equal(cl(req[0], await leer(lectura(EXENTO)), vnVisa).motivo, 'lectura_ambigua', 'una exención para uruguayos la decide una persona');
    for (const r of req.filter(x => x.tipo !== 'visa')) assert.equal(cl(r, le, vnVisa).motivo, 'requisito_fuera_de_perfil', r.tipo);
    for (const r of req.filter(x => x.tipo !== 'validez_pasaporte')) assert.equal(cl(r, le, vnPasaporte).motivo, 'requisito_fuera_de_perfil', r.tipo);

    // ---- 4. Entrada y políticas ----
    const real = JSON.parse(readFileSync(path.join(__dirname, '..', 'config', 'altas-destinos.json'), 'utf8'));
    assert.doesNotThrow(() => A.validarEntrada(real), 'la configuración publicada debe coincidir con los perfiles de alta');
    const ENTRADA = { version: 'altas-destinos-v1', destinos: [{ codigo_iso: 'VN', pais: 'Vietnam', perfil_alta: 'vietnam-evisa' }] };
    const [objetivo] = A.validarEntrada(ENTRADA);
    assert.throws(() => A.validarEntrada({ ...ENTRADA, destinos: [{ ...ENTRADA.destinos[0], pais: 'Viet Nam' }] }), A.ErrorEntradaAltas);
    assert.ok(POLITICAS_ALTA.includes(POLITICA_ALTA));
    assert.deepEqual([vnVisa, vnPasaporte].map(clavePolitica), [POLITICA, POLITICA_PAS]);
    const OPS = JSON.stringify([{ usuario_atlas: 'ciclo-proceso', db: 'admin', identificador: 'proceso.ciclo' }]);
    const env = politicas => ({ MONGODB_URI_CICLO: 'mongodb+srv://ciclo:SECRETO@ejemplo.invalid/x', OPERADORES_AUTORIZADOS_JSON: OPS,
      CICLO_V2_AUTORIZACION_JSON: JSON.stringify(politicas.map(politica => ({ politica, autorizada_por: 'persona.autorizante', autorizada_en: new Date(Date.now() - 60_000).toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString() }))) });
    const TODAS = [...new Set([...PERFILES.map(clavePolitica), ...POLITICAS_ALTA])];
    const autAlta = e => R.leerAutorizacion(e, new Date(), POLITICA_ALTA).autorizacion !== null;
    assert.deepEqual([TODAS.filter(p => p !== POLITICA_ALTA).some(p => autAlta(env([p]))), autAlta(env([POLITICA_ALTA]))], [false, true], 'ninguna otra política habilita el alta');
    const habilitados = p => PERFILES.filter(x => R.cargarConfigCicloReal(env([p]), new Date(), { perfil: x.nombre }).politica_habilitada);
    assert.deepEqual([POLITICA, POLITICA_PAS, POLITICA_ALTA].map(habilitados), [[vnVisa], [vnPasaporte], []], 'cada política habilita solo su requisito');

    // ---- 5. Mongo efímero ----
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    const { crearApp } = require('../app');
    rs = await MongoMemoryReplSet.create({ binary: { version: '8.0.32' }, replSet: { count: 1 } });
    await mongoose.connect(rs.getUri('buscador_vietnam'), { autoIndex: false, autoCreate: false, monitorCommands: true });
    const conexion = mongoose.connection, col = n => conexion.db.collection(n);
    servidor = await new Promise((ok, mal) => { const s = crearApp({ panel: { registrar: () => {} } }).listen(0, '127.0.0.1', () => ok(s)); s.on('error', mal); });
    const api = async () => { const r = await globalThis.fetch(`http://127.0.0.1:${servidor.address().port}/api/destinos`); assert.equal(r.status, 200); return r.json(); };
    for (const s of new Map([...INDICES_DECISION, ...INDICES_APLICACION, V2.INDICE_TRANSVERSAL, ...A.INDICES_ALTA].map(x => [`${x.coleccion}/${x.nombre}`, x])).values()) {
      await col(s.coleccion).createIndex(s.clave, { name: s.nombre, unique: true, ...(s.partialFilterExpression ? { partialFilterExpression: s.partialFilterExpression } : {}) });
    }
    // Los destinos ya publicados, para comprobar que el alta no los toca.
    const publicados = JSON.parse(fx('ar-br-cl', 'api-destinos-2026-11-25.json'));
    assert.ok(!publicados.some(d => d.codigo_iso === 'VN'));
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
      ['Turismo caída', [caida], 'fuente_no_disponible', 'http_503'],
      ['Inmigración caída', [...lectura().slice(0, 1), caida], 'fuente_no_disponible', 'http_503'],
      ['caída en la segunda lectura', [...lectura(), caida], 'fuente_no_disponible', 'http_503'],
      ['Uruguay exento', lectura(EXENTO), 'revision_humana', 'lectura_ambigua'],
      ['contradicción', lectura(CONTRA), 'revision_humana', 'lectura_ambigua'],
      ['contenido nuevo en la segunda lectura', [...lectura(), ...lectura(NUEVO)], 'revision_humana', 'lectura_ambigua'],
      ['aranceles distintos entre lecturas', [...lectura(), ...lectura(TASA)], 'revision_humana', 'cambio_no_confirmado']
    ]) {
      const r = await alta(respuestas, true);
      assert.deepEqual([r.resultado, r.motivo], [resultado, motivo], nombre);
    }
    assert.equal(await huella(), h, 'informe, caída, ambigua o inestable: cero escrituras');

    const antes = JSON.stringify(await api());
    assert.equal((await alta([...lectura(), ...lectura()], true)).resultado, 'creado');
    const vn = async () => (await api()).find(d => d.codigo_iso === 'VN');
    const creado = await vn();
    assert.deepEqual([creado.pais, creado.requisitos.map(r => [r.tipo, r.obligatorio, r.estado])], ['Vietnam', [['visa', 'si', 'confirmado'], ['validez_pasaporte', 'si', 'confirmado'],
      ...['formulario_digital', 'vacuna', 'tasa_aeropuerto', 'documentacion_menor'].map(t => [t, 'verificar', 'verificar'])]]);
    assert.deepEqual(creado.requisitos.slice(0, 2).map(r => [r.descripcion, r.fuente, String(r.fecha_verificacion).slice(0, 10)]), [DV, DP].map(d => [d, F.URL_PAGINA, fechaMontevideo(new Date())]));
    assert.equal(JSON.stringify((await api()).filter(d => d.codigo_iso !== 'VN')), antes, 'los demás destinos no cambian');
    h = await huella();
    assert.deepEqual([(await alta([], true)).resultado, await huella()], ['ya_existe', h], 'repetición sin lecturas ni escrituras');

    // Mantenimiento sobre lo que creó el alta.
    const correr = async (politicas, respuestas, perfil) => {
      const f = cola(respuestas), lineas = [];
      const codigo = await CLI.ejecutarReal(env(politicas), l => lineas.push(l), { conexion, usuariosAutenticados: async () => [{ user: 'ciclo-proceso', db: 'admin' }], fetch: f, uuid: () => crypto.randomUUID(), resumen: () => {} }, { perfil: perfil.nombre });
      assert.equal(f.pendientes(), 0, lineas.join('\n'));
      return { codigo, registro: JSON.parse(lineas.find(l => l.startsWith('REGISTRO_EJECUCION ')).slice('REGISTRO_EJECUCION '.length)), lineas };
    };
    for (const [p, perfil] of [[POLITICA, vnVisa], [POLITICA_PAS, vnPasaporte]]) assert.equal((await correr([p], lectura(), perfil)).registro.resultado, 'sin_cambio', perfil.nombre);
    assert.equal((await correr([POLITICA], lectura(CONTRA), vnVisa)).codigo, 3);
    assert.equal((await correr([POLITICA], [caida], vnVisa)).codigo, 4);
    assert.equal((await correr([POLITICA_PAS], lectura(TASA), vnVisa)).codigo, 2, 'la política del pasaporte no aplica un cambio de visa');
    assert.equal(await huella(), h, 'sin cambio, ambigua, caída o sin política: cero escrituras');
    const otros = JSON.stringify(creado.requisitos.filter(r => r.tipo !== 'visa'));
    const ap = await correr([POLITICA], [...lectura(TASA), ...lectura(TASA)], vnVisa);
    assert.deepEqual([ap.codigo, ap.registro.resultado], [0, 'exito'], ap.lineas.join('\n'));
    const despues = await vn();
    assert.match(despues.requisitos.find(r => r.tipo === 'visa').descripcion, /USD 30 para una sola entrada/);
    assert.equal(JSON.stringify(despues.requisitos.filter(r => r.tipo !== 'visa')), otros, 'pasaporte, formulario, vacuna, tasa y menores no cambian');
    assert.equal(JSON.stringify((await api()).filter(d => d.codigo_iso !== 'VN')), antes, 'los demás destinos tampoco');

    assert.equal(globalThis.__SOLO_LOOPBACK__.bloqueados.length, 0, 'ninguna conexión externa');
    process.exitCode = 0;
    console.log(`Vietnam 2.0: extracción (${MUT.length} mutaciones), adaptador, textos, entrada y políticas, alta → API y mantenimiento en Mongo efímero: OK`);
  } catch (err) {
    process.exitCode = 1;
    console.error(err);
  } finally {
    if (servidor) await new Promise(ok => servidor.close(ok));
    await mongoose.disconnect().catch(() => {});
    if (rs) await rs.stop().catch(() => {});
  }
})();
