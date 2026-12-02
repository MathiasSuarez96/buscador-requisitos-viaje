# Itamaraty (BR visa) desde el runner de GitHub: diagnóstico y corrección

## Síntoma

Desde el 26/11/2026, el perfil `itamaraty-br-visa` falló en todas las corridas de GitHub Actions con
`fuente_no_disponible` (exit 4): `red:UND_ERR_CONNECT_TIMEOUT` (~10 s; corridas 45929458127,
46058950047, 46176891563, 46298154407) y `red:ECONNRESET` (46540377236). Desde Uruguay, la misma
lectura respondía 200 en menos de 1 s. El perfil se sacó de `PERFILES_CICLO` el 01/12 y no tiene
política cargada.

## Diagnóstico desde el runner real (01/12/2026)

Workflow temporal en la rama `diagnostico/red-itamaraty` (nunca en main), disparado por push. Sin
secretos, sin Mongo, sin escrituras, sin proxies. No cambia TLS ni el agente de usuario. Runner
`ubuntu-latest`, región Azure `westus2`, sin ruta IPv6.

| Pasada | Corrida | Resultado |
|---|---|---|
| 1 | 46782587895 | DNS igual que en Uruguay (161.148.164.31). TCP a 443 y 80: 6/6 conectan en 0,2 s. curl a la página del cuadro: 200 en 1 s. El adaptador real falla 3/3 con `red:ECONNRESET` en ~1 s, y el `url_final` es el **PDF**: la primera consulta (la página) funciona. |
| 2 | 46783215141 | El PDF solo responde 200 (527 804 bytes, `application/pdf`) con node `fetch` y con curl, por HTTP/1.1 y por HTTP/2. Con node, también responde tras pedir la página si antes hay una pausa de 3 s. El adaptador real sigue fallando 2/2 con `ECONNRESET`. EUR-Lex (ficha y texto consolidado del Reglamento 2018/1806) responde 200 4/4. |
| 3 | 46783600661 | Secuencia página → PDF como en el adaptador. Sin pausa: `ECONNRESET` 3/3; con 1 s de pausa, también 3/3. Con 5 s de pausa: 200 3/3. Con `connection: close` en la página, o en las dos consultas, sin pausa: 200 6/6. Adaptador real: `ECONNRESET` 3/3; con `connection: close`, `ok` 3/3 (visa no, 90 días, cédula). |

En Uruguay, la misma secuencia sin pausa reutiliza la conexión y responde 200 3/3.

**Causa:** el adaptador pide el PDF por la conexión keep-alive que abrió la página. Desde el runner,
esa conexión reutilizada se corta (`ECONNRESET`) en los primeros segundos, en algún punto del camino
entre Azure y www.gov.br. Lo que corta no se puede saber desde afuera: el traceroute TCP solo
responde en el último salto. Con una conexión nueva por consulta, la lectura funciona.

Los `UND_ERR_CONNECT_TIMEOUT` del 26 al 29/11 **no se reprodujeron** en las tres pasadas: el TCP
conectó siempre en 0,2 s. No se afirma su causa. Si vuelven, el ciclo los sigue clasificando como
fuente no disponible (exit 4), sin publicar nada.

## Corrección

- `lectura-http-oficial.js`: opción `conexionNueva` (por defecto `false`). Con `true` envía la
  cabecera HTTP estándar `connection: close` en cada consulta, también en cada redirección. Las
  demás fuentes no la usan: sus consultas no cambian.
- `itamaraty-qgrv.js`: `leerPagina()` usa `conexionNueva: true` en sus dos consultas.

Qué no cambia: hosts permitidos, redirecciones, TLS, agente de usuario, extracción, hechos, perfil
y política. El hash de hechos real sigue siendo
`c01eb9db9addb8caa4f4589fe967f1121f64566ee42eb301a25e6c6a07be7511`.

Prueba: `scripts/test-lote-ar-br-cl-v2.js` simula la red del runner (una consulta por una conexión
reutilizada recibe `ECONNRESET`):
- el adaptador de Brasil lee los mismos hechos, con `connection: close` en las dos consultas;
- sin la opción, el lector da `red:ECONNRESET`, igual que en el runner;
- AR, AR documento y CL no envían la cabecera.

Con la línea de `conexionNueva` quitada, la suite falla («BR con la red del runner: red:ECONNRESET»).

## Pendiente (requiere autorización)

Publicar la corrección en main y luego, siguiendo `docs/lote-ar-br-cl.md`:
1. Correr un informe con `itamaraty-br-visa` agregado a `PERFILES_CICLO` (17 perfiles).
2. Si el resultado es `cambio_aplicable`, cargar la política `itamaraty-br-visa-uy@1` conservando las 11 vigentes.
3. Aplicar y verificar la API.
4. Repetir la corrida para confirmar que no escribe de nuevo.

Hasta entonces, Brasil sigue fuera del ciclo.
