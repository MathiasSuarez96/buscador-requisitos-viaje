# China continental: visa y pasaporte para turismo con pasaporte ordinario uruguayo

**¿Necesita visa? No, para turismo de hasta 30 días, hasta las 24:00 del 31/12/2028.** Condiciones: pasaporte ordinario
que indique nacionalidad uruguaya y, según la Embajada de China en Uruguay, con al menos 6 meses de validez.

Hong Kong y Macao quedan fuera. **Nada está activado.** Lo publicado se leyó en la API pública el 30/12/2026.

| Requisito | Cómo se prepara | Estado |
|---|---|---|
| Visa | Ciclo, perfil `embajada-cn-visa`, política `embajada-china-cn-visa-uy@1` | Cambio aplicable |
| Validez del pasaporte | Ciclo, perfil `embajada-cn-pasaporte`, política `embajada-china-cn-pasaporte-uy@1` | Cambio aplicable |
| Tarjeta de llegada | Texto propuesto | Impedimento: el ciclo no renueva requisitos con enlace |
| Fiebre amarilla | Texto propuesto, estado `verificar` | Impedimento: el ciclo no pasa requisitos a `verificar` |
| Tasa de aeropuerto, menores | — | Siguen en `verificar` |

La tarjeta y la vacuna no frenan la visa ni el pasaporte.

## Visa

| Dato | Valor | Texto oficial |
|---|---|---|
| Vencimiento | 31/12/2028, 24:00 | Embajada: «hasta las 24:00 del 31 de diciembre de 2028». Migraciones: «until December 31, 2028» |
| Duración | 30 días, contados desde el día siguiente al ingreso | «calculated from the next day of entry and lasts for 30 calendar days» |
| Reingresos | Permitidos | «can enter China without a visa multiple times» |
| Más de 30 días | Visa antes de viajar | «shall apply for visas … in advance» |
| Pasajes, reservas o invitación | Recomendados | «It is recommended to take documents such as…» |

Lo publicado dice «requiere pasaje de regreso/continuación». La fuente oficial solo lo recomienda; se deja de publicar
como obligación.

La condición «la nacionalidad indicada en el pasaporte deberá ser uruguaya» puede afectar a ciudadanos legales cuyo
pasaporte uruguayo indique otra nacionalidad: consultar a la embajada antes de vender el viaje.

### Turismo y tránsito

- La exención de 30 días cubre **turismo y también tránsito**. Un uruguayo en tránsito no necesita otra política.
- **La política de tránsito de 240 horas no incluye a Uruguay**: no está entre los 57 países de la lista de Migraciones
  (20/8/2026). No ofrecerla. Sí figuran Argentina, Brasil y Chile.
- El tránsito de 24 horas sin salir de la zona restringida rige para todas las nacionalidades.
- La entrada sin visa a Hainan (81 países, 17/12/2026) tampoco nombra a Uruguay; no hace falta con la exención general.

### Cómo se controla

Se leen tres páginas y tienen que coincidir en fecha y días, y listar a Uruguay. Un texto, una imagen o una aclaración
nueva deja la lectura en revisión humana. **Pasado el 31/12/2028, hora de Pekín, también**, aunque las páginas sigan
igual: el buscador no puede seguir confirmando una exención vencida.

Límites:

- En las preguntas de Migraciones la fecha es una imagen. Se vio a mano que dice 2028; el motor usa la fecha en texto
  de las otras dos páginas y solo comprueba que la imagen siga siendo el mismo archivo.
- El aviso de Migraciones es propio de esta prórroga. Ante la siguiente, la embajada mostrará otra fecha y el perfil
  pedirá revisión humana hasta que se actualice esa dirección.

## Validez del pasaporte

| Autor | Qué pide | Texto oficial |
|---|---|---|
| Embajada de China en Uruguay, 1/12/2026 | 6 meses, a pasaportes uruguayos | «el pasaporte deberá tener una validez mínima de seis meses» |
| Migraciones de China, 3/12/2026 | Que cubra la estadía, a todos los extranjeros | «valid for at least the duration of intended stay in China» |

Las dos fuentes difieren. Se publican los 6 meses porque cumplen ambas reglas y la embajada se dirige a uruguayos. El
requisito nombra al autor de cada regla:

> Para entrar a China continental con la exención de visa, la Embajada de China en Uruguay pide que el pasaporte uruguayo tenga al menos 6 meses de validez. Migraciones de China indica, para todos los extranjeros, que cubra como mínimo toda la estadía.

La embajada **no aclara si los 6 meses se cuentan desde el ingreso o desde la salida**. Con un pasaporte cerca del límite,
consultar antes de vender el viaje.

Visa y pasaporte salen de la misma lectura y del mismo dato: si la embajada cambia los meses, cambian las dos descripciones.
Si la lectura no confirma la exención, los dos quedan en revisión humana.

## Pendientes con impedimento

### Tarjeta de llegada

Sigue obligatoria y el enlace publicado es el oficial.

