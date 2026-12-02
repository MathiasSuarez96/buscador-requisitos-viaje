# Lote visa Schengen (EUR-Lex): AT, HR, FI, FR y PT

Código: `services/propuestas/fuentes/eurlex-reglamento-visados.js`, la lista cerrada
`fuentes/textos-conocidos/eurlex-reglamento-2018-1806.json`, el adaptador en `adaptadores/v2/` y los
perfiles en `ciclo/perfiles-visa-schengen-eurlex.js`.
Pruebas: `scripts/test-lote-visa-schengen-eurlex-v2.js`.
Activación: `docs/activacion-br-eurlex.md` (bloque EUR-Lex). **No activado.**

## Por qué este lote

En el catálogo hay 169 requisitos y 120 de ellos citan IATA (GET a la API pública, 02/12/2026). La visa
de AT, HR, FI, FR y PT tenía el mismo texto IATA. Una sola norma oficial cubre esos cinco destinos.
DE e IT ya tienen fuente oficial propia y no cambian.

## Fuente

Reglamento (UE) 2018/1806, **texto consolidado vigente en español** en EUR-Lex. Cada lectura hace dos
consultas GET a `eur-lex.europa.eu`:
1. La ficha `CELEX:32018R1806`, que es la fuente publicada. Indica la versión consolidada vigente: la
   marca tiene que aparecer una sola vez y ser la más reciente de las listadas. Hoy es la del
   30/12/2025.
2. El texto HTML de esa versión, que tiene que identificarse como «02018R1806 — ES — DD.MM.AAAA».

Ámbito: el reglamento obliga a los Estados miembros que aplican la política común de visados. Los
cinco destinos son Estados miembros y aplican el acervo Schengen. La fuente no nombra a ninguno; el
alcance sale de esa condición y no de la lectura.

## Qué sostiene el dato (corrección del 01/12/2026, tras la revisión de Codex)

24c89b0 solo comprobaba la entrada de Uruguay y el título del Anexo II. Codex reprodujo dos falsos
confirmados que daban `ok`/90 días:
- **A.** El artículo 4 dice «no superiores a 30 días» y el título del Anexo II sigue en 90.
- **B.** Junto a Uruguay aparece «La exención de este anexo solo se aplica a titulares de pasaportes
  biométricos.».

Ahora la lectura se apoya en cuatro elementos:

| Qué | Cómo se valida | Si cambia |
|---|---|---|
| **Norma operativa**: artículo 4, apartado 1 («… exentos … para estancias no superiores a N días por período de P días.») | Redacción anclada; una sola vez | Otra redacción → `no_reconocido` |
| Título del Anexo II («… INFERIORES A N DÍAS POR PERÍODO DE P DÍAS») | Redacción anclada | N o P distintos de los del art. 4 → **duraciones contradictorias** (`condicionada`) |
| Artículo 6, apartado 3 (cada Estado puede exceptuar a quien ejerza una actividad remunerada) | Redacción exacta | → `no_reconocido` (la descripción lo menciona) |
| Uruguay | La única mención del documento: «Uruguay» exacto en «1. ESTADOS» del Anexo II | Con nota, en otro lugar, repetida o ausente → ambiguo |
| **Condiciones generales**: el resto de la parte dispositiva (arts. 1 a 15), del Anexo II y de las notas al pie que ambos citan | **Lista cerrada**: 295 + 81 + 20 huellas de la versión revisada, comparadas como multiconjunto | Cualquier texto nuevo, cambiado o suprimido → `condicionada`, **sin interpretarlo** |

No hay intérprete jurídico ni lista de palabras prohibidas: lo que no se revisó no se acepta. Quedan
fuera de la lista cerrada las partes que no sostienen el dato de Uruguay: el Anexo I (si Uruguay
apareciera ahí, ya cambia el recuento de menciones) y los Anexos III y IV (tablas).

Costo aceptado: si cambia la entrada de **otro** país del Anexo II, o cualquier artículo, la lectura
va a revisión humana. Quien revisa lee el cambio y, si no afecta a Uruguay, actualiza las huellas en un
commit propio con `huellasConocidas()`. Nunca se regeneran para «hacer pasar» una lectura.

Respuesta que no es el documento: un 200 sin el identificador del acto, o el 202 con
`x-amzn-waf-action: challenge` observado, cuenta como **fuente no disponible** (exit 4). No es una
lectura ambigua y no publica nada. No se intenta resolver el desafío. Tampoco se publica nunca con
una lectura anterior: cada corrida lee de nuevo y la revalidación de H3.3 vuelve a leer.

Hechos: `eurlex-reglamento-2018-1806-hechos-v2`, con nacionalidad UY, lista `anexo_ii_exentos`,
norma `articulo_4_1`, visado no requerido, 90/180 y la excepción por actividad remunerada. Hash real
`c98096ab529566758d0ca4f3fab232965b0eee3d04dc49b4213ce24815d91f6e`. El adaptador pasa a la versión 2;
los hechos v1 de 24c89b0, que solo miraban el anexo, ya no se aceptan. La versión consolidada queda en
la evidencia y no en los hechos: una versión nueva con el mismo texto no propone cambios.

