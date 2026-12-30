// TH visa (embajada en Buenos Aires → requisito publicado en 'verificar'):
//  1. Extracción con las tres páginas reales y mutaciones: texto ausente, repetido, cambiado, fuera de su
//     sección o nuevo en cualquier etiqueta → ambiguo. Contadores y fechas del gestor no afectan.
//  2. Adaptador: hechos, caída en cada página, redirección, compatibilidad disjunta y hechos manipulados.
//  3. Perfil: registro publicado real → confirmado; sin cambio sin renovar la fecha; campos sin respaldo.
//  4. Política propia: ninguna otra la habilita, y ella no habilita otra.
//  5. Mongo efímero + GET /api/destinos: aplicación, repetición, caída y reintento, segunda lectura ambigua
//     o distinta sin publicar. Los demás requisitos de TH no cambian.
// Nada toca Atlas ni la red (preload solo-loopback). exitCode = 1 hasta la última aserción.
const assert = require('node:assert/strict');
if (!globalThis.__SOLO_LOOPBACK__) throw new Error('Se requiere preload-solo-loopback');
process.exitCode = 1;
const path = require('node:path');
const crypto = require('node:crypto');
const { readFileSync } = require('node:fs');
const mongoose = require('../config/mongoose');
const { ObjectId } = require('mongodb');
const F = require('../services/propuestas/fuentes/embajada-tailandia-buenos-aires-visa');
const ad = require('../services/propuestas/adaptadores/v2/embajada-tailandia-buenos-aires');
const { ADAPTADORES_V2, elegirAdaptadorV2 } = require('../services/propuestas/adaptadores/v2');
const ciclo = require('../services/propuestas/ciclo/ciclo-revalidacion-v2');
const { thVisa, descripcionThVisa } = require('../services/propuestas/ciclo/perfil-embajada-tailandia');
const { PERFILES, clavePolitica } = require('../services/propuestas/ciclo/perfiles');
const R = require('../services/propuestas/ciclo/config-ciclo-real');
const V2 = require('../services/propuestas/aplicar-propuesta-v2');
const { INDICES_DECISION, INDICES_APLICACION } = require('../services/propuestas/indices-propuestas');
const { fechaMontevideo } = require('../services/propuestas/plan-aplicacion-requisito-v2');
const CLI = require('./ciclo-checkmig-v2');

