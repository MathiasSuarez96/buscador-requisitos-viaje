// Alta de España (ES) desde EUR-Lex, PREPARADA como operación separada (no activada):
//  1. La entrada real (config/altas-destinos.json) sigue solo con DE; una entrada explícita con ES valida.
//  2. Construcción: visa confirmada con la descripción del lote; los otros cinco tipos en 'verificar'.
//  3. Política propia alta-eurlex-espana@1: las 11 vigentes no la habilitan.
//  4. Mongo efímero + GET /api/destinos: informe sin escrituras; condición nueva, desafío y lecturas
//     distintas sin publicar; con la política, alta visible; repetición sin lecturas ni escrituras.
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
const A = require('../services/propuestas/altas/alta-destino-v1');
const { POLITICAS_ALTA } = require('../services/propuestas/altas/perfiles-alta');
const ES = require('../services/propuestas/altas/perfil-alta-espana');
const S = require('../services/propuestas/ciclo/perfiles-visa-schengen-eurlex');
const { leerAutorizacion } = require('../services/propuestas/ciclo/config-ciclo-real');
const { fechaMontevideo } = require('../services/propuestas/plan-aplicacion-requisito-v2');

const fx = (...p) => readFileSync(path.join(__dirname, 'fixtures', ...p), 'utf8').replace(/\r\n/g, '\n');
const FICHA = fx('eurlex-reglamento-visados', 'extracto-ficha-2026-12-01.html');
const TX = fx('eurlex-reglamento-visados', 'texto-consolidado-20251230.html');
const URL_TX = 'https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:02018R1806-20251230';
const okHtml = h => () => new Response(h, { status: 200, headers: { 'content-type': 'text/html; charset=UTF-8' } });
const URUGUAY = '<p class="norm">Uruguay</p>';
const CONDICION = TX.replace(URUGUAY, `${URUGUAY}<p class="norm">La exención de este anexo solo se aplica a titulares de pasaportes biométricos.</p>`);
const A60 = TX.replace(/(no superiores a\s)90(\sdías)/, '$160$2').replace(/(INFERIORES A\s)90(\sDÍAS)/, '$160$2');
const DESAFIO = () => new Response('<html><body><script src="/challenge.js"></script></body></html>', { status: 202, headers: { 'content-type': 'text/html', 'x-amzn-waf-action': 'challenge' } });
// Cola de respuestas por consulta: [url esperada, respuesta].
const lectura = (texto = TX) => [[F.URL_PAGINA, okHtml(FICHA)], [URL_TX, typeof texto === 'function' ? texto : okHtml(texto)]];
const cola = respuestas => { const c = [...respuestas]; const f = async u => { const r = c.shift(); if (!r) throw new Error(`consulta no esperada a ${u}`); assert.equal(u, r[0]); return r[1](); }; f.pendientes = () => c.length; return f; };

