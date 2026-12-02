# Lote visa Schengen (EUR-Lex): AT, HR, FI, FR y PT

Código: `services/propuestas/fuentes/eurlex-reglamento-visados.js`, su adaptador en
`adaptadores/v2/` y los perfiles en `ciclo/perfiles-visa-schengen-eurlex.js`.
Pruebas: `scripts/test-lote-visa-schengen-eurlex-v2.js`.

## Por qué este lote

El 01/12/2026, 120 de los 169 requisitos de la API pública citaban IATA. Entre los de visa, cinco
destinos Schengen decían lo mismo: AT, HR, FI, FR y PT. Una sola fuente oficial, reutilizable y
estable los cubre: la norma de la UE que fija qué nacionalidades necesitan visado para estancias
cortas. DE e IT ya tienen fuente oficial propia y no cambian.

Antes de programar nada se comprobó desde el runner real de GitHub (corrida 46783215141, rama de
diagnóstico) que EUR-Lex responde: ficha y texto consolidado, 200 en 4 de 4 intentos, con Uruguay
en el texto. Así se evita repetir el caso de Brasil (`docs/diagnostico-red-itamaraty.md`).

## Fuente

Reglamento (UE) 2018/1806, **texto consolidado vigente en español** (EUR-Lex). Su Anexo II es la
lista de terceros países cuyos nacionales están exentos de la obligación de visado para cruzar las
fronteras exteriores de los Estados miembros, «para estancias inferiores a 90 días por período de
180 días».

Cada lectura hace dos consultas GET a `eur-lex.europa.eu`:
1. La ficha del acto, `CELEX:32018R1806`, que es también la fuente publicada. La marca de versión
   vigente tiene que aparecer una sola vez y coincidir con la más reciente de las versiones
   consolidadas listadas. Hoy es la del 30/12/2025.
2. El texto HTML de esa versión. Tiene que identificarse como «02018R1806 — ES — DD.MM.AAAA».

Del texto solo cuenta lo siguiente, completo:
- El primer título es el del Reglamento (UE) 2018/1806.
- Hay un único «ANEXO II», seguido del título de la lista de exentos (de ahí salen 90 y 180) y de «1. ESTADOS».
- Uruguay aparece **una sola vez en todo el documento**, en un párrafo que dice exactamente «Uruguay», dentro de esa sección.

Cualquiera de estos casos deja la lectura ambigua, y el ciclo la manda a revisión humana sin
publicar nada:
- Uruguay con una llamada a nota (por ejemplo, una suspensión del artículo 8), en otro anexo o sección, repetido o ausente.
- Otro título del anexo, otra versión, otro idioma u otro acto.
- Una versión vigente que no se puede determinar.

Hechos: `eurlex-reglamento-2018-1806-hechos-v1`, con nacionalidad UY, lista `anexo_ii_exentos`,
visado no requerido, 90 días por período de 180. La versión consolidada queda en la evidencia y no
en los hechos: una versión nueva con el mismo anexo no propone cambios (está probado).

Límite: EUR-Lex consolida con demora. Un acto que modifique el anexo y todavía no esté consolidado
no se ve. La evidencia indica qué versión se leyó.

Reutilización: Decisión 2011/833/UE. Se publica redacción propia y se enlaza la ficha.

## Antes y después (los cinco, igual)

`obligatorio` sigue en "no" (cambio de procedencia).
- Antes: «No requiere visa. 90 días dentro de cualquier período de 180 días en el Espacio Schengen.
  Requiere pasaje de regreso/continuación.» Fuente: https://www.iatatravelcentre.com/
- Después: «Según el Reglamento (UE) 2018/1806, Uruguay figura en la lista de terceros países cuyos
  nacionales están exentos de la obligación de visado para cruzar las fronteras exteriores de los
  Estados miembros, para estancias inferiores a 90 días por período de 180 días (Anexo II). Para
  estancias más largas, o para trabajar, consultar la fuente oficial.»
  Fuente: https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32018R1806
