# Fixtures EUR-Lex (Reglamento (UE) 2018/1806)

Consultas reales del 01/12/2026, solo GET, sin Atlas.

- `extracto-ficha-2026-12-01.html`: EXTRACTO LITERAL de
  https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32018R1806 (440 177 bytes, sha256
  80a5a24765a1e1207b5f41cba67b4ceb7531af1c6dcd2541a3b2a49491f20304). Solo conserva las líneas con las
  versiones consolidadas (`data-celex="02018R1806-…"`) y la marca `currentConsLeg`, que es lo único
  que lee `versionVigente()`.
- `texto-consolidado-20251230.html`: texto COMPLETO de
  https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:02018R1806-20251230 (152 162 bytes,
  sha256 21affdcd294b62e29e92e42340e44ca2e918e2d7cf1c658cdd1479e75d26df76; aquí con fin de línea LF).
- `registro-publicado-visa-2026-12-01.json`: requisitos `visa` de AT, HR, FI, FR y PT tal como los
  devolvía la API pública (fuente IATA).

Reutilización: Decisión 2011/833/UE.