(async () => {
  let rs, servidor;
  try {
    // ---- 1. Entrada ----
    const real = JSON.parse(readFileSync(path.join(__dirname, '..', 'config', 'altas-destinos.json'), 'utf8'));
    assert.deepEqual(real.destinos.map(d => d.codigo_iso), ['DE'], 'España NO está en la entrada real: no se activa sola');
    const ENTRADA = { version: 'altas-destinos-v1', destinos: [{ codigo_iso: 'ES', pais: 'España', perfil_alta: 'eurlex-espana' }] };
    const [objetivo] = A.validarEntrada(ENTRADA);
    assert.deepEqual([objetivo.codigo_iso, objetivo.pais, objetivo.perfil.nombre], ['ES', 'España', 'eurlex-espana']);
    for (const d of [{ codigo_iso: 'ES', pais: 'Espana', perfil_alta: 'eurlex-espana' }, { codigo_iso: 'PT', pais: 'España', perfil_alta: 'eurlex-espana' }]) {
      assert.throws(() => A.validarEntrada({ ...ENTRADA, destinos: [d] }), A.ErrorEntradaAltas, JSON.stringify(d));
    }

    // ---- 2. Construcción ----
    const ad = ES.adaptador;
    const l = await ad.leer({ fetch: cola(lectura()), ahora: () => new Date() });
    assert.equal(l.tipo, 'hechos');
    const req = ES.construirRequisitos(l.hechos, { hoy: '2026-12-01' });
    assert.deepEqual(req[0], { tipo: 'visa', obligatorio: 'no', descripcion: S.descripcionVisaSchengen(l.hechos), fuente: F.URL_PAGINA, fecha_verificacion: '2026-12-01', estado: 'confirmado' });
    assert.deepEqual(req.slice(1).map(r => [r.tipo, r.obligatorio, r.estado, r.fuente]), ['formulario_digital', 'vacuna', 'validez_pasaporte', 'tasa_aeropuerto', 'documentacion_menor'].map(t => [t, 'verificar', 'verificar', undefined]));
    assert.throws(() => ES.construirRequisitos({ ...l.hechos, visado_requerido: 'si' }, { hoy: '2026-12-01' }), /no confirman la exención/);

    // ---- 3. Política propia ----
    assert.ok(POLITICAS_ALTA.includes('alta-eurlex-espana@1'));
    const aut = politica => ({ politica, autorizada_por: 'persona.autorizante', autorizada_en: new Date(Date.now() - 60_000).toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString() });
    const VIGENTES = ['checkmig-colombia-obligatoriedad@1', 'govuk-reino-unido-turismo-uy@1', 'alta-auswaertiges-amt-alemania@1', 'auswaertiges-amt-alemania-visa@1',
      'govuk-gb-pasaporte-uy@1', 'embajada-italia-it-visa-uy@1', 'embajada-italia-it-pasaporte-uy@1', 'comision-europea-etias-uy@1',
      'argentina-gob-ar-visa-uy@1', 'migraciones-ar-documento-uy@1', 'consulado-chile-cl-visa-uy@1'].map(aut);
    const env = lista => ({ CICLO_V2_AUTORIZACION_JSON: JSON.stringify(lista) });
    assert.equal(leerAutorizacion(env(VIGENTES), new Date(), 'alta-eurlex-espana@1').autorizacion, null, 'las 11 vigentes no habilitan el alta de ES');
    assert.equal(leerAutorizacion(env([aut('eurlex-reglamento-visados-uy@1')]), new Date(), 'alta-eurlex-espana@1').autorizacion, null, 'la política del lote no habilita el alta');
    assert.notEqual(leerAutorizacion(env([...VIGENTES, aut('alta-eurlex-espana@1')]), new Date(), 'alta-eurlex-espana@1').autorizacion, null);

    // ---- 4. Mongo efímero ----
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    const { crearApp } = require('../app');
    rs = await MongoMemoryReplSet.create({ binary: { version: '8.0.32' }, replSet: { count: 1 } });
    await mongoose.connect(rs.getUri('buscador_alta_espana'), { autoIndex: false, autoCreate: false, monitorCommands: true });
    const conexion = mongoose.connection, col = n => conexion.db.collection(n);
    servidor = await new Promise((ok, mal) => { const s = crearApp({ panel: { registrar: () => {} } }).listen(0, '127.0.0.1', () => ok(s)); s.on('error', mal); });
    const api = async () => { const r = await globalThis.fetch(`http://127.0.0.1:${servidor.address().port}/api/destinos`); assert.equal(r.status, 200); return r.json(); };
    await col('destinos').createIndex({ codigo_iso: 1 }, { unique: true });
    await col('destinos').createIndex({ pais: 1 }, { unique: true });
    for (const s of A.INDICES_ALTA) await col(s.coleccion).createIndex(s.clave, { name: s.nombre, unique: true });
    await col('destinos').insertOne({ _id: new ObjectId(), pais: 'Portugal', codigo_iso: 'PT', requisitos: [{ _id: new ObjectId(), tipo: 'visa', obligatorio: 'no', descripcion: 'No requiere visa.', fuente: 'https://www.iatatravelcentre.com/', fecha_verificacion: new Date('2026-08-20T00:00:00Z'), estado: 'confirmado' }] });
    const huella = async () => JSON.stringify(await Promise.all(['destinos', 'altas_destino'].map(n => col(n).find({}).sort({ _id: 1 }).toArray())));
    const IDENT = { politica: 'alta-eurlex-espana@1', autorizada_por: 'persona.autorizante', autorizada_en: new Date().toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString(), proceso: 'proceso.ciclo', usuario_atlas: 'ciclo-proceso', db_autenticacion: 'admin' };
    const alta = async (respuestas, conPolitica) => {
      const f = cola(respuestas);
      const r = await A.ejecutarAlta(objetivo, { conexion, fetch: f, ahora: () => new Date(), uuid: () => crypto.randomUUID(), politicaHabilitada: conPolitica, identidad: conPolitica ? IDENT : null });
      assert.equal(f.pendientes(), 0, `respuestas sin consumir: ${r.resultado}`);
      return r;
    };
    let h = await huella();
    const inf = await alta([...lectura(), ...lectura()], false);
    assert.deepEqual([inf.resultado, inf.motivo, inf.visa.descripcion, inf.requisitos_confirmados, inf.requisitos_a_verificar.length], ['alta_aplicable', 'politica_no_habilitada', S.descripcionVisaSchengen(l.hechos), ['visa'], 5]);
    for (const [nombre, respuestas, resultado, motivo] of [
      ['condición general nueva (1.ª lectura)', lectura(CONDICION), 'revision_humana', 'lectura_ambigua'],
      ['condición general nueva (2.ª lectura)', [...lectura(), ...lectura(CONDICION)], 'revision_humana', 'lectura_ambigua'],
      ['artículo 4 a 30, anexo a 90', lectura(TX.replace(/(no superiores a\s)90(\sdías)/, '$130$2')), 'revision_humana', 'lectura_ambigua'],
      ['lecturas con duraciones distintas', [...lectura(), ...lectura(A60)], 'revision_humana', 'cambio_no_confirmado'],
      ['desafío WAF', [[F.URL_PAGINA, DESAFIO]], 'fuente_no_disponible', 'http_202']
    ]) {
      const r = await alta(respuestas, true);
      assert.deepEqual([r.resultado, r.motivo], [resultado, motivo], nombre);
    }
    assert.equal(await huella(), h, 'informe, ambigua, contradictoria, inestable o desafío: cero escrituras');
    const hoy = fechaMontevideo(new Date());
    const ptAntes = JSON.stringify((await api()).find(d => d.codigo_iso === 'PT'));
    const cr = await alta([...lectura(), ...lectura()], true);
    assert.equal(cr.resultado, 'creado');
    const es = (await api()).find(d => d.codigo_iso === 'ES');
    assert.deepEqual([es.pais, es.requisitos.length, es.requisitos[0].tipo, es.requisitos[0].estado, es.requisitos[0].descripcion, es.requisitos[0].fuente, String(es.requisitos[0].fecha_verificacion).slice(0, 10)],
      ['España', 6, 'visa', 'confirmado', S.descripcionVisaSchengen(l.hechos), F.URL_PAGINA, hoy]);
    assert.ok(es.requisitos.slice(1).every(r => r.estado === 'verificar' && r.obligatorio === 'verificar' && !r.fuente), 'nada se copia de otro país');
    assert.equal(JSON.stringify((await api()).find(d => d.codigo_iso === 'PT')), ptAntes, 'los demás destinos no se tocan');
    h = await huella();
    const rep = await alta([], true);
    assert.deepEqual([rep.resultado, rep.lecturas.length], ['ya_existe', 0], 'repetición: sin lecturas');
    assert.equal(await huella(), h, 'repetición: sin escrituras');
    assert.deepEqual([await col('destinos').countDocuments({ codigo_iso: 'ES' }), await col('altas_destino').countDocuments()], [1, 1]);

    assert.equal(globalThis.__SOLO_LOOPBACK__.bloqueados.length, 0, 'ninguna conexión externa');
    process.exitCode = 0;
    console.log('Alta ES (EUR-Lex), preparada y no activada: entrada explícita, construcción, política propia, informe, condición/contradicción/inestable/desafío sin publicar, alta → API y repetición en Mongo efímero: OK');
  } catch (err) {
    process.exitCode = 1;
    console.error(err);
  } finally {
    if (servidor) await new Promise(ok => servidor.close(ok));
    await mongoose.disconnect().catch(() => {});
    if (rs) await rs.stop().catch(() => {});
  }
})();
