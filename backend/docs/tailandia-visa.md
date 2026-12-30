# Visa de turismo de Tailandia para pasaporte ordinario uruguayo

Perfil `embajada-th-visa`, política `embajada-tailandia-th-visa-uy@1`.

El perfil contrasta tres páginas oficiales de la Embajada de Tailandia en Buenos Aires. Propone confirmar la visa y actualizar su descripción y fuente. La descripción distingue estadía, validez de la visa y demora del trámite. La página específica de turismo respalda 60 días por ingreso. El ejemplo general de 30 o 90 días queda registrado como discrepancia y cualquier cambio de ese ejemplo requiere revisión humana.

El código procede del paquete revisado `paquete-tailandia-20261229-r2`. Esta integración incluye exclusivamente la visa. La TDAC sigue pendiente en ese paquete y conserva los datos publicados.

## Publicación

1. Comprobar las fuentes y el requisito vivo mediante el ciclo existente en modo informe.
2. Conservar el respaldo del destino y el informe previo.
3. Usar la política autorizada para la visa con el ciclo existente. La aplicación revalida las fuentes, conserva auditoría y usa CAS.
4. Comprobar la visa en la API pública y comparar los demás requisitos de Tailandia con el respaldo.

Las autorizaciones vigentes de los demás perfiles deben conservarse exactamente. La prueba desde GitHub comprueba además el acceso a las fuentes desde el runner.

## Validación

`node --require ./scripts/preload-solo-loopback.js scripts/test-visa-tailandia-v2.js`

El caso de regresión del ejemplo general y su mutación específica fueron revisados en el paquete r2. El perfil de visa utiliza el motor publicado, sin incorporar los cambios experimentales de TDAC.
