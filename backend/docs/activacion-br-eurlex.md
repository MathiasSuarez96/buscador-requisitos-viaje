# Activación de Brasil y del lote EUR-Lex (preparada, NO ejecutada)

Estado al 02/12/2026: producción en `0b05c7e`, con 16 perfiles en `PERFILES_CICLO`, 11 políticas
cargadas y 28 destinos. Nada de este documento se ejecutó. Cada paso con efecto (push, variables,
secretos, corridas con aplicación) espera revisión y autorización explícita.

## Inventario (código + API pública, 02/12/2026)

| | Perfiles = requisitos | Países | Fuentes lógicas | Adaptadores | URLs distintas consultadas | Consultas HTTP por corrida |
|---|---|---|---|---|---|---|
| Hoy | 16 | 11 | 8 | 9 | 9 | 17 |
| + Brasil | 17 | 12 | 9 | 10 | 11 | 19 |
| + EUR-Lex | 21 | 11 | 9 | 10 | 11 | 27 |
| + ambos | 22 | 12 | 10 | 11 | 13 | 29 |

Cómo se cuenta cada columna:
- **Fuentes lógicas de hoy (8):** Migración Colombia (Check-Mig), GOV.UK check-uk-visa (GB visa, ETA y pasaporte, con una sola URL), Auswärtiges Amt, Embajada de Italia en Montevideo, Comisión Europea (ETIAS), argentina.gob.ar (Extranjeros), Migraciones AR y Red Consular de Chile.
- **ETIAS:** son 6 requisitos con 1 fuente y 1 URL.
- **URLs:** Chile, Itamaraty (página + PDF) y EUR-Lex (ficha + texto) consultan 2 cada uno.
- **Consultas por corrida:** EUR-Lex hace 2 por cada uno de sus 5 perfiles.

En el catálogo hay 169 requisitos; 120 citan IATA. Con Brasil quedarían 119, con EUR-Lex 115 y con
ambos 114. Los demás destinos y requisitos siguen sin automatizar.

## Común: push (autorizado aparte)

`git push origin main` (0b05c7e → HEAD) publica el código de los dos bloques, y además el alta de España
preparada. Publicar no activa nada:
- `PERFILES_CICLO` sigue con 16;
- no hay políticas nuevas cargadas;
- `config/altas-destinos.json` sigue solo con DE.

Las suites prueban que los 16 activos no cambian. Después del push, la corrida programada sigue igual.
Si algo falla, se revierte el push sin tocar Atlas.

## Reglas para los dos bloques

- **Políticas:** hoy hay 11. Brasil suma 1 (12) y EUR-Lex suma 1 (13), en cualquier orden. La copia de
  partida es siempre la que coincide con el secreto **real**, comprobada por `CONTROL_POLITICAS` en el
  informe previo. Nunca se carga una copia anterior que borre una política ya activada. El generador
  exige `--esperadas N` y falla con exit 1 si la cuenta no coincide o si la política ya está.
  Probado en seco el 02/12 en los dos órdenes: exit 0, 11 → 12 → 13, con las 11 previas exactas.
- **Control antes del informe:** el workflow imprime `CONTROL_POLITICAS {entradas, politicas:[{politica, vigente, sha256}]}`
  **antes** de quitar las autorizaciones para el informe. Se compara con la copia local:
  ```
  node -e "const c=require('crypto');for(const a of require('./ruta/copia.json'))console.log(a.politica,c.createHash('sha256').update(JSON.stringify(a)).digest('hex'))"
  ```
- **Detener un bloque sin afectar al otro:**
  1. Volver `PERFILES_CICLO` a la lista previa del bloque.
  2. Si ya se cargó su política, quitar **solo** esa entrada de la copia vigente: hay que obtener N−1
     entradas, con las demás exactas, comprobadas con el comando anterior. Recién entonces cargar el
     secreto.
  Un requisito ya aplicado no se revierte solo: se corrige por el flujo normal de propuestas.
- **Sin cambios de infraestructura:** ni índices, ni permisos, ni red de Atlas, ni costos nuevos. Mismo workflow gratuito.
- No hace falta separar los bloques por días: hace falta que cada paso dé su resultado esperado antes del siguiente.

## Bloque BR: `itamaraty-br-visa` (política `itamaraty-br-visa-uy@1`)

1. **Respaldo** con la cuenta de solo lectura: 28 destinos, índices y propuestas activas (0). Mismo
   procedimiento que `backups/activacion-ar-cl-20261201/` (archivo `antes.ejson` + sha256), en una carpeta nueva.