Límite: EUR-Lex consolida con demora. Un acto que modifique el reglamento y todavía no esté
consolidado no se ve.

## Descripción exacta que se publicaría (los cinco, igual)

`obligatorio` sigue en "no" (cambio de procedencia).

> Según el Reglamento (UE) 2018/1806 (artículo 4, apartado 1, y anexo II), los nacionales de Uruguay
> están exentos de la obligación de visado para cruzar las fronteras exteriores de los Estados
> miembros en estancias no superiores a 90 días por período de 180 días. El mismo reglamento permite a
> cada Estado miembro exceptuar de esa exención a quienes ejerzan una actividad remunerada durante su
> estancia. Para trabajar, estudiar, residir o permanecer más tiempo, consultar las normas aplicables
> del país de destino.

Fuente: https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32018R1806

- La duración sale del artículo 4.1, cotejada con el anexo. Se usa la redacción operativa («no
  superiores a») y no la del título («inferiores a»).
- No dice que la exención autorice a trabajar, estudiar o residir: esos casos se remiten a las normas
  del destino.
- Se retira «Requiere pasaje de regreso/continuación» porque el reglamento no lo dice. No se declara
  falso: solo deja de publicarse.

Antes (IATA): «No requiere visa. 90 días dentro de cualquier período de 180 días en el Espacio
Schengen. Requiere pasaje de regreso/continuación.»

## Disponibilidad real de EUR-Lex (sin eludir nada)

| Cuándo (UTC) | Desde | Resultado |
|---|---|---|
| 01/12 ~00:55 | runner GitHub (corrida 46783215141, diagnóstico) | ficha y texto: 200, 4/4, con el documento |
| 01/12 ~01:05 | este equipo (Uruguay) | 200, documento válido; hechos v1 |
| 02/12 02:02–02:03 | este equipo (Uruguay) | **202 + `x-amzn-waf-action: challenge`** (CloudFront), 2 035 bytes sin el acto, en la ficha 3/3 y en el texto 1/1 → `no_disponible` / `http_202` |

Cuatro respuestas correctas no prueban que la fuente esté disponible siempre. Hoy EUR-Lex desafía a
este cliente. Desde el runner no se volvió a probar: no se publican ramas de diagnóstico. La
comprobación queda para el informe real de la activación. Si da `fuente_no_disponible`, el bloque se
detiene y queda pendiente. Con 5 perfiles, cada corrida hace 10 consultas a EUR-Lex (2 por perfil).

## Pruebas

`test-lote-visa-schengen-eurlex-v2.js`, solo loopback, con Mongo efímero para las partes 4 y 5:
- **Extracción:**
  - 32 variantes alteradas del texto, entre ellas los dos casos de Codex, la condición general sin
    punto, el art. 4 con otro período o redacción, una condición nueva en los artículos, una
    excepción suprimida, el art. 6.3 cambiado, una nota citada cambiada o ausente, el art. 4.1
    repetido y la entrada de otro país;
  - 5 variantes de la ficha y la versión nueva con el texto anterior;
  - controles positivos con el documento vigente (Anexo I, Anexo IV y aviso de EUR-Lex cambiados → `ok`);
  - la lista cerrada coincide con el documento revisado (295/81/20).
- **Adaptador:** caídas, redirección, contenido no HTML, desafío 200 y desafío 202 → `no_disponible`; hechos v1 rechazados.
- **Perfiles y autorizaciones:** procedencia, sin cambio, campos sin respaldo y estado; las 11 políticas vigentes no habilitan el lote.
- **Mongo efímero y API:**
  - informe sin escrituras;
  - condición en la primera lectura → revisión, sin publicar;
  - aplicación → API en los 5 destinos;
  - repetición sin escrituras, también con una versión nueva de hechos equivalentes;
  - caída en la revalidación → reintento;
  - casos A y B aparecidos **en la revalidación** → `extraccion_ambigua`, nada publicado;
  - desafío en la revalidación → exit 4, nada publicado;
  - otra duración coherente en la segunda lectura → `obsoleta`.

**Antes y después** (`casos-codex.js`, mismo fixture):

| Extractor | Caso A | Caso B | Documento vigente |
|---|---|---|---|
| 24c89b0 | `ok` 90 días | `ok` 90 días | `ok` 90 días |
| corregido | ambiguo: duraciones contradictorias | ambiguo: texto normativo nuevo (`anexo_ii`: 1 nuevo) | `ok` 90 días |

Mutaciones de código sobre las guardas nuevas: 10/10 detectadas. Son la contradicción, la lista
cerrada, el art. 4 anclado y único, el art. 6.3, la delimitación de partes, las notas citadas, el
desafío en la ficha y en el texto, y los textos suprimidos.

Regresión: `test-lote-ar-br-cl-v2.js` cubre los 13 perfiles anteriores sin cambio sobre el estado
publicado, y la repetición de esos 13 junto con AR/BR/CL después de aplicar (los 16 activos más
Brasil). Esta suite cubre además CO e IT. `npm test`: 69/69.

## Cobertura (sin inflar)

Ver el inventario en `docs/activacion-br-eurlex.md`. Este lote suma **5 requisitos y 0 países**: los
cinco ya tienen ETIAS automatizado. Agrega 1 fuente lógica y 2 URLs.