- Se retira «Requiere pasaje de regreso/continuación» porque el anexo no lo dice. No se declara
  falso: solo deja de publicarse. La mención a trabajar responde al artículo 6, que permite a cada
  Estado excepciones para actividades remuneradas.

## Pruebas

`test-lote-visa-schengen-eurlex-v2.js`, solo loopback con Mongo efímero, cubre:
- 18 mutaciones del texto y 5 de la ficha, más la ficha que anuncia una versión nueva cuyo texto todavía es el anterior;
- controles positivos: otra duración capturada y nota en otro país;
- adaptador con caídas, redirección y contenido que no es HTML, compatibilidad disjunta con ETIAS y hechos no canónicos;
- perfiles: procedencia, sin cambio, campos sin respaldo, estado no confirmado y paso a `valor`;
- autorizaciones: las 11 vigentes no habilitan el lote y la política nueva no habilita otros perfiles;
- informe sin escrituras;
- aplicación en los 5 destinos → `GET /api/destinos`, sin tocar los demás requisitos;
- repetición sin escrituras (idempotencia), también con una versión consolidada nueva de igual contenido;
- caída en la revalidación seguida de reintento de la misma propuesta;
- segunda lectura ambigua (revisión) y distinta (obsoleta);
- regresión de CO e IT.

Mutaciones de código: las 9 guardas nuevas, aplicadas una por una, hacen fallar la suite (9/9).

Consultas reales del 01/12/2026 (solo GET, sin Atlas): `--simular` de los cinco perfiles contra el
requisito publicado da `cambio_aplicable` / `procedencia` (exit 2), con
`hechos_hash=5dbaea5a9a886461258373307f02dc5379c94e9f354559691db664289a679c5e`.

## Activación (pendiente de revisión y autorización; nada ejecutado)

Política nueva: `eurlex-reglamento-visados-uy@1`, una para los cinco (misma norma, mismo hecho).
Perfiles: `eurlex-visa-at`, `eurlex-visa-hr`, `eurlex-visa-fi`, `eurlex-visa-fr` y `eurlex-visa-pt`.

1. **Respaldo** con la cuenta de solo lectura: 28 destinos, índices y 0 propuestas activas.
2. **Push** de `main` hasta el commit del lote. El workflow no cambia.
3. **Perfiles:** agregar los 5 a `PERFILES_CICLO`, conservando los 16 actuales (y Brasil solo si
   antes se autoriza su reactivación).
4. **Informe:** `workflow_dispatch` con `solo_informe=true`. Se esperan 5 `cambio_aplicable` (exit 2,
   el job falla y es lo esperado), los 16 en `sin_cambio` y DE en `ya_existe`. Si algo difiere,
   volver `PERFILES_CICLO` a los 16 y detenerse.
5. **Política:**
   ```
   node scripts/preparar-autorizaciones-ciclo.js --actuales backups/activacion-ar-cl-20261201/autorizaciones.json --esperadas 11 --agregar eurlex-reglamento-visados-uy@1 --autorizada-por <persona> --salida <fuera>/a12.json
   ```
   Confirma que las 11 vigentes quedan exactas. Se carga con
   `gh secret set CICLO_V2_AUTORIZACION_JSON < <fuera>/a12.json`, se guarda la copia junto al
   respaldo y se corre otro informe para verificar `CONTROL_POLITICAS` con 12 políticas.
6. **Aplicación:** `workflow_dispatch` con `solo_informe=false`. Se esperan 5 `exito`.
7. **Verificación** en la API pública: el texto de arriba, la fuente EUR-Lex y la fecha del día en los
   cinco. Los otros 23 destinos y el resto de los requisitos de esos cinco quedan sin cambios.
8. **Repetición:** otra corrida con `solo_informe=false`. Se esperan todos en `sin_cambio` y cero escrituras.

Sin índices, permisos, red de Atlas, servicios ni costos nuevos.

## Cobertura

Hoy: 16 requisitos automatizados en 11 países. Con este lote serían 21 en 11 países (los cinco
países ya tienen ETIAS automatizado). Con Brasil reactivado, 22 en 12. Los requisitos atribuidos a
IATA bajarían de 120 a 115 (114 con Brasil).