2. **Informe real desde GitHub:**
   - `gh variable set PERFILES_CICLO` = los 16 actuales + `itamaraty-br-visa`;
   - `gh workflow run colombia-diario.yml -f solo_informe=true`;
   - se espera:
     - `CONTROL_POLITICAS` con 11 entradas vigentes y sha iguales a la copia;
     - los 16 en `exit=0` `sin_cambio`;
     - BR en `exit=2` `cambio_aplicable` / `procedencia`, `hechos_hash=c01eb9db9addb8caa4f4589fe967f1121f64566ee42eb301a25e6c6a07be7511`, con 2 lecturas HTTP 200 (página y PDF);
     - el job en failure por el exit 2, que es lo esperado.

   **Esta es la primera comprobación del ciclo completo con el código publicado.** Si BR da exit 4:
   volver `PERFILES_CICLO` a 16 y detenerse. Puede ser `ECONNRESET` (no debería) o
   `UND_ERR_CONNECT_TIMEOUT`, que no se reprodujo en el diagnóstico y no se atribuye al keep-alive.
   Fuente no disponible significa ninguna publicación. Si da exit 3, también detenerse.
3. **Política:**
   ```
   node scripts/preparar-autorizaciones-ciclo.js --actuales <copia vigente de N> --esperadas <N> --agregar itamaraty-br-visa-uy@1 --autorizada-por <persona> --salida <fuera>/aN+1.json
   ```
   N es 11, o 12 si EUR-Lex ya se activó. Después:
   - `gh secret set CICLO_V2_AUTORIZACION_JSON < <fuera>/aN+1.json`;
   - guardar la copia junto al respaldo;
   - correr otro informe: `CONTROL_POLITICAS` con N+1 entradas vigentes, las N previas con el mismo sha y BR otra vez en exit 2.
4. **Aplicación**, solo si todo lo anterior coincide: `gh workflow run colombia-diario.yml -f solo_informe=false`.
   Se espera BR en `exito` y el resto en `sin_cambio`.
5. **API pública y Atlas:**
   - en la visa de BR: la descripción de `docs/lote-ar-br-cl.md`, la fuente Itamaraty y la fecha del día;
   - comparación BSON de solo lectura: los otros 27 destinos y el resto de BR, intactos.
6. **Repetición:** otra corrida con `solo_informe=false`. Todos en `sin_cambio`, con solo comandos de lectura.

## Bloque EUR-Lex: `eurlex-visa-{at,hr,fi,fr,pt}` (política `eurlex-reglamento-visados-uy@1`)

Requisito previo: revisión de la corrección del 01/12 (artículo 4.1, artículo 6.3 y lista cerrada).

1. **Respaldo**, como en el bloque BR.
2. **Informe real desde GitHub:**
   - `PERFILES_CICLO` = la lista vigente + los 5 perfiles;
   - `solo_informe=true`;
   - se espera:
     - `CONTROL_POLITICAS` con N entradas exactas;
     - los perfiles previos en `sin_cambio`;
     - los 5 en `exit=2` `cambio_aplicable` / `procedencia`, con `hechos_hash=c98096ab529566758d0ca4f3fab232965b0eee3d04dc49b4213ce24815d91f6e` y 2 lecturas HTTP 200.

   **Desde Uruguay, el 02/12 EUR-Lex respondía 202 con desafío WAF.** Si en el runner algún perfil da
   exit 4 (`http_202`, `no_html` u otro), volver `PERFILES_CICLO` a la lista previa y detenerse: el
   caso queda pendiente. No se usa una lectura vieja ni se elude el desafío. Si da exit 3 (texto
   normativo nuevo, por ejemplo una versión consolidada nueva), detenerse y revisar el cambio antes de
   actualizar las huellas.
3. **Política:** el mismo generador con `--agregar eurlex-reglamento-visados-uy@1` (N → N+1), carga del
   secreto, copia guardada e informe de control.
4. **Aplicación:** se esperan 5 `exito`.
5. **API pública y Atlas:**
   - en los 5: la descripción exacta de `docs/lote-visa-schengen-eurlex.md`, la fuente EUR-Lex y la fecha del día;
   - los otros 23 destinos y el resto de los requisitos de los 5, intactos.
6. **Repetición:** todos en `sin_cambio` y cero escrituras.

## Operación aparte: alta de España (preparada, no incluida en estos bloques)

España no está en el catálogo. El perfil `eurlex-espana` (política `alta-eurlex-espana@1`) reutiliza
el flujo de altas de Alemania y la fuente EUR-Lex. Solo confirma la visa; los otros cinco tipos quedan
en `verificar`.

Para activarlo hace falta, en este orden:
1. el bloque EUR-Lex verificado;
2. agregar ES a `config/altas-destinos.json` (commit y push propios);
3. una política más (sería la número 14 si los dos bloques ya están).

Pasos: respaldo, informe (`alta_aplicable`), política, alta (`creado`), API (29 destinos) y repetición
(`ya_existe`, sin lecturas). Pruebas: `scripts/test-alta-espana-eurlex-v1.js`.