> Tarjeta de llegada obligatoria. Se completa en línea antes de viajar o al llegar (código QR, equipos del lugar o papel). Migraciones de China informa que completarla en línea es gratis y advierte que hay sitios falsos que cobran: usar solo el enlace oficial. Entre los exceptuados: residentes permanentes en China, tránsito directo de hasta 24 horas sin salir de la zona designada, visa o ingreso grupal sin visa y cruceristas que entran y salen en el mismo barco.

- Modalidades, excepciones y enlace: [Embajada de China en Uruguay](https://uy.china-embassy.gov.cn/esp/lsqws/lingshizhengjian/202512/t20251203_11765361.htm), 3/12/2025. Es la
  fuente que se publicaría.
- Gratuidad: [Migraciones de China, «Beware of Fraudulent Websites for Arrival Card Filling»](https://en.nia.gov.cn/n147418/n147463/c191530/content.html),
  5/12/2025: «the online arrival card filling, as an innovative service to facilitate entry into China, is free of charge».

**Impedimento:** `perfil-procedencia.js` manda a revisión todo requisito con `link`. Respaldar el enlace es el cambio
`campos_respaldados` del paquete Tailandia r2, que quedó fuera al integrar solo la visa. Cuando ese cambio entre con la
TDAC, la tarjeta necesita un adaptador que lea las dos páginas y un perfil; el ciclo no cambia.

### Fiebre amarilla

> Pendiente de comprobación según el itinerario. Uruguay no figura en la lista de la OMS de países con riesgo de fiebre amarilla. Según esa lista (noviembre de 2022, revisada en enero de 2023), China pide el certificado de vacunación, desde los 9 meses de edad, a quien llega de un país con riesgo, también si hizo una escala de más de 12 horas en un aeropuerto de ese país. En la región, la lista marca riesgo en partes de Brasil y, en Argentina, en las provincias de Misiones y Corrientes. Si el pasajero estuvo o hace escala en un país con riesgo, confirmar con la Embajada de China antes de viajar.

Cambian la descripción, la fuente y el estado, que pasa a `verificar`. `obligatorio` sigue en `no`.

Fuente: [lista de la OMS del 18/11/2022, revisada el 3/1/2023](<https://www.who.int/publications/m/item/countries-with-risk-of-yellow-fever-transmission-and-countries-requiring-yellow-fever-vaccination-(november-2022)>) (sha256 del PDF
`b7f3a7bd2f49346747d2927f36e45ee5c305a6b4a8f2b300af70aa34f58bcb06`).

| País | Con riesgo | Pide certificado a quien llega de un país con riesgo |
|---|---|---|
| China | No | Sí, desde los 9 meses de edad, **nota 5** |
| Argentina | Sí, «Misiones and Corrientes Provinces» | No |
| Brasil | Sí, solo en partes del país (nota 6) | No |
| Uruguay | No figura | No figura |

Nota 5: incluye a quien hizo una escala de **más de 12 horas** en el aeropuerto de un país con riesgo. Reemplaza el dato de
2013, que hablaba de cualquier escala.

Sin resolver: si China aplica el límite por país o por zona (una escala en Buenos Aires está fuera de Misiones y
Corrientes), y si la guía de la Aduana china, que no menciona escalas, sigue vigente. Por eso queda en `verificar`.

**Impedimento:** `crearPerfilProcedencia` solo confirma requisitos. El contrato 2.0 sí admite el paso a `verificar`, con
la advertencia `degrada_estado_verificacion`, pero el único generador de propuestas 2.0 es el ciclo, y las aprueba con la
política automática. Falta decidir si una política puede hacer ese paso o si lo aprueba una persona.

### Alternativa para los dos: el corrector que ya existe

`scripts/corregir-requisito.js` puede aplicar y revertir los dos cambios sin modificaciones (probado en una base efímera).
Lo que no sirve es `--preparar`: siempre lee la ficha de Check-Mig de Colombia y arma el plan con esos hechos. Si no se
quiere esperar al ciclo, alcanza con que ese paso acepte la evidencia de otra fuente; no hace falta otro ejecutor.

## Tasa de aeropuerto y menores

Sin fuente oficial vigente para la tasa. Para menores, Migraciones dice que las condiciones de la exención son las mismas
que para adultos; el permiso de salida de Uruguay es otro trámite y no se revisó acá.

## Integración

El parche se aplica sobre `7825774` más Tailandia visa (los 14 archivos de `docs/tailandia-visa.md`). Reemplaza a los dos
parches del 29/12/2026.

1. Sumar `embajada-cn-visa embajada-cn-pasaporte` a `PERFILES_CICLO`, en ese orden, y correr con `solo_informe`. Esperado:
   exit 2 en los dos. Exit 4 significa que alguno de los sitios chinos no responde desde GitHub; no se probó.
2. Autorizar **las dos políticas a la vez**. Con una sola, la visa diría 6 meses y el pasaporte seguiría diciendo «por la
   duración total de la estadía», o al revés.
3. Comprobar en la API pública los dos requisitos y que los otros cuatro de China no cambiaron.

Cada paso necesita autorización.
