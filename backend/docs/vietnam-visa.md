# Vietnam: turismo con pasaporte ordinario uruguayo

**¿Necesita visa? Sí.** La e-Visa se pide en línea antes de viajar: hasta 90 días, USD 25 (una entrada) o USD 50 (múltiples).
Única excepción encontrada: hasta 30 días solo en la isla de Phu Quoc.

Vietnam no está en el catálogo (28 destinos en la API pública el 30/12/2026). Se prepara el alta. **Nada está activado.**

| Requisito | Qué publica el alta | Estado |
|---|---|---|
| Visa | Obligatoria, con e-Visa, aranceles, demora y excepción | `confirmado` |
| Validez del pasaporte | 6 meses desde el ingreso y 2 páginas en blanco | `confirmado` |
| Declaración previa a la llegada | Lo que se sabe y el enlace oficial | `verificar` |
| Vacuna y salud | Lo que se sabe | `verificar` |
| Tasa de aeropuerto, menores | Sin dato | `verificar` |

## Visa y pasaporte

| Dato | Valor | Fuente oficial |
|---|---|---|
| Uruguay exento | No figura en ninguna lista | [Turismo de Vietnam](https://vietnam.travel/plan-your-trip/visa-requirements/): 45 días para 25 países, acuerdos bilaterales y ASEAN |
| Uruguay puede pedir e-Visa | Sí | Turismo: «citizens of ALL countries and territories» |
| Vigencia y entradas | Hasta 90 días, una o varias entradas | Turismo e [Inmigración](https://evisa.immigration.gov.vn/en_US/trang-chu-ttdt) |
| Arancel | USD 25 / USD 50 | Turismo y [portal de la e-Visa](https://evisa.gov.vn) |
| Pago | Electrónico, sin devolución si la rechazan | Inmigración |
| Demora | 3 a 5 días hábiles | Turismo |
| Puntos de ingreso | 83: 17 aeropuertos, 27 pasos terrestres, 39 puertos | Turismo, Resoluciones 127/NQ-CP y 389/NQ-CP |
| Pasaporte | 6 meses desde el ingreso, 2 páginas en blanco | Turismo |

Consultado el 30/12/2026. Turismo solo fecha su página como «Last Updated: 2026».

### Tres plazos distintos

- **Vigencia de la visa:** hasta 90 días, entre las fechas que figuran en ella.
- **Estadía:** tiene que quedar dentro de esas fechas. Si entra 10 días después del inicio, le quedan 10 días menos.
- **Demora del trámite:** 3 a 5 días hábiles, antes de viajar.

### Diferencias entre fuentes

- **Demora.** Turismo dice 3 a 5 días hábiles. El procedimiento del Ministerio de Seguridad Pública dice hasta 3 desde que
  reciben los datos y el pago (leído en el buscador; el sitio no respondió). Se publica el plazo más largo.
- **Anticipación.** No se encontró una recomendación oficial. Criterio propio, no publicado: pedirla al menos dos semanas antes.
- **Pasaporte.** El formulario de la e-Visa pide que el pasaporte venza al menos 30 días después que la visa. Con 6 meses
  desde el ingreso y una visa de hasta 90 días, esa regla ya queda cubierta.
- **Aeropuertos.** Long Thanh y Gia Binh figuran entre los 17, pero recién cuando empiecen a operar.

### Ingreso, salida y tránsito

- La e-Visa indica el punto de ingreso y tiene que coincidir con el viaje. La lista oficial vale para entrar y para salir.
- **Phu Quoc:** sirve el vuelo directo desde el exterior o la conexión por la zona de tránsito internacional. Quien quiera
  ir al resto del país necesita visa.
- **Tránsito con tramo interno en Vietnam:** [Vietnam Airlines](https://www.vietnamairlines.com/us/en/travel-information/travel-advice/for-flights-to-Vietnam) pide visa. No es una fuente migratoria.
- **Tránsito sin salir de la zona internacional:** sin fuente oficial leída. No está en el texto; confirmar con la aerolínea.

### Cambios que conviene seguir

- La Resolución 59/2026/QH16, vigente desde el **01/01/2027**, prevé ampliar exenciones. Según la prensa, todavía no hay
  países definidos. Si la página de Turismo nombra a Uruguay, el buscador pide revisión humana.
- La declaración conjunta Vietnam–Uruguay de diciembre de 2026 celebra que **Uruguay** exime a los vietnamitas. **No exime
  a los uruguayos en Vietnam.**

## Declaración previa a la llegada (PAI)

| Fuente | Qué dice |
|---|---|
| [Embajada de Vietnam en Bangladesh](https://vnembassy-dhaka.mofa.gov.vn/vi/tin-chi-tiet/chi-tiet/ung-dung-khai-bao-thong-tin-truoc-khi-nhap-canh-pre-arrival-information-pai--62529-1440.html), 30/09/2026 | Piloto «on a voluntary, non-mandatory basis» en Tan Son Nhat, Noi Bai, Da Nang, Cam Ranh y Phu Quoc |
| [Ministerio de Seguridad Pública](https://en.bocongan.gov.vn/article/immigration-department-launches-pre-arrival-information-system-1778670404), 13/05/2026 | Se completa dentro de los 3 días previos; después del piloto se extenderá a todo el país |
| Vietnam Airlines, consultada el 30/12/2026 | «required» en los cuatro primeros aeropuertos |
| [Embajada de EE. UU.](https://vn.usembassy.gov/change-to-entry-requirements-for-passengers-arriving-at-tan-son-nhat-international-airport-sgn/), 22/04/2026 | «must complete», solo en Tan Son Nhat |

Queda en `verificar` porque la aerolínea puede exigirla aunque el gobierno la presente como voluntaria.

## Salud

- **Fiebre amarilla:** Vietnam no figura en la [lista de la OMS](<https://www.who.int/publications/m/item/countries-with-risk-of-yellow-fever-transmission-and-countries-requiring-yellow-fever-vaccination-(november-2022)>)
  de noviembre de 2022, revisada en enero de 2023. Una edición de 2013 sí lo incluía. Falta una fuente vietnamita vigente.
- **Declaración de salud:** el Decreto 165/2026 rige desde el 01/07/2026. El Ministerio de Salud
  [aclaró](https://www.vietnam.vn/en/bo-y-te-thong-tin-quy-dinh-khai-bao-y-te-khi-xuat-nhap-canh-tu-ngay-mai-1-7) que no es
  permanente ni para todos: se activa por enfermedad y período. No se comprobó si hay una activa para enero de 2027.

## Cómo se controla

El motor lee las páginas de Turismo e Inmigración. Las dos tienen que dar la misma vigencia y el mismo portal; los meses del
pasaporte y la suma de puntos de ingreso también se cruzan. Un texto o una imagen nueva, o que aparezca Uruguay, deja la
lectura en revisión humana. Un arancel o una demora distintos se leen solos.

Límites:

- El portal `evisa.gov.vn` arma su texto con JavaScript y el motor no puede leerlo. Los aranceles se contrastaron a mano.
- Los textos de la declaración previa y de salud son una **revisión manual del 30/12/2026**: ningún proceso los actualiza.
- La página de Turismo incluye menús y notas relacionadas. Un cambio ahí también pide revisión, aunque no cambie la regla.
- `alta-destinos-v1.js --simular` imprime una línea «evidencia: undefined»: espera un campo que solo tiene Alemania. No
  afecta el resultado.

## Activación

Cada paso necesita autorización.

1. Este parche de activación incluye en `config/altas-destinos.json`:
   `{ "codigo_iso": "VN", "pais": "Vietnam", "perfil_alta": "vietnam-evisa" }`. Sin la política del alta, solo informa.
2. Correr el alta sin la política. Esperado: `alta_aplicable`, exit 2. Exit 4 significa que un sitio no responde desde
   GitHub; no se probó.
3. Cargar la política `alta-vietnam@1` y correr de nuevo. Esperado: `creado`, exit 0.
4. Comprobar en la API pública los seis requisitos de Vietnam y que los otros 28 destinos no cambiaron.
5. Para el mantenimiento, sumar `vietnam-visa vietnam-pasaporte` a `PERFILES_CICLO`, con las políticas
   `vietnam-evisa-visa-uy@1` y `vietnam-evisa-pasaporte-uy@1`. Recién después del alta.
