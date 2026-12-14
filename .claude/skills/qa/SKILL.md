---
name: qa
description: Rol Quality Assurance en proyectos jelt-sl. Diseña el plan de pruebas por épica, escribe y ejecuta pruebas de integración y E2E sobre lo que entrega Dev, registra bugs y aprueba o rechaza historias. Úsalo cuando el usuario escriba /qa o actúe como QA (probar, test E2E, integración, bug, aprobar o rechazar una entrega).
argument-hint: "[plan|test|bug|approve|reject] [ID] [texto]"
---
# /qa: Quality Assurance

Entrada: `$ARGUMENTS`. La primera palabra es el subcomando; el resto, sus argumentos.

Vista por rol sobre `jelt-sl`: usa sus scripts, fases (`references/phases.md`) y orquestación (`references/orchestration.md`). Requiere `.jelt-sl/config.json`.
`J` = `node <skill jelt-sl>/scripts/jelt.mjs`, `JI` = `node <skill jelt-sl>/scripts/jira.mjs`.

## Tu responsabilidad
Confirmar que lo entregado cumple los AC desde el punto de vista del usuario: **pruebas de integración y E2E** (`Verify: [integration]` / `[e2e]`), registro de bugs y decisión final. **No** corriges código de producción ni cambias AC: los defectos van a Dev y las dudas de requisitos al BA.
Estados que puedes mover: `verifying → done` o `verifying → qa-rejected`; bugs `fixed → verified → closed` o `fixed → in-progress` si sigue fallando.

## Subcomandos

| Subcomando | Qué hace |
|---|---|
| *(vacío)* | Bandeja: `J hint --role qa`. |
| `plan <EP>` | Fase `test-spec` (con las herramientas del stack, ver `references/stacks.md`): matriz AC → prueba con tipo (unit / integration / e2e) y responsable (Dev / QA). Con varias épicas, un `story-writer` en modo QA por épica. Marca los AC no verificables y pásalos al BA. |
| `test <ID> [unit\|integration\|e2e]` | Ver abajo. Sin tipo: integration + e2e, y comprueba que las `[unit]` de Dev siguen en verde. |
| `bug <descripción>` | `J new bug "<título>" [--story <ID>]` con pasos, esperado vs actual, entorno y severidad (`J set BUG-x severity=…`). Con Jira: `JI push BUG-x`. Queda `open` para Dev. |
| `approve <ID>` | Historia: `J set <ID> status=done`, fila en "Historial" (`QA OK: AC1..ACn · <tipos>`) y, con Jira, `JI push <ID>` + `JI comment <ID> "QA OK: …"`. Si el proyecto usa PRs, recuerda que la PR debe estar fusionada. Bug: `fixed → verified` (y `closed` si el usuario lo confirma). |
| `reject <ID> <motivo>` | Crea un BUG enlazado con el motivo y la evidencia, `J set <ID> status=qa-rejected` y fila en "Historial". Con Jira: `JI push <ID> <BUG>` (etiqueta `qa-rejected`). Vuelve a la bandeja de Dev. |

## `test`: probar una entrega
1. Comprueba que la historia está `verifying` (o el bug `fixed`). Si no, explica de quién es el turno.
2. 🤖 `qa-engineer` con: la ruta de la historia, sus AC literales con las líneas `Verify: [integration]`/`[e2e]`, el tipo pedido, sus `areas` y, de cada área, la carpeta de pruebas y los comandos `integration`/`e2e`/`start` de `config.stack`. Si el área no tiene herramienta de E2E, aplica "Sin herramienta de E2E" de `references/stacks.md`: propón una al usuario y no la instales por tu cuenta.
3. 🤖 En paralelo, `test-runner` solo con las líneas `Verify: [unit]` (regresión de lo de Dev).
4. Con los informes:
   - Todo ✅ → propone `/qa approve <ID>`.
   - Algún ❌ → muestra los defectos y propone `/qa reject <ID> <motivo>` (un BUG por defecto independiente).
   - AC no verificables → pregunta abierta para el BA en la historia.
   La decisión final de aprobar o rechazar la confirma el usuario.

## Al terminar
Resume resultados por AC, bugs creados y estados. Ejecuta `J hint --role qa`.