const fx = (...p) => readFileSync(path.join(__dirname, 'fixtures', ...p), 'utf8').replace(/\r\n/g, '\n');
const EMB = 'embajada-tailandia-buenos-aires';
const G = fx(EMB, 'general-information-2026-12-29.html'), T = fx(EMB, 'types-of-visa-2026-12-29.html'), E = fx(EMB, 'e-visa-2026-12-29.html');
const TH = JSON.parse(fx('ar-br-cl', 'api-destinos-2026-11-25.json')).find(d => d.codigo_iso === 'TH');
const PUB = TH.requisitos.find(r => r.tipo === 'visa');
const REAL = { general: G, tipos: T, tramite: E };
const POLITICA = 'embajada-tailandia-th-visa-uy@1';
const extraer = p => F.extraer(JSON.stringify({ ...REAL, ...p }));
// Reemplazo que falla si no encontró el texto: una mutación que no cambia nada no prueba nada.
const cambiar = (h, de, a) => { const i = h.indexOf(de); assert.ok(i >= 0, `fixture sin ${JSON.stringify(de)}`); return h.slice(0, i) + a + h.slice(i + de.length); };
const FRASE_U = 'Ordinary passport holders of Uruguay and Paraguay are required to apply for an e-Visa';
const FIN_G = '<p>&nbsp;</p>\n<p>&nbsp;</p>', S60 = 'permits a stay of 60 days from the date of entry', S90 = 'This visa is valid for 90 days';
const ARANCEL = '<strong>Visa processing fee: </strong>40 USD (single entry) or 200 USD (multiple entry)';
const okHtml = h => () => new Response(h, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
const caida = () => new Response('x', { status: 503, headers: { 'content-type': 'text/html' } });
const lectura = (p = {}) => F.PAGINAS.map(k => okHtml({ ...REAL, ...p }[k]));
const T0 = new Date('2026-12-29T12:00:00.000Z');
const leer = async respuestas => {
  const cola = [...respuestas], urls = [];
  const r = await ad.leer({ fetch: async u => { urls.push(String(u)); return cola.shift()(); }, ahora: () => T0 });
  return { ...r, urls };
};

(async () => {
  let rs, servidor;
  try {
    // ---- 1. Extracción ----
    const VALOR = { requerida: 'si', una_entrada: { validez_dias: 90, validez_meses: 3, estadia_dias: 60, arancel_usd: 40 },
      multiples_entradas: { validez_dias: 180, validez_meses: 6, estadia_dias: 60, arancel_usd: 200 },
      demora_dias_habiles: { min: 5, max: 10 }, anticipacion_meses: { min: 1, max: 3 } };
    const e0 = extraer({});
    assert.deepEqual([e0.estado, e0.campos.visa.valor], ['ok', VALOR], e0.campos.visa.motivo);
    assert.ok(e0.campos.visa.evidencia.length <= 10 && e0.campos.visa.evidencia.every(t => t.length <= 240));
    assert.ok(e0.campos.visa.evidencia.some(t => t.includes('a tourist visa for no more than 30 or 90 days')), 'la diferencia con la página general queda en la evidencia');
    // Contadores y fechas del gestor: cambian solos en cada visita.
    assert.equal(extraer({ general: cambiar(cambiar(G, '16,441', '1,016,900'), '7 Sep 2026', '3 Jan 2027') }).estado, 'ok');
    // Los números se capturan, no se suponen; cada plazo va a su campo.
    const otro = extraer({ tipos: cambiar(cambiar(T, S60, S60.replace('60', '30')), ARANCEL, ARANCEL.replace('40', '45')), tramite: cambiar(E, 'take 5 to 10 business', 'take 7 to 15 business') }).campos.visa.valor;
    assert.deepEqual([otro.una_entrada, otro.multiples_entradas, otro.demora_dias_habiles],
      [{ ...VALOR.una_entrada, estadia_dias: 30, arancel_usd: 45 }, VALOR.multiples_entradas, { min: 7, max: 15 }]);

    const MUT = [
      ['uruguayos exentos', { general: cambiar(G, FRASE_U, 'Ordinary passport holders of Uruguay and Paraguay are exempt from the e-Visa') }, 'no_reconocido'],
      ['solo Paraguay', { general: cambiar(G, 'holders of Uruguay and Paraguay are', 'holders of Paraguay are') }, 'no_reconocido'],
      ['condición al final de la frase', { general: cambiar(G, 'prior to entry into Thailand.', 'prior to entry into Thailand, except for stays under 30 days.') }, 'no_reconocido'],
      ['sin la frase de Uruguay', { general: G.replace(/<p>- Ordinary passport holders of Uruguay[\s\S]*?<\/p>/, '') }, 'sin_evidencia'],
      ['frase repetida', { general: cambiar(G, FIN_G, `<p>- ${FRASE_U}</p>${FIN_G}`) }, 'sin_evidencia'],
      ['otro título', { general: cambiar(G, 'Uruguayan', 'Diplomatic') }, 'no_reconocido'],
      ['exención nueva en un párrafo', { general: cambiar(G, FIN_G, `<p>From 1 February 2027 Uruguayan nationals may enter without a visa.</p>${FIN_G}`) }, 'condicionada'],
      ['condición nueva como texto suelto', { general: cambiar(G, FIN_G, `Travel insurance is required.${FIN_G}`) }, 'condicionada'],
      ['aviso fuera del contenido', { general: cambiar(G, '</main>', '<div>Visa services suspended.</div></main>') }, 'condicionada'],
      ['vigencia general del pasaporte cambiada', { general: cambiar(G, 'at least 6 months of validity', 'at least 12 months of validity') }, 'condicionada'],
      ['ejemplo de estadía de la página general cambiado', { general: cambiar(G, 'no more than 30 or 90 days', 'no more than 30 days') }, 'no_reconocido'],
      ['ejemplo de estadía ausente', { general: cambiar(G, 'a tourist visa for no more than 30 or 90 days, ', '') }, 'sin_evidencia'],
      ['validez en días y meses contradictoria', { tipos: cambiar(T, S90, S90.replace('90', '60')) }, 'contradiccion'],
      ['arancel con condición', { tipos: cambiar(T, ARANCEL, `${ARANCEL} plus service charge`) }, 'no_reconocido'],
      ['arancel ausente en la sección TR (sigue en otras visas)', { tipos: cambiar(T, ARANCEL, '') }, 'sin_evidencia'],
      ['segundo arancel en la sección TR', { tipos: cambiar(T, ARANCEL, `${ARANCEL}</p><p>Visa processing fee: 80 USD`) }, 'sin_evidencia'],
      ['sección sin título', { tipos: cambiar(T, '(Single Entry / Multiple Entries)', '(Suspended)') }, 'sin_evidencia'],
      ['documento nuevo en tipos', { tipos: cambiar(T, 'Proof of accommodation in Thailand', 'Certified proof of accommodation in Thailand') }, 'condicionada'],
      ['pago en línea', { tramite: cambiar(E, 'Payment must be made in person at the Royal Thai Embassy in Buenos Aires, in cash only.', 'Payment must be made online.') }, 'no_reconocido'],
      ['demora sin unidad hábil', { tramite: cambiar(E, 'take 5 to 10 business days', 'take 5 to 10 days') }, 'no_reconocido'],
      ['quiénes pueden pedirla', { tramite: cambiar(E, 'CANNOT apply', 'can also apply') }, 'condicionada'],
      ['dos <main>', { tramite: cambiar(E, '</main>', '</main><main></main>') }, 'sin_evidencia']
    ];
    for (const [nombre, p, motivo] of MUT) {
      const x = extraer(p);
      assert.deepEqual([x.estado, x.campos.visa.valor, x.campos.visa.motivo?.split(':')[0]], ['ambiguo', null, motivo], `${nombre}: ${x.campos.visa.motivo}`);
    }
    assert.equal(F.extraer(JSON.stringify({ general: G, tipos: T })).estado, 'ambiguo', 'falta una página');
    const mut = n => MUT.find(m => m[0] === n)[1];
    const EXENCION = mut('exención nueva en un párrafo');

    // ---- 2. Adaptador ----
    const le = await leer(lectura());
    assert.deepEqual([le.tipo, le.url, le.urls, le.hechos.visa_requerida, le.hechos.contexto.documento], ['hechos', F.URL_PAGINA, Object.values(F.URLS), 'si', 'pasaporte ordinario']);
    for (let i = 0; i < 3; i++) {
      const r = await leer([...lectura().slice(0, i), caida]);
      assert.deepEqual([r.tipo, r.motivo, r.urls.length], ['no_disponible', 'http_503', i + 1], `caída en la página ${i + 1}`);
    }
    assert.equal((await leer([() => new Response(null, { status: 302, headers: { location: 'https://ejemplo.invalid/' } })])).motivo, 'redireccion_fuera_del_sitio');
    const prop = l => ({ payload: { version_contrato: '2.0', campo: 'requisito', fuentes: [{ nombre: l.fuente_nombre, url: l.url, algoritmo_hechos_hash: l.algoritmo_hechos_hash, hechos: l.hechos, hechos_hash: l.hechos_hash }] } });
    assert.ok(ADAPTADORES_V2.includes(ad));
    assert.equal(elegirAdaptadorV2(prop(le)), ad, 'exactamente un adaptador compatible');
    for (const cambio of [{ visa_requerida: 'no' }, { pago: 'en_linea' }, { extra: 1 }, { contexto: { ...le.hechos.contexto, nacionalidad: 'PY' } },
      { una_entrada: { ...le.hechos.una_entrada, validez_meses: 6 } }, { demora_dias_habiles: { min: 10, max: 5 } }]) {
      assert.equal(ad.compatibilidad(prop({ ...le, hechos: { ...le.hechos, ...cambio } })).codigo, 'hechos_guardados_no_canonicos', JSON.stringify(cambio));
    }

    assert.deepEqual(F.normalizarHechos(le.hechos), { ok: true, hechos: le.hechos });
    assert.equal(F.normalizarHechos({ ...le.hechos, contexto: { ...le.hechos.contexto, documento: 'pasaporte diplomático' } }).ok, false, 'otro contexto no se normaliza');

    // ---- 3. Perfil ----
    const desc = descripcionThVisa(le.hechos);
    assert.equal(desc, 'Con pasaporte común uruguayo se necesita visa: hay que tramitar la e-Visa en thaievisa.go.th antes de ingresar a Tailandia y llevarla impresa. Visa de turista, según la Embajada de Tailandia en Buenos Aires: una entrada, USD 40; múltiples entradas, USD 200. Validez de la visa (plazo para usarla): 3 meses desde la emisión la de una entrada; 6 meses la de múltiples. Estadía permitida con esa visa: hasta 60 días por ingreso; Migraciones de Tailandia fija la estadía concreta al ingresar. Demora del trámite: en general, de 5 a 10 días hábiles desde que la solicitud está completa; puede tardar más. Pedirla al menos 1 mes antes del viaje y no más de 3 meses antes. El arancel se paga en persona en esa embajada, en efectivo, en dólares y con el importe exacto; no se devuelve. Los uruguayos que estén fuera de Argentina, Paraguay y Uruguay deben tramitarla ante la embajada o el consulado tailandés del lugar donde se encuentran.', 'descripción canónica exacta');
    const HOY = fechaMontevideo(T0);
    const cl = (req, l = le) => ciclo.clasificar(req, l, thVisa, { hoy: HOY });
    const c0 = cl(PUB);
    assert.deepEqual([PUB.estado, c0.accion, c0.tipo_cambio, c0.cambios.map(c => [c.campo, c.propuesto.valor]), c0.observaciones.map(o => o.codigo)],
      ['verificar', 'cambio_aplicable', 'procedencia', [['descripcion', desc], ['fuente', F.URL_PAGINA], ['estado', 'confirmado']], ['cambio_de_procedencia', 'descripcion_reemplazada']]);
    const canon = { ...PUB, descripcion: desc, fuente: F.URL_PAGINA, estado: 'confirmado' };
    assert.deepEqual([cl(canon).accion, cl(canon).fecha_verificacion.efecto], ['sin_cambio', 'no_se_renueva']);
    for (const k of ['link', 'costo', 'plazo_antes_del_vuelo', 'recomendado']) assert.equal(cl({ ...PUB, [k]: 'x' }).motivo, 'campos_sin_respaldo', k);
    assert.equal(cl({ ...PUB, tipo: 'vacuna' }).motivo, 'requisito_fuera_de_perfil');
    assert.equal(cl(PUB, await leer(lectura(EXENCION))).motivo, 'lectura_ambigua');

    // ---- 4. Política ----
    const OPS = JSON.stringify([{ usuario_atlas: 'ciclo-proceso', db: 'admin', identificador: 'proceso.ciclo' }]);
    const env = politicas => ({ MONGODB_URI_CICLO: 'mongodb+srv://ciclo:SECRETO@ejemplo.invalid/x', OPERADORES_AUTORIZADOS_JSON: OPS,
      CICLO_V2_AUTORIZACION_JSON: JSON.stringify(politicas.map(politica => ({ politica, autorizada_por: 'persona.autorizante', autorizada_en: new Date(Date.now() - 60_000).toISOString(), vence_en: new Date(Date.now() + 86_400_000).toISOString() }))) });
    const OTRAS = [...new Set(PERFILES.filter(p => p !== thVisa).map(clavePolitica))];
    assert.equal(clavePolitica(thVisa), POLITICA);
    const sin = env(OTRAS), con = env([POLITICA]);
    const habilitada = (e, perfil) => R.cargarConfigCicloReal(e, new Date(), { perfil }).politica_habilitada;
    assert.deepEqual([habilitada(sin, thVisa.nombre), habilitada(con, thVisa.nombre)], [false, true]);
    assert.ok(PERFILES.filter(p => p !== thVisa).every(p => !habilitada(con, p.nombre)), 'la política de TH no habilita otro requisito');

    // ---- 5. Mongo efímero ----
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    const { crearApp } = require('../app');
    rs = await MongoMemoryReplSet.create({ binary: { version: '8.0.32' }, replSet: { count: 1 } });
    await mongoose.connect(rs.getUri('buscador_visa_tailandia'), { autoIndex: false, autoCreate: false, monitorCommands: true });
    const conexion = mongoose.connection, col = n => conexion.db.collection(n);
    servidor = await new Promise((ok, mal) => { const s = crearApp({ panel: { registrar: () => {} } }).listen(0, '127.0.0.1', () => ok(s)); s.on('error', mal); });
    const api = async () => { const r = await globalThis.fetch(`http://127.0.0.1:${servidor.address().port}/api/destinos`); assert.equal(r.status, 200); return (await r.json()).find(d => d.codigo_iso === 'TH').requisitos; };
    const visaApi = async () => (await api()).find(r => r.tipo === 'visa');
    const otrosApi = async () => JSON.stringify((await api()).filter(r => r.tipo !== 'visa'));
    const sembrar = async () => {
      await conexion.db.dropDatabase();
      for (const s of new Map([...INDICES_DECISION, ...INDICES_APLICACION, V2.INDICE_TRANSVERSAL].map(x => [`${x.coleccion}/${x.nombre}`, x])).values()) {
        await col(s.coleccion).createIndex(s.clave, { name: s.nombre, unique: true, ...(s.partialFilterExpression ? { partialFilterExpression: s.partialFilterExpression } : {}) });
      }
      // La API serializa la fecha con hora; Atlas guarda el texto AAAA-MM-DD.
      await col('destinos').insertOne({ _id: new ObjectId(TH._id), pais: TH.pais, codigo_iso: 'TH', requisitos: TH.requisitos.map(r => ({ ...r, _id: new ObjectId(r._id),
        ...(typeof r.fecha_verificacion === 'string' ? { fecha_verificacion: r.fecha_verificacion.slice(0, 10) } : {}) })) });
    };
    const correr = async (e, respuestas) => {
      const cola = [...respuestas], lineas = [];
      const codigo = await CLI.ejecutarReal(e, l => lineas.push(l), { conexion, usuariosAutenticados: async () => [{ user: 'ciclo-proceso', db: 'admin' }],
        fetch: async u => { const r = cola.shift(); if (!r) throw new Error(`consulta no esperada a ${u}`); return r(); }, uuid: () => crypto.randomUUID(), resumen: () => {} }, { perfil: thVisa.nombre });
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
    assert.equal((await correr(con, [okHtml(G), caida])).codigo, 4);
    const amb = await correr(con, lectura(EXENCION));
    assert.deepEqual([amb.codigo, amb.registro.motivo], [3, 'lectura_ambigua']);
    assert.equal(await huella(), h, 'sin política, caída o ambigua: cero escrituras');

    const otros = await otrosApi();
    const ap = await correr(con, [...lectura(), ...lectura()]);
    assert.deepEqual([ap.codigo, ap.registro.resultado, ap.registro.estado_propuesta], [0, 'exito', 'aplicada'], ap.lineas.join('\n'));
    const v = await visaApi();
    assert.deepEqual([v.obligatorio, v.estado, v.fuente, v.descripcion, String(v.fecha_verificacion).slice(0, 10)], ['si', 'confirmado', F.URL_PAGINA, desc, fechaMontevideo(new Date())]);
    assert.equal(await otrosApi(), otros, 'TDAC, vacuna, pasaporte, tasa y menores no cambian');
    const p0 = await col('propuestas_cambio').findOne({});
    assert.deepEqual([p0.payload.instantanea_anterior.descripcion.valor, p0.payload.advertencias], [PUB.descripcion, []], 'la auditoría conserva lo anterior');
    h = await huella();
    const rep = await correr(con, lectura());
    assert.deepEqual([rep.codigo, rep.registro.resultado], [0, 'sin_cambio']);
    assert.equal(await huella(), h, 'repetición sin escrituras');

    // Caída en la revalidación → la corrida siguiente reintenta la MISMA propuesta.
    await sembrar();
    const r1 = await correr(con, [...lectura(), okHtml(G), okHtml(T), caida]);
    assert.deepEqual([r1.codigo, r1.registro.estado_propuesta, (await visaApi()).estado], [4, 'aprobada', 'verificar']);
    const r2 = await correr(con, lectura());
    assert.deepEqual([r2.codigo, r2.registro.resultado, r2.registro.propuesta_id, (await visaApi()).estado], [0, 'exito', r1.registro.propuesta_id, 'confirmado']);
    // Segunda lectura ambigua o con otro arancel (H3.3 confirma la diferencia con una tercera): nada se publica.
    for (const [nombre, p, veces, estado] of [['exención nueva', EXENCION, 1, 'revision_requerida'], ['otro arancel', { tipos: cambiar(T, ARANCEL, ARANCEL.replace('40', '45')) }, 2, 'obsoleta']]) {
      await sembrar();
      const antes = JSON.stringify(await api());
      const x = await correr(con, [...lectura(), ...Array.from({ length: veces }, () => lectura(p)).flat()]);
      assert.deepEqual([x.codigo, x.registro.estado_propuesta], [3, estado], `${nombre}\n${x.lineas.join('\n')}`);
      assert.equal(JSON.stringify(await api()), antes, `${nombre}: nada publicado`);
    }

    assert.equal(globalThis.__SOLO_LOOPBACK__.bloqueados.length, 0, 'ninguna conexión externa');
    process.exitCode = 0;
    console.log(`Visa de Tailandia 2.0: extracción (${MUT.length} mutaciones), adaptador, perfil, política propia, aplicación → API, repetición, reintento y segunda lectura: OK`);
  } catch (err) {
    process.exitCode = 1;
    console.error(err);
  } finally {
    if (servidor) await new Promise(ok => servidor.close(ok));
    await mongoose.disconnect().catch(() => {});
    if (rs) await rs.stop().catch(() => {});
  }
})();
